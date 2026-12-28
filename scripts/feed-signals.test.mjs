// Optional local integration test. Set FEED_PGLITE to an absolute PGlite module path.
// Runs entirely in memory, with no Supabase credentials or app dependencies.
import test from 'node:test';
import {readFileSync} from 'node:fs';
test('trusted growth, unique engagement, test accounts, sales and refunds', {skip: !process.env.FEED_PGLITE}, async () => {
const {PGlite}=await import(process.env.FEED_PGLITE);
const db=new PGlite();
try{
await db.exec(`create schema private;create schema auth; create role anon; create role authenticated;
create function auth.uid() returns uuid language sql as $$ select null::uuid $$;
create table auth.users(id uuid primary key, created_at timestamptz,email_confirmed_at timestamptz,phone_confirmed_at timestamptz,raw_app_meta_data jsonb,email text,deleted_at timestamptz,banned_until timestamptz);
create table profiles(id uuid,username text,full_name text);
create table follows(follower_id uuid,following_id uuid);
create table posts(id uuid,author_id uuid,visibility text,post_state text,created_at timestamptz);
create table member_blocks(owner_id uuid,blocked_id uuid);
create table post_likes(post_id uuid,user_id uuid);
create table post_reposts(post_id uuid,user_id uuid);
create table comments(post_id uuid,author_id uuid);
create table post_views(post_id uuid,viewer_id uuid);
create table saved_posts(post_id uuid,user_id uuid);
create table orders(id uuid,customer_id uuid);
create table order_items(order_id uuid,product_id uuid);
create table products(id uuid,seller_id uuid);
create table private.seller_settlements(seller_id uuid,order_id uuid,kind text,settled_at timestamptz);`);
await db.exec(readFileSync('supabase/migrations/20261230030000_feed.sql','utf8'));
const [a,b,c]=[1,2,3].map(n=>"'00000000-0000-0000-0000-00000000000"+n+"'");
await db.exec(`insert into auth.users(id,created_at,email_confirmed_at) values (${a},now()-interval '10 days',now()),(${b},now()-interval '10 days',now());
insert into profiles(id) select id from auth.users;insert into posts values(${c},${a},'public','active',now());
insert into orders values(${c},${b});insert into products values(${c},${a});insert into order_items values(${c},${c});`);
for(const [sql,expected] of [
['select 1',0],
[`insert into private.seller_settlements values(${a},${c},'sale',now())`,2],
[`insert into private.seller_settlements values(${a},${c},'refund',now())`,0],
[`insert into comments values(${c},${a}),(${c},${b}),(${c},${b})`,4],
[`insert into follows values(${b},${a});update private.feed_first_follow set first_at=now()-interval '2 days'`,5],
[`update auth.users set raw_app_meta_data='{"is_test":true}' where id=${b}`,0]
]){
await db.exec(sql);
const {rows}=await db.query(`select * from feed_signals(array[${c}]::uuid[])`);
if(rows[0]?.points!==expected)throw Error(JSON.stringify(rows)+' expected '+expected);

}
}finally{await db.close()}
});
