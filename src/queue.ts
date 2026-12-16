export const rooms=['04','05','06'], clinics=['General Medicine','General Medicine','ENT']
export const ids=(prefix:string,start:number,count:number)=>Array.from({length:count},(_,i)=>prefix+String(start+i).padStart(3,'0'))
function line(list:string[],minutes:number){
 return {list,minutes,halted:false,call:0,changes:0,automatic:false,elapsed:0,delay:0,missed:[] as string[],done:[] as string[],history:[minutes-1,minutes+1,minutes,minutes-1,minutes+1],skips:0,returns:0}
}
export function initial(){
 return {version:0,floor:[0,0,0],epoch:0,mode:"desk",round:0,source:{} as Record<string,string>,sel:'',lines:[line(ids('A',12,7),5),line(ids('B',8,3),4),line(ids('C',4,5),7)],ratings:{} as Record<string,number>,
 visits:[] as {id:string,room:number,duration:number,wait:number,predicted:number}[], waited:{} as Record<string,number>, predictions:{} as Record<string,number>}
}
export type State=ReturnType<typeof initial>
export type Line=State['lines'][number]
export const all=(l:Line)=>[...l.list,...l.missed,...l.done]
export const where=(s:State,id:string)=>s.lines.findIndex(l=>all(l).includes(id))
export const avg=(l:Line)=>l.automatic?Math.round(l.history.reduce((a,b)=>a+b,0)/l.history.length):l.minutes
export function estimate(l:Line,id:string){
 const ahead=l.list.indexOf(id)
 if(ahead<0)return {ahead:0,wait:0,status:l.missed.includes(id)?'missed':l.done.includes(id)?'done':'unknown'}
 if(l.halted)return {ahead,wait:0,status:'halted'}
 return {ahead,wait:Math.max(0,ahead*avg(l)- (ahead?Math.min(l.elapsed,avg(l)):0))+l.delay,status:ahead?'waiting':l.delay?'paused':'serving'}
}
export const limit=(n:number,max=30)=>Math.min(max,Math.max(1,Math.round(n)||1))
export function update(prev:State,type:string,r=0,value:any=null){
 const s=type==='reset'?initial():structuredClone(prev)
 s.version=prev.version+1
 if(type==='reset'){s.epoch=prev.epoch+1;s.round=prev.round+1}
 if(type==='mode'){s.mode=value;s.epoch++}
 const l=s.lines[r], id=l.list[0], n=limit(+value)
 for(const a of s.lines)for(const t of a.list)s.predictions[t]??=estimate(a,t).wait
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
 if(type==='issue'){
  const prefix='ABC'[r],last=Math.max(s.floor?.[r]||0,...s.lines.flatMap(all).filter(x=>x.startsWith(prefix)).map(x=>+x.slice(1)))
  if(last<999){s.sel=prefix+String(last+1).padStart(3,'0');l.list.push(s.sel);s.source[s.sel]=value==="online"?"online":"walk-in";s.predictions[s.sel]=estimate(l,s.sel).wait}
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
 if(type==='next'&&id&&!l.delay){
  const duration=Math.max(l.elapsed,limit(value||l.elapsed||avg(l)))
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
 if(type==='rate'&&l.done.includes(s.sel))s.ratings[s.sel]=limit(n,5)
 for(const [i,q] of s.lines.entries()){
  const old=prev.lines[i]
  if(!q.halted&&!q.delay&&q.list[0]&&(old.list[0]!==q.list[0]||old.halted||old.delay||type==='repeat'&&i===r))q.call=old.call+1
  if(i===r&&!['select','issue','rate'].includes(type)||q.list[0]!==old.list[0])q.changes=old.changes+1
 }
 return s
}
