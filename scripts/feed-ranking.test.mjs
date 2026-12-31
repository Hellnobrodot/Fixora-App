import test from 'node:test';
import assert from 'node:assert/strict';
import {forYou} from '../data/feedRanking.ts';
const now = Date.UTC(2026,11,30);
const post = (id, age=0, points=0) => ({id,author_id:id,created_at:new Date(now-age*3600000).toISOString(),feedSignal:{points}});
const rank = (rows, follow=[]) => forYou(rows,new Set(follow),now).map(p=>p.id);
test('personalization, trusted signals and freshness',()=>{
 const rows=[post('a'),post('b',1,3),post('c',240,32)];
 assert.deepEqual(rank(rows),['b','a','c']);
 assert.deepEqual(rank(rows,['a']),['a','b','c']);
 assert.equal(rank([post('a'),{...post('b'),like_count:1e10,view_count:1e12}])[0],'a');
});
test('exclude fixtures, duplicates, scheduled posts and invalid dates',()=>{
 assert.deepEqual(rank([post('a'),post('a'),post('b',-1),{...post('c'),full_name:'Brelap Tester'},
 {...post('d'),body:'Test post 123'},{...post('e'),feedSignal:{excluded:true}},
 {...post('f'),created_at:'bad'},{...post('g'),body:'How to test a phone'}]),['a','g']);
});
test('author diversity, stable page boundaries and no mutations',()=>{
 const rows=Array.from({length:12},(_,i)=>({...post(String(i)),author_id:i<2?'A':String(i)}));
 const before=structuredClone(rows);
 assert.deepEqual(rank(rows).slice(0,2),['0','2']);
 assert.deepEqual(rank([...rows,post('new',0,30)]).slice(0,12),rank(rows));
 assert.deepEqual(rows,before);
});
test('temporary discovery suppresses affinity until expiry and preserves interests',()=>{
 const rows=[post('a'),{...post('b',0,2),body:'Robotics'}, {...post('c'),body:'Photography'}];
 const prefs={stem:false,topics:[],discovery:now+1000};
 const first=(p,time=now)=>forYou(rows,new Set(['a']),time,p)[0].id;
 assert.equal(first(prefs),'b');
 assert.equal(first(prefs,now+1001),'a');
 assert.equal(first({...prefs,stem:true},now+1001),'b');
 assert.equal(first({...prefs,topics:['Photography']},now+1001),'c');
});
