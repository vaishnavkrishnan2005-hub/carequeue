import {handle} from './src/service.ts'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
let doc,now=100000
const key='x'.repeat(32),hash=s=>createHash('sha256').update(s).digest('hex')
const env={DEVELOPER_HASH:hash(key),COUNTER_HASH:hash('board'),DB:{prepare(){return {first:()=>doc&&({doc,revision:1}),bind(s){return {run(){doc=s;return {meta:{changes:1}}}}}}}}}
async function post(b,status=200){let r=await handle(new Request('https://test/api/queue',{method:'POST',body:JSON.stringify(b)}),env,()=>now);assert.equal(r.status,status);return r.json()}
await post({op:'scanStart'},403)
let {id}=await post({op:'scanStart',key})
let p={op:'sync',key:'board',uid:'a'.repeat(16),epoch:0,base:0,left:0,events:[],backup:false,doctors:3,rssi:-50}
assert.equal((await post(p)).scanId,id)
let read={op:'scanRead',key,id}
await post({...p,scanId:'old'})
assert.equal((await post(read)).report,undefined)
await post({...p,scanId:id})
assert.equal((await post(read)).report.doctors,3)
assert(!JSON.stringify(await post({})).includes(id))
let next=await post({op:'scanStart',key})
now+=21000
await post({...p,scanId:next.id})
assert.equal((await post({...read,id:next.id})).expired,true)
console.log('passed')