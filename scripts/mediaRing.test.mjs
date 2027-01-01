import test from "node:test";
import assert from "node:assert/strict";
import {shortSwipe} from "../data/mediaSwipe.ts";
import {ringPattern,createRingSession} from "../data/ringSession.ts";

test("assist short drags in either direction, leave taps and edges alone",()=>{
  assert.equal(shortSwipe(0,41,800,3),800);
  assert.equal(shortSwipe(360,321,360,2),0);
  assert.equal(shortSwipe(0,8,360,2),undefined);
  assert.equal(shortSwipe(360,420,360,2),undefined);
  assert.equal(shortSwipe(0,600,800,2),undefined);
});
test("bounded ringing ignores stale wakeups, duplicate starts and unrelated stops",async()=>{
  assert.equal(ringPattern(42).reduce((a,b)=>a+b),42000);
  const events=[];
  const s=createRingSession({play:n=>events.push(n),stop:()=>events.push(0)});
  const wake=s.wake("a",async()=>42,()=>true,true);
  s.finish("a");
  await wake;
  s.start("b",30);
  s.start("b",29);
  s.finish("a");
  assert.equal(s.current(),"b");
  s.finish("b");
  assert.deepEqual(events,[30,0]);
});
