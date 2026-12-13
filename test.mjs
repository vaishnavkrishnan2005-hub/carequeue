import { test } from "node:test";
import assert from "node:assert/strict";
import { INITIAL, estimate, token, validAction, apply, PATIENT, FIRST, LAST } from "./src/queue.ts";

test("Initial patient and every call, including the exact turn and the subsequent tokens", () => {
  let q = INITIAL;
  assert.equal(token(PATIENT), "A016");
  for (const [serving, ahead, wait, status] of [
    ["A012",4,20,"waiting"],["A013",3,15,"waiting"],["A014",2,10,"waiting"],
    ["A015",1,5,"waiting"],["A016",0,0,"serving"],["A017",0,0,"completed"],
    ["A018",0,0,"completed"]
  ]) {
    assert.equal(token(q.current), serving);
    assert.deepEqual(estimate(q), { ahead, wait, status, finished:false });
    q = apply(q,{type:"next"});
  }
  assert.deepEqual(estimate(q), {ahead:0,wait:0,status:"completed",finished:true});
  assert.equal(apply(q,{type:"next"}).current,LAST+1);
  const reset=apply(q,{type:"reset"});
  assert.deepEqual(reset,{...INITIAL,version:8});
});

test("A duration change immediately recalculates the same token",()=>{
  let q=apply(INITIAL,{type:"duration",minutes:8});
  assert.equal(estimate(q).wait,32);
  q=apply(q,{type:"next"});
  assert.equal(estimate(q).wait,24);
  q=apply(q,{type:"duration",minutes:1});
  assert.equal(estimate(q).wait,3);
  assert.equal(apply(q,{type:"reset"}).minutes,5);
});

test("All 30 durations, for every position in the demo, including closed",()=>{
  for(let current=FIRST;current<=LAST+1;current++) for(let minutes=1;minutes<=30;minutes++){
    const q = {current,minutes,version:0};
    const count = [12,13,14,15].filter(n=>n>=current).length;
    assert.equal(estimate(q).ahead,count);
    assert.equal(estimate(q).wait,count*minutes);
    assert.equal(estimate(q).finished,current===LAST+1);
    assert.equal(estimate(q).status==="serving",current===16);
  }
});
test("No malformed or out-of-range inputs",()=>{
  for(const minutes of [0, -1, 31, 2.1, "5", null, NaN]) assert.equal(validAction({type:"duration",minutes}),false);
  for(const minutes of [1, 5, 30]) assert.equal(validAction({type:"duration",minutes}),true);
  for(const action of [null, {}, {type:"skip"}, "next", undefined]) assert.equal(validAction(action),false);
});
