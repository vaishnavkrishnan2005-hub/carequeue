// CareQueue prototype. A single optimistic transaction serializes all room changes.
// This module runs only on the queue service. No credentials are built into Pages.
import {initial,update,slots,schedule,midnight,minute,clinicStart,bookingOpen,openForBooking,clinicEnd,clock} from './queue.ts'
type Role='guest'|'staff'|'doctor'|'counter'
import {control,doctorKeys,sync,link,canBook,changeMode,last,cap,type Doc} from './hub.ts'
export const fresh=(now?:number):Doc=>({schema:3,q:now===undefined?initial():schedule(initial(),now),pending:[],tickets:{},ops:{},devices:{},burst:[]})
const origin='https://vaishnavkrishnan2005-hub.github.io'
const headers={'Cache-Control':'private, no-store','Access-Control-Allow-Origin':origin,'Vary':'Origin','X-Content-Type-Options':'nosniff'}
const reply=(body:any,status=200)=>Response.json(body,{status,headers})
const err=(message:string,code=409)=>reply({error:message},code)
const secure=async(key:string)=>{
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(key))
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
}
async function identify(key:unknown,env:any):Promise<Role|null>{
 if(key==null||key==='')return 'guest'
 if(typeof key!=='string'||key.length>100)return null
 const hash=await secure(key)
 if(env.STAFF_HASH===hash)return 'staff'
 if(env.DOCTOR_HASH===hash)return 'doctor'
 if(env.COUNTER_HASH===hash)return 'counter'
 return null
}
function issue(d:Doc,room:number,key:string,source:string,preferred=0,slot=preferred){
 const before=d.q.lines[room].list.length
 d.q=update(d.q,'issue',room,source,preferred,slot)
 d.tickets[key]=d.q.lines[room].list.length===before?'full':d.q.sel
}
function remember(d:Doc,key:string,now:number){
 d.ops[key]=now
 const keys=Object.keys(d.ops)
 if(keys.length>200)delete d.ops[keys[0]]
}
function mature(d:Doc,now:number){
 if(d.q.mode==='hardware')return false
 let changed=false
 for(const [room,c] of Object.entries(d.deskCommands||{})){
  const r=Number(room)
  if(c.due>now)continue
  delete d.deskCommands![r]
  changed=true
  // Every doctor action advances the room revision. Never apply a delayed
  // action to a different consultation, even after an outage or a retry.
  if(c.epoch!==d.q.epoch||c.changes!==d.q.lines[r].changes)continue
  d.q=update(d.q,c.op,r,c.value)
  remember(d,c.key,now)
 }
 const before=d.pending.length
 d.pending=d.pending.filter(p=>{
  if(p.due>now)return true
  issue(d,p.room,p.key,p.walk?'walk-in':'online',p.preferred,p.slot)
  return false
 })
 return changed||before!==d.pending.length
}
const actions=['share','next','miss','repeat','recall','halt','unhalt','return','duration','auto','pause','resume','tick','priority','move','reset','mode']

const validKey=(key:any)=>typeof key==='string'&&/^[A-Za-z0-9-]{16,64}$/.test(key)
export function apply(d:Doc,b:any,role:Role,now:number,mark:()=>void){
 const {op='state',r=0,value,id}=b
 const staff=role==='staff',board=role==='doctor'||role==='counter'
 if(!Number.isInteger(r)||r<0||r>2)return err('Choose a room.',400)
 const q=d.q,l=q.lines[r]
 const key=role+'-'+id
 if(op==='sync'){
  if(role!=='counter')return err('Master access required.',403)
  return reply(sync(d,b,now,mark))
 }
 if(board)return err('Use firmware v2. Doctor boards connect locally.',403)
 if(op==='login'&&!staff)return err('Check the staff code.',403)
 if(op==='arrive'||op==='late'){
  const t=value?.token
  if(b.round!==q.round||!validKey(id)||typeof t!=='string'||(!staff&&d.tickets[key]!==t))return err('Use your booking device.',403)
  if(!l.session||q.mode!=='desk'||((l.list.indexOf(t)<1&&!l.missed.includes(t))&&!(op==='arrive'&&t===l.list[0])))return err('Check your current status.')
  const p=l.session.places[t]
  if(!p)return err('Token unavailable.')
  if(op==='late'){
   if(p.arrived||p.tries>=2||![5,10,15,30].includes(value.minutes))return err('Check your arrival time.')
   p.eta=now+value.minutes*minute;p.tries++
  }else{
   if(t===l.list[0]&&!p.arrived){l.session.timerAt=now;l.changes++}
   p.arrived=true;p.eta=0
   if(l.missed.includes(t))d.q=update(q,'return',r,t)
  }
  d.q.version++;mark()
 }else if(op==='cancel'){
  if(b.round!==q.round||typeof value!=='string'||!(/^[ABC][0-9]{3}$/).test(value))return err('Check this booking.')
  if(!staff&&(!validKey(id)||d.tickets[key]!==value))return err('Use the browser that booked this token.',403)
  if(l.list.indexOf(value)<=0&&!l.missed.includes(value))return err('Only waiting or missed tokens can be cancelled.')
  if(q.mode==='hardware'){
   if(!canBook(d,now)||!d.hub?.supportsCancel)return err('Cancellation needs a connected, updated ESP32. Check with staff.')
   d.withdraw??=[]
   if(!d.withdraw.some(w=>w.token===value)){
    d.serial=(d.serial||0)+1
    d.withdraw.push({room:r,token:value,order:d.serial});mark()
   }
  }else{
   d.q=update(q,'cancel',r,value);mark()
  }
 }else if(op==='book'||op==='issue'){
  if(op==='issue'&&!staff)return err('Counter access required.',403)
  if(!validKey(id))return err('Invalid booking reference.',400)
  if(b.round!==q.round)return err('The demo restarted. Please try again.')
  const pending=d.pending.find(p=>p.key===key)
  if(!d.tickets[key]&&!pending){
   if(op==='issue'){
    if(b.epoch!==q.epoch||q.mode!=='desk')return err('This controller is inactive.')

   }
   if(op==='book'&&l.session){
    if(now<midnight(now)+bookingOpen*minute)return err('Online booking opens at 8:00 AM IST.')
    if(!openForBooking(now))return err('Online booking closed at '+clock(midnight(now)+clinicEnd*minute)+' IST. Reopens at 8:00 AM.')
    if(midnight(now)!==l.session.day)return err('Waiting for staff to start the new day.')
    if(q.mode==='desk'){
     const open=slots(l,r)
     const held=d.pending.filter(p=>p.room===r&&!p.walk)
     if(held.length>=open.length)return err('No online times available today.')
     if(value!=null&&(!Number.isSafeInteger(value)||value<=now||!open.some(x=>x.at===value)||held.some(p=>p.slot===value)))return err('Time unavailable. Select another slot.')
    }else if(value!=null)return err('Preferred times require automatic control.')
   }
   if(last(q,r)>=999||(l.session&&q.mode==='desk'&&op==='issue'&&!slots(l,r,true).length))return err('Room full. Contact staff.')
   if(op==='issue'&&control(d,now).counter){
    // A desk walk-in is also a booking. Keep it separate from physical
    // tickets and ahead of online bookings in the same open window.
    d.serial=(d.serial||0)+1
    const due=now+1000
    for(const p of d.pending)if(p.room===r&&!p.walk&&(p.onlineDeadline??p.due)>now){
     p.onlineDeadline??=p.due
     p.due=Math.max(p.due,due)
    }
    d.pending.push({key,room:r,due,order:d.serial,walk:true})
    d.pending.sort((a,b)=>Number(!!b.walk)-Number(!!a.walk)||a.order-b.order)
   }else if(op==='book'){
    if(!canBook(d,now))return err('Online booking paused. Please check with the counter.',503)
    if(q.mode==='hardware'&&l.list.length+l.missed.length>=cap)return err('Room full. Contact staff.')
    d.burst=d.burst.filter(t=>now-t<10000)
    if(d.burst.length>=20)return err('Busy. Try again in a few seconds.',429)
    d.burst.push(now)
    // No booking is discarded. A physical walk-in is confirmed first.
    d.serial=(d.serial||0)+1
    const slot=l.session&&q.mode==='desk'?(value||slots(l,r).find(x=>!d.pending.some(p=>p.room===r&&p.slot===x.at))?.at):undefined
    d.pending.push({key,room:r,due:now+1000,order:d.serial,slot,preferred:value||undefined})
   }else issue(d,r,key,'walk-in')
   mark()
  }
  if(d.tickets[key]==='uncertain')return err('Please verify the number at the desk before rebooking.')
  if(d.tickets[key]==='full')return err('Room full. Contact staff.')
  if(!d.tickets[key])return reply({pending:true,link:link(d,now)})
 }else if(op==='rate'){
  if(!Number.isInteger(value)||value<1||value>5||b.round!==q.round||!l.done.includes(id))return err('Complete the visit first.')
  if(q.ratings[id]!==value){d.q=update({...q,sel:id},op,r,value);mark()}
 }else if(op!=='state'&&op!=='login'){
  if(!actions.includes(op)||!staff)return err('Staff access required.',403)
  if(!validKey(id))return err('Invalid command reference.',400)
  if(!d.ops[key]){
   if(b.epoch!==q.epoch)return err('Control changed. Refresh and retry.')
   if(op==='mode'){
    if(!['desk','hardware','recover'].includes(value)||value===q.mode)return err('Check the control mode.')
    changeMode(d,value,r,now)
   }else{
    if(q.mode!=='desk')return err('This controller is inactive.')
    const shared=doctorKeys.includes(op)&&op!=='halt'
    const physical=d.physical?.[r]
    if(shared&&physical?.op===op&&now-physical.time<1000)return err('Already handled by the doctor board.')
    if(op==='halt'&&d.deskCommands?.[r]){delete d.deskCommands[r];mark()}
    if(op!=='halt'&&b.changes!==l.changes)return err('This room changed. Check the current token and try again.')
    if(l.halted&&!['unhalt','reset'].includes(op))return err('Queue halted. Resume first.')
    if(op==='move'&&r<2&&l.session?.places[value]?.fixed)return err('Cancel the preferred time before transferring.')
    if(op==='move'&&r<2&&q.lines[1-r].halted)return err('Destination halted.')
    if(op==='share'&&(!l.session||!Number.isInteger(value)||value<10||value>90||value%10||d.pending.some(x=>x.room===r)))return err('Choose 10–90% after pending bookings finish.')
    if(op==='next'&&l.session&&now<midnight(now)+clinicStart*minute)return err('Consultations start at 9:00 AM IST.')
    if(['miss','repeat','next'].includes(op)&&((!l.list[0]&&!(op==='next'&&l.session))||l.delay))return err('No active consultation.')
    if(op==='unhalt'&&!l.halted)return err('Already running.')
    if(op==='halt'&&l.halted)return err('Already halted.')
    if(['priority','move'].includes(op)&&(l.list.indexOf(value)<=0||op==='move'&&r>1))return err('Check the selected token.')
    if(['return','recall'].includes(op)&&!l.missed.includes(value))return err('This token is not on the missed list.')
    if(['pause','duration','next'].includes(op)&&value!=null&&(!Number.isInteger(value)||value<0||value>30))return err('Check the minutes.',400)
    if(shared&&(control(d,now).rooms[r]||d.deskCommands?.[r])){
     d.deskCommands??={}
     const pending=d.deskCommands[r]
     if(pending&&pending.key!==key)return err('A desk action is pending in this room.')
     if(!pending){
      d.deskCommands[r]={key,op,value,epoch:q.epoch,changes:l.changes,due:now+1000}
      mark()
     }
     return reply({pending:true,command:true})
    }
    if(op==='reset'){
     if(Object.keys(d.deskCommands||{}).length)return err('Wait for the pending desk action.')
     if(q.lines.some(x=>x.halted))return err('Clear emergency halts before resetting.')
     delete d.physical;delete d.withdraw;Object.assign(d,fresh(),{q,devices:d.devices})
    }
   }
   if(op!=='mode')d.q=update(q,op,r,value)
   if(op==='reset'&&q.lines[0].session)schedule(d.q,now,q.lines.map(l=>l.session!.share))
   remember(d,key,now)
   mark()
  }
 }
 const state=d.q
 const ticket=op==='issue'||op==='book'?d.tickets[key]:undefined
 // Patients need order and timing, never visits, feedback, control logs or keys.
 const queue=staff?state:{...state,sel:'',source:{},visits:[],ratings:{},waited:{},predictions:{},
   lines:state.lines.map(({history,skips,returns:back,...line})=>({...line,history:history.length?[Math.round(history.reduce((a,b)=>a+b,0)/history.length)]:[],skips:0,returns:0}))}
 const devices=staff?Object.fromEntries(Object.entries(d.devices).map(([name,v])=>[name,{online:now-v.seen<16000,backup:v.backup}])):undefined
 // Requests that lost their HTTP response can check the reference without
 // placing a new booking. No sequential token lookup can claim a receipt.
 const ref=role==='guest'&&validKey(b.lookup)&&b.lookupRound===state.round?'guest-'+b.lookup:''
 const receipt=ref?(d.tickets[ref]||(d.pending.some(p=>p.key===ref)?'pending':'missing')):undefined
 return reply({control:staff?control(d,now):undefined,cancelling:d.withdraw?.map(w=>w.token)||[],queue,ticket,staff,devices,receipt,link:link(d,now),booking:canBook(d,now)&&(!state.lines[0].session||openForBooking(now)&&state.lines[0].session.day===midnight(now)),handover:!!d.hub?.drain})
}
export async function handle(req:Request,env:any,clock=Date.now){
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST, GET, OPTIONS','Access-Control-Allow-Headers':'Content-Type'}})
 if(!['GET','POST'].includes(req.method))return err('Method unavailable.',405)
 const from=req.headers.get('Origin')
 if(from&&from!==origin&&from!==new URL(req.url).origin)return err('Unsupported origin.',403)
 if(Number(req.headers.get('Content-Length'))>2048)return err('Request too large.',413)
 const b=req.method==='GET'?{}:await req.json().catch(()=>null) as any
 if(!b||typeof b!=='object'||Array.isArray(b)||JSON.stringify(b).length>2048)return err('Bad request.',400)
 const role=await identify(b.key,env)
 if(!role)return err('Access code rejected.',403)
 // The shared rehearsal queue has its own receipts, clock and revision.
 // Never route hardware traffic to the rehearsal document.
 const test=b.test===true, rowId=test?2:1
 const setting=b.op==='clock'
 if(setting&&(!test||role!=='staff'))return err('Staff test access required.',403)
 if(test&&(role==='counter'||role==='doctor'||b.op==='mode'))return err('Hardware uses real time only.',403)
 if(setting&&(!Number.isInteger(b.value)||b.value<0||b.value>=1440))return err('Choose a valid time.',400)
 const db=env.DB
 for(let attempt=0;attempt<12;attempt++){
  const row=await db.prepare('SELECT revision,doc FROM queues WHERE id='+rowId).first()
  const real=clock()
  const d:Doc & {offset?:number,measured?:boolean}=row?JSON.parse(row.doc):fresh(real)
  let now=real+(test?d.offset||0:0)
  let dirty=!row
  // Expire the previous day's receipts and pending work atomically.
  // An offline master must sync its journal before a new day can start.
  if(d.q.mode==='desk'&&d.q.lines[0].session&&midnight(now)>d.q.lines[0].session.day){
   const previous=d.q
   const q=schedule(update(previous,'reset'),now,previous.lines.map(l=>l.session!.share))
   q.lines.forEach((l,i)=>{
    const old=previous.lines[i]
    l.halted=old.halted
    l.minutes=old.minutes;l.automatic=old.automatic
   })
   delete d.deskCommands;delete d.withdraw;delete d.physical;delete d.auto
   Object.assign(d,fresh(),{q,archive:previous});dirty=true
  }
  if(!d.schema&&d.q.mode==='desk'){
   schedule(d.q,now);d.schema=3;d.q.version++;dirty=true
  }
  // Migrate earlier demo queues without treating sample averages as real visits.
  if(!d.measured){
   d.q.lines.forEach((l,i)=>{l.history=d.q.visits.filter(v=>v.room===i).slice(-5).map(v=>v.duration)})
   d.measured=true;dirty=true
  }
  if(setting){
   // Set a running IST clock. Changing it never rewinds completed visits.
   if(b.restart===true){
    const q=schedule(update(d.q,'reset'),now,d.q.lines.map(l=>l.session!.share))
    Object.assign(d,fresh(),{q})
   }else{
    if(b.round!==d.q.round)return err('Refresh the test queue first.')
    if(d.pending.length)return err('Finish the pending booking before changing time.')
    d.q.version++
   }
   now=midnight(now)+b.value*minute
   d.offset=now-real
   d.burst=[]
   dirty=true
  }
  for(const l of d.q.lines)if(l.session){
   const a=l.session
   a.now=now
   // Count whole minutes from check-in or call, excluding breaks and halts.
   // Polls are read-only. The next write persists both elapsed and its anchor.
   if(d.q.mode==='desk'&&l.list[0]&&a.places[l.list[0]]?.arrived&&!l.halted&&!l.delay){
    if(!a.timerAt||a.timerAt>now){a.timerAt=now;dirty=true}
    const delta=Math.floor((now-a.timerAt)/minute)
    const added=Math.min(30-l.elapsed,delta)
    if(added)for(const t of l.list.slice(1))d.q.waited[t]=(d.q.waited[t]||0)+added
    l.elapsed+=added
    a.timerAt+=delta*minute
   }
   if(d.q.mode==='desk'&&!l.list.length)l.list=['']
  }
  dirty=mature(d,now)||dirty
  let result:Response
  try{result=apply(d,setting?{op:'state'}:b,role,now,()=>{dirty=true})}
  catch(e){return err(e instanceof Error?e.message:'Invalid queue request.')}
  if(!dirty)return result
  // Only a writer still looking at the same database revision may commit.
  const stmt=row?db.prepare('UPDATE queues SET doc=?,revision=revision+1 WHERE id='+rowId+' AND revision=?').bind(JSON.stringify(d),row.revision):
    db.prepare('INSERT OR IGNORE INTO queues(id,revision,doc) VALUES ('+rowId+',1,?)').bind(JSON.stringify(d))
  if((await stmt.run()).meta.changes===1)return result
 }
 return err('Busy. Please retry.',503)
}
