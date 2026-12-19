export const rooms=['04','05','06'], clinics=['General Medicine','General Medicine','ENT']
export const ids=(prefix:string,start:number,count:number)=>Array.from({length:count},(_,i)=>prefix+String(start+i).padStart(3,'0'))
function line(list:string[],minutes:number){
 return {session:undefined as Session|undefined,list,minutes,halted:false,call:0,changes:0,automatic:false,elapsed:0,delay:0,missed:[] as string[],done:[] as string[],history:[] as number[],skips:0,returns:0}
}
export function initial(){
 return {version:0,floor:[0,0,0],epoch:0,mode:"desk",round:0,source:{} as Record<string,string>,sel:'',lines:[line([],5),line([],4),line([],7)],ratings:{} as Record<string,number>,
 visits:[] as {id:string,room:number,duration:number,wait:number,predicted:number}[], waited:{} as Record<string,number>, predictions:{} as Record<string,number>}
}
export type State=ReturnType<typeof initial>
export type Line=State['lines'][number]
export const all=(l:Line)=>[...l.list,...l.missed,...l.done].filter(Boolean)
export const where=(s:State,id:string)=>s.lines.findIndex(l=>all(l).includes(id))
export const avg=(l:Line)=>l.automatic&&l.history.length?Math.round(l.history.reduce((a,b)=>a+b,0)/l.history.length):l.minutes
export function estimate(l:Line,id:string){
 const i=id?l.list.indexOf(id):-1
 const ahead=i>0&&!l.list[0]?i-1:i
 if(ahead<0)return {ahead:0,wait:0,status:l.missed.includes(id)?'missed':l.done.includes(id)?'done':'unknown'}
 if(l.halted)return {ahead,wait:0,status:'halted'}
 if(l.session&&i>0&&id!=='new')return {ahead,wait:Math.max(0,Math.ceil((expected(l,id)-l.session.now)/minute)),status:'waiting'}
 return {ahead,wait:Math.max(0,ahead*avg(l)- (ahead?Math.min(l.elapsed,avg(l)):0))+l.delay,status:ahead?'waiting':l.delay?'paused':'serving'}
}
export const limit=(n:number,max=30)=>Math.min(max,Math.max(1,Math.round(n)||1))
export function update(prev:State,type:string,r=0,value:any=null,preferred=0,chosenTime=preferred){
 const s=type==='reset'?initial():structuredClone(prev)
 s.version=prev.version+1
 if(type==='reset'){s.epoch=prev.epoch+1;s.round=prev.round+1}
 if(type==='mode'){s.mode=value;s.epoch++}
 const l=s.lines[r], id=l.list[0], n=limit(+value)
 for(const a of s.lines)for(const t of a.list)if(t)s.predictions[t]??=estimate(a,t).wait
 function pass(t:number,includeFirst=false){
  for(const x of l.list.slice(includeFirst?0:1))s.waited[x]=(s.waited[x]||0)+t
 }
 if(type==='halt')l.halted=true
 if(type==='unhalt')l.halted=false
 if(type==='cancel'&&(l.list.indexOf(value)>0||l.missed.includes(value))){
  const i='ABC'.indexOf(value[0])
  s.floor??=[0,0,0]
  s.floor[i]=Math.max(s.floor[i],Number(value.slice(1)))
  l.list=l.list.filter(x=>x!==value)
  l.missed=l.missed.filter(x=>x!==value)
  delete s.source[value];delete s.predictions[value];delete s.waited[value]
  if(s.sel===value)s.sel=''
 }
 if(type==='share'&&l.session)l.session.share=value
 if(type==='issue'&&l.session&&s.mode==='desk')allocate(s,r,value,preferred,chosenTime)
 else if(type==='issue'){
  const prefix='ABC'[r],last=Math.max(s.floor?.[r]||0,...s.lines.flatMap(all).filter(x=>x.startsWith(prefix)).map(x=>+x.slice(1)))
  if(last<999){s.sel=prefix+String(last+1).padStart(3,'0');l.list.push(s.sel);s.source[s.sel]=value==="online"?"online":"walk-in";s.predictions[s.sel]=estimate(l,s.sel).wait}
 }
 if(type==='issue'&&s.mode==='hardware'&&l.session&&s.sel){
  const a=l.session
  a.places[s.sel]={index:+s.sel.slice(1),at:a.now,fixed:false,arrived:true,eta:0,tries:0}
  if(!a.started)a.started=a.now
 }
 if(type==='select'&&where(s,value)>=0)s.sel=value
 if(type==='duration'){l.minutes=n;l.automatic=false}
 if(type==='auto')l.automatic=!l.automatic
 if(type==='pause'&&id)l.delay=n
 if(type==='resume')l.delay=0
 if(type==='tick'&&id){
  if(l.delay){pass(1,true);l.delay--}
  else if(l.elapsed<30){pass(1);l.elapsed++}
 }
 // The first Next opens a connected room, without examining the waiting list.
 if(type==='next'&&l.session&&s.mode==='desk'){
  if(!l.session.started){l.session.started=l.session.now;type='start'}
  else if(id&&l.session.places[id]?.arrived===false)type='miss'
 }
 if(type==='next'&&id&&!l.delay){
  const duration=Math.max(l.elapsed,limit(value||l.elapsed||(l.automatic&&l.session&&s.mode==='desk'?1:avg(l))))
  pass(duration-l.elapsed)
  l.history=[...l.history.slice(-4),duration]
  s.visits.push({id,room:r,duration,wait:s.waited[id]||0,predicted:s.predictions[id]})
  l.list.shift();l.done.push(id);l.elapsed=0
 }
 if(type==='miss'&&id&&!l.delay){l.missed.push(l.list.shift()!);l.elapsed=0;l.skips++}
 if((type==='return'||type==='recall')&&l.missed.includes(value)){
  l.missed.splice(l.missed.indexOf(value),1);l.list.splice(type==='recall'?1:2,0,value);l.returns++
 }
 if(type==='priority'&&l.list.indexOf(value)>0){l.list.splice(l.list.indexOf(value),1);l.list.splice(1,0,value)}
 if(type==='move'&&r<2&&l.list.indexOf(value)>0){l.list.splice(l.list.indexOf(value),1);s.lines[1-r].list.push(value)}
 if(l.session&&s.mode==='desk'){
  const a=l.session
  if(type==='next'||type==='miss'){
   callReady(l)
   a.timerAt=a.now
  }
  if(['resume','unhalt'].includes(type)||type==='tick'&&prev.lines[r].delay)a.timerAt=a.now
  if(type==='recall'||type==='return'){
   const p=a.places[value]
   if(p){p.arrived=true;p.eta=0;p.fixed=false}
  }
  if(type==='move'&&r<2){
   const other=s.lines[1-r].session!
   const index=Math.max(other.through,0,...Object.values(other.places).map(p=>p.index))+1
   other.places[value]={...a.places[value],index}
  }
 }
 if(type==='rate'&&l.done.includes(s.sel))s.ratings[s.sel]=limit(n,5)
 for(const [i,q] of s.lines.entries()){
  const old=prev.lines[i]
  if(!q.halted&&!q.delay&&q.list[0]&&(old.list[0]!==q.list[0]||old.halted||old.delay||type==='repeat'&&i===r))q.call=old.call+1
  if(i===r&&!['select','issue','rate'].includes(type)||q.list[0]!==old.list[0])q.changes=old.changes+1
 }
 return s
}

export const minute=60000
export const midnight=(now:number)=>Math.floor((now+330*minute)/86400000)*86400000-330*minute
export const bookingOpen=8*60,clinicStart=9*60,clinicEnd=20*60
export const openForBooking=(now:number)=>{
 const minutes=(now-midnight(now))/minute
 return minutes>=bookingOpen&&minutes<clinicEnd
}
export const clock=(t:number)=>new Date(t).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'Asia/Kolkata'})
type Place={index:number,at:number,baseline?:number,fixed:boolean,arrived:boolean,eta:number,tries:number}
type Session={timerAt?:number,day:number,now:number,started:number,anchor:number,share:number,step:number,through:number,places:Record<string,Place>}
export function schedule(s:State,now:number,shares=[50,50,50]){
 const day=midnight(now)
 for(const [r,l] of s.lines.entries()){
  const anchor=day+clinicStart*minute
  const session:Session={day,now,started:l.list[0]?now:0,anchor,share:shares[r],step:avg(l),through:0,places:{}}
  l.session=session
  for(const [i,t] of all(l).entries()){
   const index=+t.slice(1)
   session.places[t]={index,at:anchor+(index-1)*session.step*minute,fixed:false,arrived:true,eta:0,tries:0}
   if(!i)session.through=Math.max(index,session.through)
  }
  if(!l.list.length)l.list=['']
 }
 return s
}
export function slots(l:Line,_r:number,walk=false,heldTime=0){
 const a=l.session
 if(!a)return []
 const result:{at:number,index:number}[]=[]
 // The published grid starts at 09:00, independently of resets or the first call.
 const start=a.day+clinicStart*minute,step=avg(l)*minute
 const occupied=new Set(Object.values(a.places).map(p=>p.index))
 const times=new Set(Object.values(a.places).map(p=>p.at))
 for(let i=a.through+1;i<=999;i++){
  const reserved=Math.ceil(i*a.share/100)>Math.ceil((i-1)*a.share/100)
  if(occupied.has(i)||reserved!==walk)continue
  const at=start+(i-1)*step
  if(!walk&&at+step>a.day+clinicEnd*minute)break
  if(times.has(at))continue
  if(!walk&&at<=a.now&&at!==heldTime)continue
  if(walk&&at+step<=a.now)continue
  result.push({at,index:i})
 }
 return result
}
export function expected(l:Line,id:string){
 const a=l.session,p=a?.places[id]
 if(!a||!p)return 0
 const index=l.list.indexOf(id)
 const waiting=Math.max(0,index-(l.list[0]?0:1))
 // Empty reservations do not count as patients. Before opening, count
 // actual patients from 09:00 IST. A preferred time remains a lower bound.
 const opening=midnight(a.now)+clinicStart*minute
 const live=Math.max(a.now,opening)+(Math.max(0,waiting*avg(l)-Math.min(avg(l),l.elapsed))+l.delay)*minute
 const delay=Math.max(0,(a.started||a.now)-(p.baseline??a.anchor))
 const planned=p.at+delay
 return Math.max(live,p.eta,p.fixed?planned:0)
}
function allocate(s:State,r:number,source:string,preferred:number,chosenTime:number){
 const l=s.lines[r],a=l.session!,walk=source==='walk-in'
 const options=slots(l,r,walk,chosenTime)
 const chosen=chosenTime?options.find(x=>x.at===chosenTime):options[0]
 if(!chosen){s.sel='';return}
 // Token numbers count successful issues. Time-slot indexes only decide
 // reservation eligibility and service order, even after a transfer.
 const prefix='ABC'[r]
 const last=Math.max(s.floor[r],...s.lines.flatMap(all).filter(t=>t[0]===prefix).map(t=>+t.slice(1)))
 if(last>=999){s.sel='';return}
 s.floor[r]=last+1
 const t=prefix+String(last+1).padStart(3,'0')
 s.sel=t;s.source[t]=source
 a.places[t]={index:chosen.index,at:chosen.at,baseline:Math.max(a.day+clinicStart*minute,a.now),fixed:!!preferred,arrived:walk,eta:0,tries:0}
 const pos=l.list.findIndex((x,i)=>i>0&&a.places[x]?.index>chosen.index)
 l.list.splice(pos<0?l.list.length:pos,0,t)
 s.predictions[t]=estimate(l,t).wait
}
function callReady(l:Line){
 const a=l.session!
 if(!a.started)a.started=a.now
 const waiting=l.list.filter(Boolean)
 l.list=['']
 for(const token of waiting){
  const p=a.places[token]
  const due=p?.fixed?p.at+Math.max(0,a.started-(p.baseline??a.anchor)):0
  if(l.list[0]||due>a.now||(!p?.arrived&&p?.eta>a.now)){l.list.push(token);continue}
  l.list[0]=token
  a.through=Math.max(a.through,p?.index||0)
 }
}
