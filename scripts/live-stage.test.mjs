import test from "node:test";
import { readFileSync } from "node:fs";
test(
  "native Live host and viewer exchange signaling, approve a guest and end the room",
  { skip: !process.env.FEED_PGLITE },
  async () => {
    const { PGlite } = await import(process.env.FEED_PGLITE);
    const db = new PGlite();
    try {
      await db.exec(`create schema auth; create schema private;create role authenticated;create role anon;
 create function auth.uid() returns uuid language sql as $$select current_setting('test.actor',true)::uuid$$;
 create table auth.users(id uuid primary key);
 create table profiles(id uuid,username text,full_name text,avatar_url text);
 create table member_blocks(owner_id uuid, blocked_id uuid);
 create table stories(author_id uuid,user_id uuid);`);
      for (const file of [
        "20261228130000_fixora_live",
        "20261229180000_native_live",
      ])
        await db.exec(
          readFileSync(
            new URL("../supabase/migrations/" + file + ".sql", import.meta.url),
            "utf8",
          ),
        );
      await db.exec(`do $$
 declare a uuid:=gen_random_uuid();b uuid:=gen_random_uuid();h uuid;v uuid;roomid uuid;sender uuid;watcher uuid;rev uuid;begin
 insert into auth.users values(a),(b);
 insert into profiles(id,username) values(a,'host'),(b,'viewer');
 perform set_config('test.actor',a::text,true);
 h:=fixora_live_ticket();sender:=(fixora_native_live(h,'enter')->>'connection')::uuid;
 select room into roomid from private.live_pass where ticket=h;
 perform set_config('test.actor',b::text,true);
 v:=fixora_live_ticket(roomid);watcher:=(fixora_native_live(v,'enter')->>'connection')::uuid;
 perform fixora_native_live(v,'request');
 perform set_config('test.actor',a::text,true);
 rev:=(fixora_native_live(h,'offer',watcher,'offer-data')->>'version')::uuid;
 perform fixora_native_live(h,'approve',watcher);
 perform set_config('test.actor',b::text,true);
 if fixora_native_live(v,'poll')#>>'{links,0,sdp}' is distinct from 'offer-data' then raise exception 'missing offer';end if;
 perform fixora_native_live(v,'answer',sender,'answer-data',rev);
 perform fixora_native_live(v,'publish');
 perform set_config('test.actor',a::text,true);
 if fixora_native_live(h,'poll')#>>'{links,0,sdp}' is distinct from 'answer-data' then raise exception 'missing answer';end if;
 perform fixora_native_live(h,'leave');
 perform set_config('test.actor',b::text,true);
 if fixora_native_live(v,'poll')->>'ended' is distinct from 'true' then raise exception 'room still active';end if;
 end$$;`);
    } finally {
      await db.close();
    }
  },
);
