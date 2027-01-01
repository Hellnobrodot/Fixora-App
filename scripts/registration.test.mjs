import test from 'node:test';
import assert from 'node:assert/strict';
import {registrationDelay} from '../data/registrationDelay.ts';
test("10,000 simultaneous retry schedules spread over time with bounded delay",()=>{
  for(let attempt=0;attempt<10;attempt++){
    const bins=new Map();
    for(let i=0;i<10000;i++){
      const delay=registrationDelay(attempt,i/10000);
      assert.ok(delay>=2500 && delay<=450000);
      const bin=Math.floor(delay/100);
      bins.set(bin,(bins.get(bin)||0)+1);
    }
    assert.ok(Math.max(...bins.values())<=201);
  }
});
