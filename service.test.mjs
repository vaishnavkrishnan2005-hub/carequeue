import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash,randomUUID} from 'node:crypto'
import {DatabaseSync} from 'node:sqlite'
import {handle} from './src/service.ts'
import {estimate} from './src/queue.ts'
const sha=k=>createHash('sha256').update(k).digest('hex')
function setup(){
 const sqlite=new DatabaseSync(':memory:')
 sqlite.exec('CREATE TABLE queues(id INTEGER PRIMARY KEY, revision INTEGER NOT NULL,doc TEXT NOT NULL)')
 const env={STAFF_HASH:sha('staff'),DOCTOR_HASH:sha('doctor'),COUNTER_HASH:sha('counter'),DB:{
   prepare(query){
    const st=sqlite.prepare(query)
    return {first:async()=>st.get(),bind:(...p)=>({run:async()=>({meta:st.run(...p)})})}
   }
 }}
 let now=100000
 const call=async(key='',op='state',params={},status=200)=>{
  const body={key,op,round:0,epoch:0,changes:0,id:randomUUID(),...params}
  const res=await handle(new Request('https://demo.invalid/api/queue',{method:'POST',body:JSON.stringify(body),headers:{Origin:'https://vaishnavkrishnan2005-hub.github.io'}}),env,()=>now)
  const value=await res.json()
  assert.equal(res.status,status,JSON.stringify(value).slice(0,160))
  assert.equal(res.headers.get('Access-Control-Allow-Origin'),'https://vaishnavkrishnan2005-hub.github.io')
  return value
 }
 return {call,tick:n=>now+=n}
}
test('walk-in gets the first token even if the online click arrived 999 ms earlier',async()=>{
 const {call,tick}=setup(),id=randomUUID()
 assert.ok((await call('','book',{id})).pending)
 tick(999)
 assert.equal((await call('staff','issue')).ticket,'A019')
 tick(1)
 const a=await call('','book',{id})
 assert.equal(a.ticket,'A020')
 assert.equal(estimate(a.queue.lines[0],a.ticket).wait,40)
 assert.equal((await call('','book',{id})).ticket,a.ticket)
 const z=await call('staff')
 assert.equal(z.queue.source.A019,'walk-in')
 assert.equal(z.queue.source.A020,'online')
})
test('walk-in after window, cancelled session retry and several devices',async()=>{
 const {call,tick}=setup()
 const ids=Array.from({length:4},()=>randomUUID())
 await Promise.all(ids.map(id=>call('','book',{id})))
 tick(1001)
 const dup=randomUUID()
 const walks=await Promise.all([dup,dup,randomUUID()].map(id=>call('staff','issue',{id})))
 assert.equal(walks[0].ticket,walks[1].ticket)
 assert.deepEqual([...new Set(walks.map(w=>w.ticket))].sort(),['A023','A024'])
 const a=await Promise.all(ids.map(id=>call('','book',{id})))
 assert.deepEqual(a.map(w=>w.ticket).sort(),['A019','A020','A021','A022'])
 await call('staff','reset')
 await call('','book',{id:ids[0]},409)
})
test('staff isolation and least privilege',async()=>{
 const {call}=setup()
 for(const op of ['next','issue','miss','mode','reset','login','halt','duration','priority'])await call('',op,{},403)
 await call('invalid','login',{},403)
 await call('counter','next',{},403)
 await call('doctor','issue',{},403)
 await call('doctor','mode',{},403)
 await call('staff','next')
 const g=await call()
 assert.equal(g.staff,false)
 assert.equal(g.devices,undefined)
 assert.equal(g.queue.visits.length,0)
 assert.equal((await call('staff','login')).queue.visits.length,1)
 assert.equal((await call('doctor')).queue,undefined)
})
test('exclusive desk and device control, backup lockout, stale commands, replay, repeat, recall, halt',async()=>{
 const {call,tick}=setup()
 await call('doctor','next',{},409)
 await call('staff','mode',{value:'hardware'})
 const epoch=1
 await call('staff','next',{epoch,changes:1},409)
 await call('staff','reset',{epoch,changes:1},409)
 await call('staff','issue',{epoch},409)
 await call('counter','issue',{epoch,backup:true},409)
 const id=randomUUID()
 await call('','book',{id})
 const c=await call('counter','issue',{epoch,backup:false})
 assert.equal(c.ticket,'A019')
 tick(1200)
 assert.equal((await call('','book',{id})).ticket,'A020')
 const repeat=await call('doctor','repeat',{epoch,changes:c.changes})
 assert.equal(repeat.current,c.current)
 assert.equal(repeat.call,c.call+1)
 const miss=await call('doctor','miss',{epoch,changes:repeat.changes})
 assert.equal(miss.current,'A013')
 assert.equal(miss.missed,'A012')
 const recall=await call('doctor','recall',{epoch,changes:miss.changes,value:miss.missed})
 assert.equal(recall.next,'A012')
 const halt=await call('doctor','halt',{epoch})
 assert.equal(halt.halted,true)
 assert.equal(estimate((await call()).queue.lines[0],'A016').status,'halted')
 await call('doctor','next',{epoch,changes:halt.changes},409)
 const run=await call('doctor','unhalt',{epoch,changes:halt.changes})
 const cmd={id:randomUUID(),epoch,changes:run.changes}
 for(let i=0;i<2;i++)assert.equal((await call('doctor','next',cmd)).current,'A012')
 await call('doctor','next',{...cmd,id:randomUUID()},409)
 const desk=await call('staff','mode',{epoch,value:'desk'})
 assert.equal(desk.queue.lines[0].list[0],'A012')
 await call('doctor','next',{epoch},409)
 await call('staff','mode',{epoch:2,value:'hardware'})
 await call('doctor','halt',{epoch},409)
})
test('queue changes from other client update wait and turn correctly',async()=>{
 const {call}=setup()
 let x=await call('staff','duration',{value:3})
 for(const wait of [12,9,6,3,0]){
  const l=(await call()).queue.lines[0],e=estimate(l,'A016')
  assert.equal(e.wait,wait)
  if(!wait)assert.equal(e.status,'serving')
  x=await call('staff','next',{changes:x.queue.lines[0].changes})
 }
 assert.equal(estimate((await call()).queue.lines[0],'A016').status,'done')
})
test('two simultaneous next presses complete one visit only',async()=>{
 const {call}=setup()
 const id=randomUUID()
 const a=await Promise.all([call('staff','next',{id}),call('staff','next',{id})])
 assert.deepEqual(a.map(v=>v.queue.lines[0].list[0]),['A013','A013'])
 assert.equal((await call('staff')).queue.visits.length,1)
 await call('staff','next',{},409)
})
test('missed token recalled into an empty room is called immediately',async()=>{
 const {call}=setup()
 let m=await call('staff','miss',{r:1})
 for(let i=0;i<2;i++)m=await call('staff','next',{r:1,changes:m.queue.lines[1].changes})
 const res=await call('staff','recall',{r:1,value:'B008',changes:m.queue.lines[1].changes})
 assert.deepEqual(estimate(res.queue.lines[1],'B008'),{status:'serving',wait:0,ahead:0})
 assert.equal(res.queue.lines[1].missed.length,0)
})
test('a halt survives takeover and must be cleared before reset',async()=>{
 const {call}=setup()
 await call('staff','mode',{value:'hardware'})
 await call('doctor','halt',{epoch:1})
 const d=await call('staff','mode',{epoch:1,value:'desk'})
 assert.equal(d.queue.lines[0].halted,true)
 const changes=d.queue.lines[0].changes
 await call('staff','next',{epoch:2,changes},409)
 await call('staff','reset',{epoch:2,changes},409)
 const s=await call('staff','unhalt',{epoch:2,changes})
 assert.equal(s.queue.lines[0].halted,false)
})
