// Run against a disposable, empty PostgreSQL cluster listening only on its private socket.
const { Pool } = require("pg");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const host = process.argv[2];
assert(host?.startsWith("/") && fs.existsSync(host+"/PG_VERSION"));
const pool = new Pool({host, port:5432, database:"postgres", user:require("node:os").userInfo().username,max:24});
const query = (sql,args) => pool.query(sql,args).then(r=>r.rows);
const read = name=>fs.readFileSync("supabase/migrations/"+name+".sql","utf8");
async function main(){
  assert.equal((await query("show listen_addresses"))[0].listen_addresses,"");
  await query(`create role authenticated; create role anon;
    create schema private; create schema auth;
    create function auth.uid() returns uuid language sql as $$select current_setting('lab.uid')::uuid$$;
    create table private.buyer_info(member uuid primary key,address text,method_selected boolean);
    create table cart_items(id uuid primary key,user_id uuid,product_id uuid,quantity int);
    create index on cart_items(user_id);
    create table products(id uuid primary key,name text,seller_id uuid,price numeric,currency text,is_active boolean,auction_enabled boolean,stock_quantity int);
    create table orders(id uuid primary key,customer_id uuid,order_number text,status text,subtotal numeric,delivery_fee numeric,total numeric,currency text,delivery_address text,updated_at timestamptz);
    create table order_items(order_id uuid,product_id uuid,product_name text,unit_price numeric,quantity int);
    create table private.checkout_refs(ref text primary key,member uuid,purchase uuid,minor bigint,sandbox boolean,paid_at timestamptz,checkout_url text);
    create table notifications(recipient_id uuid,actor_id uuid,type text,entity_type text,entity_id uuid,message text);
    create table auth.users(id uuid primary key);
    insert into auth.users values(gen_random_uuid());
    insert into products select gen_random_uuid(),'Screen',id,100,'GHS',true,false,5000 from auth.users;`);
  await query(read("20270106100000_atomic_checkout"));
  await query(read("20261228170000_seller_settlements").split("create function public.my_shop_statement")[0]);
  await query(read("20270102100000_market").match(/create or replace function public.paystack_session[\s\S]*?end \$\$;/)[0]);
  async function seed(n){
    return query(`with buyers as (insert into private.buyer_info select gen_random_uuid(),'Lab address',true from generate_series(1,$1) returning member)
      insert into cart_items select gen_random_uuid(),member,id,1 from buyers cross join products
      returning user_id,id,product_id`,[n]);
  }
  async function checkout(row,price=100){
    const lines=[{id:row.id,product:row.product_id,price,quantity:1,currency:"GHS"}];
    return (await query(`with identity as materialized (select set_config('lab.uid',$1,true))
      select checkout_cart($2,'Lab address') as id from identity`,[row.user_id,JSON.stringify(lines)]))[0].id;
  }
  const [row] = await seed(1);
  await assert.rejects(checkout(row,1),/Price/);
  await query("alter table order_items add constraint forced_failure check(quantity<0)");
  await assert.rejects(checkout(row),/forced_failure/);
  assert.equal((await query("select count(*)::int from orders"))[0].count,0);
  await query("alter table order_items drop constraint forced_failure");
  const ids = await Promise.all(Array.from({length:32},()=>checkout(row)));
  assert.equal(new Set(ids).size,1);
  await query("insert into private.checkout_refs(ref,member,purchase,minor,sandbox) values('lab',$1,$2,10000,false)",[row.user_id,ids[0]]);
  const settle=amount=>query("select paystack_session('settle',null,false,reference_id=>'lab',amount_minor=>$1)",[amount]);
  await assert.rejects(settle(1),/Incorrect amount/);
  await Promise.all([settle(10000),settle(10000)]);
  assert.deepEqual(await query("select amount::int,stock_quantity from private.seller_settlements cross join products"),[{amount:100,stock_quantity:4999}]);
  await query("insert into private.seller_settlements select 'lab-reversal',seller_id,order_id,'refund',currency,amount,now() from private.seller_settlements");
  assert.equal((await query("select sum(case when kind='sale' then amount else -amount end)::int net from private.seller_settlements"))[0].net,0);
  console.log("Rollback, stale price, 32 retries, settlement replay and synthetic refund balance passed");
  for(const n of [100,500,1000]){
    const rows=await seed(n);
    const start=performance.now();
    const results=await Promise.all(rows.map(async row=>({id:await checkout(row),ms:performance.now()-start})));
    assert.equal(new Set(results.map(r=>r.id)).size,n);
    assert.equal((await query("select count(*)::int from cart_items"))[0].count,0);
    const ms=results.map(r=>r.ms).sort((a,b)=>a-b);
    console.log({n,p50:Math.round(ms[n/2-1]),p95:Math.round(ms[n*.95-1]),max:Math.round(ms.at(-1))});
  }
}
main().finally(()=>pool.end());
