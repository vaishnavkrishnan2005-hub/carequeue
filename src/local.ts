import {useState,useEffect,useRef} from 'react'
import {initial,where,type State} from './queue'
const endpoint='https://carequeue-srp-live.grainycurl9.chatgpt.site/api/queue'
const delay=(ms:number)=>new Promise(ok=>setTimeout(ok,ms))
const refId=()=>crypto.randomUUID()
const read=(k:string)=>{try{return JSON.parse(localStorage.getItem(k)||'null')}catch{return null}}
const save=(k:string,v:any)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
const trackKey='carequeue.live.token'
const requestKey='carequeue.live.pending'
async function send(data:any){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),8500)
 try{
  const res=await fetch(endpoint,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
   headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify(data),signal:ctl.signal,cache:'no-store'})
  const body=await res.json()
  if(!res.ok)throw Object.assign(Error(body.error||'Please try again.'),{code:res.status})
  if(!body.pending&&!body.queue)throw Error()
  return body
 }finally{clearTimeout(timer)}
}
export function useQueue(){
 const [queue,set]=useState(initial),ref=useRef(queue),key=useRef(''),session=useRef(0)
 const [staff,unlock]=useState(false),[devices,boards]=useState<any>({})
 const [connection,status]=useState('connecting'),[notice,say]=useState(''),[busy,setBusy]=useState(false)
 const [hub,hubStatus]=useState({link:'desk',booking:true,handover:false})
 const [pendingBook,setPending]=useState(false)
 const current=useRef(false),ready=useRef(false),counter=useRef(0),seq=useRef(0)
 const ratings=useRef<Record<string,number>>({})
 function accept(body:any,n:number,ticket?:string){
  const next=body.queue as State
  if(body.staff!==!!key.current)return
  if(next.version<ref.current.version&&ready.current||n<seq.current&&next.version===ref.current.version){
   if(ticket&&next.round===ref.current.round)select(ticket)
   return
  }
  seq.current=n
  hubStatus({link:body.link||'desk',booking:body.booking!==false,handover:!!body.handover})
  const tracked=read(trackKey)
  if(next.round!==ref.current.round)ratings.current={}
  const id=ticket||(ready.current&&next.round===ref.current.round?ref.current.sel:tracked?.round===next.round?tracked.id:'A016')
  next.sel=where(next,id)<0?'A016':id
  if(!body.staff)next.ratings=ratings.current
  if(ticket)save(trackKey,{id:next.sel,round:next.round})
  ready.current=true;status('online');boards(body.devices||{});set(ref.current=next)
 }
 function select(id:string){
  if(where(ref.current,id)<0)return
  set(ref.current={...ref.current,sel:id});save(trackKey,{id,round:ref.current.round})
 }
 function logout(){
  session.current++;key.current='';unlock(false);boards({});say('')
  set(ref.current={...ref.current,visits:[],ratings:ratings.current,predictions:{},waited:{},source:{}})
 }
 function failure(e:any){
  if(!e.code){status('offline');say('Connection interrupted. Check the queue before retrying.')}
  else{if(e.code===403)logout();say(e.message)}
 }
 useEffect(()=>{
  let stopped=false,timer:number,loading=false,last=Date.now()
  const activity=()=>{last=Date.now()}
  async function poll(){
   if(loading||stopped)return
   clearTimeout(timer)
   if(key.current&&Date.now()-last>15*60000)logout()
   const sid=session.current,n=++counter.current
   loading=true
   try{
    const ref=read(requestKey+'.book')
    const body=await send({key:key.current,lookup:ref?.id,lookupRound:ref?.round})
    if(!stopped&&session.current===sid){
     let recovered:string|undefined
     if(!key.current&&!current.current){
      const match=ref&&ref.id===read(requestKey+'.book')?.id&&ref.round===body.queue.round
      setPending(!!match&&body.receipt==='pending')
      if(match&&/^[ABC][0-9]{3}$/.test(body.receipt)){
       recovered=body.receipt;save(requestKey+'.book',null)
       say('Booking confirmed · '+recovered+'. Select Token to see your QR code.')
      }else if(match&&['full','uncertain'].includes(body.receipt)){
       save(requestKey+'.book',null)
       say('Booking could not be confirmed. Check with the counter before trying again.')
      }
     }
     accept(body,n,recovered)
    }
   }catch(e:any){if(!stopped&&session.current===sid&&n>=seq.current){if(e.code===403)logout();status('offline')}}
   finally{loading=false;if(!stopped)timer=window.setTimeout(poll,document.hidden?8000:1200)}
  }
  poll()
  window.addEventListener('focus',poll);document.addEventListener('visibilitychange',poll)
  window.addEventListener('pointerdown',activity);window.addEventListener('keydown',activity)
  return ()=>{stopped=true;clearTimeout(timer);window.removeEventListener('focus',poll);document.removeEventListener('visibilitychange',poll);window.removeEventListener('pointerdown',activity);window.removeEventListener('keydown',activity)}
 },[])
 async function change(op:string,r=0,value:any=null){
  if(op==='select'){select(value);return}
  if(current.current)return
  current.current=true;setBusy(true);say('')
  const sid=session.current,n=++counter.current,q=ref.current
  const ticket=op==='book'||op==='issue'
  const pending=read(requestKey+'.'+op)
  const reuse=ticket&&pending?.round===q.round&&pending.r===r&&(op==='book'||Date.now()-pending.time<300000)
  const id=op==='rate'?q.sel:reuse?pending.id:refId()
  if(ticket)save(requestKey+'.'+op,{r,id,time:Date.now(),round:q.round})
  const body={op,r,id,value:op==='login'?null:value,round:q.round,epoch:q.epoch,changes:q.lines[r].changes,
    key:op==='login'?value:op==='book'?'':key.current}
  try{
   let out=await send(body)
   for(let i=0;out.pending&&i<10;i++){
    if(out.link==='offline')break
    await delay(i?800:1050);out=await send(body)
   }
   if(out.pending){
    setPending(true)
    say('Waiting for the hospital to confirm your number. This page will check automatically. Please do not book again.')
    return 'pending'
   }
   if(session.current!==sid)return
   if(op==='login'){
    if(!out.staff){say('Enter your staff code.');return}
    session.current++;key.current=value;unlock(true)
   }
   if(op==='rate')ratings.current[q.sel]=value
   if(ticket)save(requestKey+'.'+op,null)
   if(op==='book'&&key.current){
    const full=await send({key:key.current})
    if(session.current!==sid)return
    out={...full,ticket:out.ticket}
   }
   accept(out,n,out.ticket)
   return out.ticket||true
  }catch(e:any){if(sid===session.current)failure(e)}
  finally{current.current=false;setBusy(false)}
 }
 return {queue,change,hub,pendingBook,staff,devices,logout,connection,notice,busy,loaded:ready.current,clearNotice:()=>say('')}
}
