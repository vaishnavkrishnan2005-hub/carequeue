// Hub protocol v2. Only the ESP32 may allocate in hardware mode. The cloud
// applies a contiguous, idempotent stream of operations from its journal.
import {update,all,slots,type State} from './queue.ts'
export type Pending={slot?:number,preferred?:number,key:string,room:number,due:number,order:number,walk?:boolean,onlineDeadline?:number}
export type Hub={supportsCancel?:boolean,uid:string,ack:number,seen:number,ready:boolean,drain:boolean}
export type Device={seen:number,backup:boolean}
export type Doc={
 schema?:number,
 deskCommands?:Record<number,{key:string,op:string,value:any,epoch:number,changes:number,due:number}>,
 physical?:Record<number,{op:string,time:number}>,
 auto?:{uid:string,seen:number,doctors:number[],backup:boolean,results:Record<string,string>},
 withdraw?:{room:number,order:number,token:string}[],q:State,pending:Pending[],tickets:Record<string,string>,ops:Record<string,number>,
 devices:Record<string,Device>,burst:number[],hub?:Hub,serial?:number
}
const ttl=12000
export const cap=64
export const journalLimit=128
export const last=(q:State,r:number)=>Math.max(q.floor?.[r]||0,...q.lines.flatMap(all).filter(x=>x[0]==='ABC'[r]).map(x=>+x.slice(1)))
const total=(q:State,r:number)=>q.lines[r].list.length+q.lines[r].missed.length
export function link(d:Doc,now:number){
 const h=d.hub
 if(d.q.mode==='desk')return 'desk'
 if(!h)return 'waiting'
 if(now-h.seen>=ttl)return 'offline'
 if(h.drain)return 'handover'
 return h.ready?'live':'syncing'
}
export function canBook(d:Doc,now:number){return ['live','desk'].includes(link(d,now))&&!d.hub?.drain}
export function changeMode(d:Doc,value:string,r:number,now:number){
 if(value==='recover'){
  if(link(d,now)!=='offline')throw Error('Recovery requires an unreachable hub.')
  // A powered-off master may have printed up to one full unsent journal.
  d.q.floor=[0,1,2].map(i=>Math.min(999,last(d.q,i)+journalLimit))
  d.q.lines.forEach((l,i)=>{if(l.session)l.session.through=Math.max(l.session.through,d.q.floor[i])})
  for(const p of d.pending)d.tickets[p.key]='uncertain'
  d.pending=[];d.withdraw=[]
  value='desk'
 }else if(value==='desk'&&d.hub){
  d.hub.drain=true
  return
 }else if(value==='hardware'){
  if(d.q.lines.some(l=>l.session&&l.list.some(t=>t&&(!l.session!.places[t]?.arrived||l.session!.places[t]?.fixed))))throw Error('Confirm arrivals and finish preferred-time visits before local-only operation.')
  for(const line of d.q.lines)if(line.session&&!line.list[0]&&line.list.length>1)throw Error('Call the first waiting patient before local-only operation.')
  if(Object.keys(d.deskCommands||{}).length)throw Error('Wait for the pending desk command.')
  if(d.pending.length)throw Error('Finish pending bookings and retry.')
  if(d.q.lines.some((l,i)=>l.delay||total(d.q,i)>cap))throw Error('Resume breaks and keep each room at 64 active and missed tokens or fewer.')
 }
 if(value==='hardware')for(const l of d.q.lines)l.list=l.list.filter(Boolean)
 delete d.hub;delete d.auto
 d.q=update(d.q,'mode',r,value)
}
function image(q:State){
 return q.lines.map((l,i)=>({list:l.list[0]?l.list.slice(0,cap):[],standby:l.list[0]?undefined:l.list[1],missed:l.missed.slice(0,cap),last:last(q,i),
  call:l.call,halted:l.halted,delay:l.delay,changes:l.changes}))
}
const localOps=['walk','online','next','miss','repeat','recall','halt','unhalt','full','cancel','kept']
function replay(d:Doc,event:any,now:number){
 if(!Array.isArray(event)||event.length!==4)throw Error('Event format')
 const [r,op,token,order]=event
 if(!Number.isInteger(r)||r<0||r>2||!localOps.includes(op)||!Number.isSafeInteger(order))throw Error('Event fields')
 const q=d.q,l=q.lines[r]
 if(op==='walk'||op==='online'||op==='full'){
  const p=d.pending.find(x=>x.room===r&&x.order===order)
  if(op!=='walk'&&(!p||!p.order||p.due>now))throw Error('Unknown booking')
  const full=total(q,r)>=cap||last(q,r)>=999
  if(op==='full'){
   if(!full)throw Error('Unexpected capacity conflict')
   d.tickets[p!.key]='full'
  }else{
   if(full)throw Error('Room capacity exceeded')
   d.q=update(q,'issue',r,op==='online'?'online':'walk-in')
   if(d.q.sel!==token)throw Error('Token mismatch')
   if(op==='online')d.tickets[p!.key]=token
  }
  if(op!=='walk')d.pending=d.pending.filter(x=>x!==p)
  return
 }
 if(op==='cancel'||op==='kept'){
  const request=d.withdraw?.find(w=>w.room===r&&w.order===order&&w.token===token)
  const waiting=l.list.indexOf(token)>0||l.missed.includes(token)
  if(!request||waiting!==(op==='cancel'))throw Error('Cancellation mismatch')
  if(waiting)d.q=update(q,'cancel',r,token)
  d.withdraw=d.withdraw!.filter(w=>w!==request)
  return
 }
 if(l.halted!==(op==='unhalt'))throw Error('Halt mismatch')
 if(op==='recall'){
  if(!l.missed.length||token!==l.missed[0])throw Error('Missed token mismatch')
 }else if(token!==(l.list[0]||'')||(!token&&op!=='halt'&&op!=='unhalt'))throw Error('Current token mismatch')
 d.q=update(q,op,r,op==='recall'?token:null)
}
// Automatic operation uses one authoritative queue. No device may advance
// a private copy and print it while the desk could be taking over.
export const doctorKeys=['next','miss','repeat','recall','halt','unhalt']
export function control(d:Doc,now:number){
 const a=d.auto,online=!!a&&d.q.mode==='desk'&&now-a.seen<ttl
 return {counter:online&&!a!.backup,rooms:[0,1,2].map(i=>online&&now-a!.doctors[i]<ttl)}
}
function automatic(d:Doc,b:any,now:number,mark:()=>void){
 if(d.auto&&now-d.auto.seen<ttl&&d.auto.uid!==b.uid)throw Error('Another master is connected.')
 if(!d.auto||d.auto.uid!==b.uid||now-d.auto.seen>=ttl){
  d.q.epoch++;d.q.version++
  d.auto={uid:b.uid,seen:now,doctors:[-ttl,-ttl,-ttl],backup:b.backup,results:{}}
 }
 const a=d.auto
 a.seen=now;a.backup=b.backup
 for(let i=0;i<3;i++)if(b.doctors&(1<<i))a.doctors[i]=now
 mark()
 const results:Record<string,string>={}
 if(!Array.isArray(b.commands)||b.commands.length>6)throw Error('Invalid command list')
 for(const c of b.commands){
  const [r,op,rev,id]=c
  if(!Number.isInteger(r)||r<0||r>2||typeof id!=='string'||!/^[a-f0-9]{24}$/.test(id))throw Error('Invalid input')
  if(b.epoch!==d.q.epoch){results[id]='expired';continue}
  if(a.results[id]){results[id]=a.results[id];continue}
  const l=d.q.lines[r]
  let result='rejected'
  if(op==='walk'&&!b.backup&&(l.session?slots(l,r,true).length:last(d.q,r)<999)&&total(d.q,r)<cap){
   d.q=update(d.q,'issue',r,'walk-in');result=d.q.sel
  }else if(doctorKeys.includes(op)&&control(d,now).rooms[r]&&(op==='halt'||rev===l.changes)
    &&l.halted===(op==='unhalt')&&(op!=='recall'||l.missed.length)
    &&(!['next','miss','repeat'].includes(op)||((l.list[0]||op==='next'&&l.session)&&!l.delay))){
   d.physical??={}
   d.physical[r]={op,time:now}
   if(d.deskCommands)delete d.deskCommands[r]
   d.q=update(d.q,op,r,op==='recall'?l.missed[0]:null);result='ok'
  }
  results[id]=a.results[id]=result
  const ids=Object.keys(a.results)
  if(ids.length>256)delete a.results[ids[0]]
 }
 return results
}
export function sync(d:Doc,b:any,now:number,mark:()=>void){
 if(typeof b.uid!=='string'||!/^[a-f0-9]{16,32}$/.test(b.uid)||!Number.isInteger(b.epoch)||
   !Number.isSafeInteger(b.base)||b.base<0||!Array.isArray(b.events)||b.events.length>12||
   !Number.isInteger(b.left)||b.left<b.events.length||b.left>journalLimit||typeof b.backup!=='boolean')
   throw Error('Invalid master packet')
 const heartbeat=()=>{
  for(let i=0;i<3;i++){
   for(const name of ['counter','doctor']){
    const k=name+i,old=d.devices[k],backup=name==='counter'&&b.backup
    if(name==='doctor'&&!(b.doctors&(1<<i)))continue
    if(!old||now-old.seen>4000||backup!==old.backup){d.devices[k]={seen:now,backup};mark()}
   }
  }
 }
 const snapshot=()=>({mode:d.q.mode,epoch:d.q.epoch,round:d.q.round,rooms:image(d.q),ack:0})
 if(d.q.mode==='desk'){
  if(b.left)throw Error('Unsynced events after forced takeover. Keep this unit isolated.')
  if(b.autoV1===true){
   const results=automatic(d,b,now,mark)
   heartbeat();return {...snapshot(),autoV1:true,results}
  }
  heartbeat();return snapshot()
 }
 if(d.hub&&d.hub.uid!==b.uid)throw Error('Another master owns this queue.')
 if(!d.hub||b.epoch!==d.q.epoch){
  if(b.epoch>=d.q.epoch||b.left||d.hub?.ack)throw Error('Stale master session')
  d.hub={uid:b.uid,ack:0,seen:now,ready:false,drain:!!d.hub?.drain}
  heartbeat();mark();return snapshot()
 }
 const h=d.hub
 if(h.supportsCancel!==(b.cancelV1===true)){h.supportsCancel=b.cancelV1===true;mark()}
 if(b.base>h.ack||b.base+b.left<h.ack)throw Error('Journal gap')
 for(let i=0;i<b.events.length;i++){
  if(b.base+i<h.ack)continue
  replay(d,b.events[i],now);h.ack++;mark()
 }
 const complete=h.ack===b.base+b.left
 if(b.release){
  if(!h.drain||d.pending.length||d.withdraw?.length||!complete)throw Error('Handover not ready')
  delete d.hub;d.q=update(d.q,'mode',0,'desk');mark()
  return snapshot()
 }
 if(h.ready!==complete||now-h.seen>=3000||b.events.length){h.seen=now;h.ready=complete;mark()}
 heartbeat()
 // Keep unconfirmed requests in the cloud until the board reports a result.
 // Replaying an identical poll cannot create a second result for an order.
 const orders=complete?d.pending.filter(p=>p.due<=now).slice(0,6).map(p=>[p.room,p.order]):[]
 const withdraw=complete&&h.supportsCancel?d.withdraw?.slice(0,6).map(w=>[w.room,w.order,w.token]):undefined
 return {mode:'hardware',epoch:d.q.epoch,ack:h.ack,orders,withdraw,drain:h.drain&&!d.pending.length&&!d.withdraw?.length&&complete}
}
