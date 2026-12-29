import test from "node:test";
import fs from "node:fs";
import assert from "node:assert/strict";
test(
  "groups isolate history, rotate keys and cap membership at 1000",
  { skip: !process.env.FEED_PGLITE },
  async () => {
    const { PGlite } = await import(process.env.FEED_PGLITE);
    const db = new PGlite();
    try {
      await db.exec(`create schema fixora_private;create schema auth;create schema extensions;create role anon;create role authenticated;
create function auth.uid() returns uuid language sql as $$ select current_setting('app.uid')::uuid $$;
create function extensions.gen_random_bytes(int) returns bytea language sql as $$select decode(md5(random()::text)||md5(random()::text),'hex')$$;
create table follows(follower_id uuid, following_id uuid);
create table profiles(id uuid primary key,username text);
create table member_blocks(owner_id uuid,blocked_id uuid);
insert into profiles select md5(i::text)::uuid,'u'||i from generate_series(1,1002)i;`);
      await db.exec(
        fs.readFileSync(
          "supabase/migrations/20261231010000_message_groups.sql",
          "utf8",
        ),
      );
      await db.exec(
        "create schema storage;create table storage.buckets(id text,name text,public boolean,file_size_limit int);create table storage.objects(name text,bucket_id text);alter table profiles add column full_name text, add column avatar_url text",
      );
      await db.exec(
        fs
          .readFileSync(
            "supabase/migrations/20270103000000_group_settings.sql",
            "utf8",
          )
          .replace(/^select cron.schedule.*$/m, ""),
      );
      const user = (i) =>
        db.exec(
          "set role authenticated;select set_config('app.uid',md5('" +
            i +
            "'),false)",
        );
      let id = null;
      const act = async (a, v = null, n = null) =>
        (await db.query("select fixora_groups($1,$2,$3,$4) r", [a, id, v, n]))
          .rows[0].r;
      await user(1);
      id = await act(
        "setup",
        JSON.stringify({
          name: "Sample",
          approval: true,
          send_all: false,
          days: 1,
          people: [],
        }),
      );
      const token = await act("link");
      await user(2);
      assert.equal(await act("link_join", token), "Request sent");
      await assert.rejects(act("read"));
      await user(1);
      const req = (await act("details")).requests[0];
      await act("approve", req.id);
      await user(2);
      await assert.rejects(act("send", "B".repeat(64), 2), /Admins only/);
      await assert.rejects(
        act("settings", JSON.stringify({ send_all: true })),
        /Admins only/,
      );
      await act("leave");
      await user(1);
      await act("leave");
      id = await act("create", "room");
      await assert.rejects(act("add", "u3"), /mutual/);
      await db.exec(
        "reset role;insert into follows values(md5('1')::uuid,md5('3')::uuid),(md5('3')::uuid,md5('1')::uuid)",
      );
      await user(1);
      await act("add", "u3");
      await user(3);
      await act("leave");
      await user(1);
      await act("leave");
      id = await act("create", "fresh");
      await act("send", "A".repeat(64), 1);
      await act("invite", "u2");
      await user(3);
      await assert.rejects(act("read"), /unavailable/);
      await user(2);
      assert.equal((await act("list"))[0].pending, true);
      for (let a of ["members", "send", "read", "invite"])
        await assert.rejects(act(a), /Join first/);
      await act("reject");
      await assert.rejects(act("join"));
      await user(1);
      await act("invite", "u2");
      await user(2);
      await act("join");
      assert.equal((await act("read")).posts.length, 0);
      await act("send", "B".repeat(64), 2);
      await user(1);
      assert.equal((await act("read")).posts.length, 2);
      await act("invite", "u3");
      await act("invite", "u4");
      await db.exec(
        `reset role;insert into fixora_private.group_people(room,person,since_epoch) select '${id}',md5(i::text)::uuid,1 from generate_series(5,1001)i`,
      );
      await user(3);
      await act("join");
      assert.equal((await act("members")).length, 1000);
      await user(4);
      await assert.rejects(act("join"), /full/);
      await user(3);
      await act("leave");
      await assert.rejects(act("read"));
      await user(4);
      await act("join");
      await assert.rejects(
        act("send", "C".repeat(64), 2),
        /Membership changed/,
      );
      await assert.rejects(db.query("select * from fixora_private.group_keys"));
    } finally {
      await db.close();
    }
  },
);
