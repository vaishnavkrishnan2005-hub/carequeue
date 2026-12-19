import {useState,useEffect,useRef} from 'react'
import {initial,where,type State} from './queue'
const endpoint='https://carequeue-srp-live.grainycurl9.chatgpt.site/api/queue'
const delay=(ms:number)=>new Promise(ok=>setTimeout(ok,ms))
const refId=()=>crypto.randomUUID()
let testing=new URLSearchParams(location.search).get('test')==='1'
const storageKey=(k:string)=>testing?'rehearsal.'+k:k
const read=(k:string)=>{try{return JSON.parse(localStorage.getItem(storageKey(k))||'null')}catch{return null}}
const save=(k:string,v:any)=>{try{localStorage.setItem(storageKey(k),JSON.stringify(v))}catch{}}
const trackKey='carequeue.patient.tracked'
const proof=(round:number,id:string)=>'carequeue.receipt.'+round+'.'+id
const patient=(q:State)=>{
 const t=read(trackKey)
 return t?.round===q.round&&where(q,t.id)>=0?t.id:''
}
const requestKey='carequeue.live.pending'
async function send(data:any){
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),8500)
 try{
  const res=await fetch(endpoint,{method:'POST',credentials:'omit',referrerPolicy:'no-referrer',
   headers:{'Content-Type':'text/plain;charset=utf-8'},body:JSON.stringify({test:testing,...data}),signal:ctl.signal,cache:'no-store'})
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
 const [hub,hubStatus]=useState({control:{counter:false,rooms:[false,false,false]},link:'desk',booking:true,handover:false})
 const [cancelling,requests]=useState<string[]>([])
 const [pendingBook,setPending]=useState(false)
 const current=useRef(false),ready=useRef(false),counter=useRef(0),seq=useRef(0)
 const withdrawal=useRef<{id:string,round:number}|null>(null)
 const ratings=useRef<Record<string,number>>({})
 function accept(body:any,n:number,ticket?:string){
  const next=body.queue as State
  if(body.staff!==!!key.current)return
  if(next.version<ref.current.version&&ready.current||n<seq.current&&next.version===ref.current.version){
   if(ticket&&next.round===ref.current.round)select(ticket)
   return
  }
  seq.current=n
  hubStatus({control:body.control||{counter:false,rooms:[]},link:body.link||'desk',booking:body.booking!==false,handover:!!body.handover})
  const waiting:string[]=body.cancelling||[]
  requests(waiting)
  const w=withdrawal.current
  if(w&&!waiting.includes(w.id)){
   withdrawal.current=null
   if(w.round===next.round)say(where(next,w.id)<0?w.id+' cancelled.':w.id+' was not cancelled. Check the queue.')
  }
  if(next.round!==ref.current.round)ratings.current={}
  const preview=body.staff&&next.round===ref.current.round?ref.current.sel:''
  const id=ticket||(body.staff?preview:patient(next))
  next.sel=where(next,id)>=0?id:body.staff?next.lines.flatMap(l=>l.list).find(Boolean)||'':''
  if(!body.staff)next.ratings=ratings.current
  if(ticket&&!body.staff&&next.sel)save(trackKey,{id:next.sel,round:next.round})
  ready.current=true;status('online');boards(body.devices||{});set(ref.current=next)
 }
 function select(id:string){
  if(where(ref.current,id)<0)return
  set(ref.current={...ref.current,sel:id});if(!key.current)save(trackKey,{id,round:ref.current.round})
 }
 function logout(){
  session.current++;key.current='';unlock(false);boards({});say('')
  set(ref.current={...ref.current,sel:patient(ref.current),visits:[],ratings:ratings.current,predictions:{},waited:{},source:{}})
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
       recovered=body.receipt;save(proof(ref.round,body.receipt),ref.id);save(requestKey+'.book',null)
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
 async function switchClock(minutes:number|null,restart=false){
  if(current.current||!key.current)return
  current.current=true;setBusy(true);say('')
  const sid=session.current
  try{
   const test=minutes!==null
   const out=await send({op:test?'clock':'state',test,value:minutes,restart,round:ref.current.round,key:key.current})
   if(sid!==session.current||!out.staff)return
   // Ignore poll responses from the previous queue, including higher revisions.
   session.current++
   if(test!==testing){
    const url=new URL(location.href)
    if(test)url.searchParams.set('test','1')
    else url.searchParams.delete('test')
    history.replaceState(null,'',url)
    testing=test
    ready.current=false;ref.current=initial();ratings.current={}
    withdrawal.current=null;setPending(false);sessionStorage.removeItem('cq-last')
   }
   accept(out,++counter.current)
  }catch(e:any){if(sid===session.current)failure(e)}
  finally{current.current=false;setBusy(false)}
 }
 async function change(op:string,r=0,value:any=null){
  if(op==='select'){select(value);return}
  if(current.current&&op==='halt'&&key.current){
   const sid=session.current,n=++counter.current,q=ref.current
   try{
    const out=await send({op,r,key:key.current,id:refId(),round:q.round,epoch:q.epoch,changes:q.lines[r].changes})
    if(sid===session.current)accept(out,n)
   }catch(e:any){if(sid===session.current)failure(e)}
   return
  }
  if(current.current)return
  current.current=true;setBusy(true);say('')
  const sid=session.current,n=++counter.current,q=ref.current
  const ticket=op==='book'||op==='issue'
  const pending=read(requestKey+'.'+op)
  const reuse=ticket&&pending?.round===q.round&&pending.r===r&&(op==='book'||Date.now()-pending.time<300000)
  const id=['cancel','arrive','late'].includes(op)&&!key.current?read(proof(q.round,value?.token||value)):op==='rate'?q.sel:reuse?pending.id:refId()
  if(ticket)save(requestKey+'.'+op,{r,id,time:Date.now(),round:q.round})
  const body={op,r,id,value:op==='login'?null:value,round:q.round,epoch:q.epoch,changes:q.lines[r].changes,
    key:op==='login'?value:op==='book'?'':key.current}
  try{
   let out=await send(body)
   for(let i=0;out.pending&&i<10;i++){
    if(out.link==='offline')break
    await delay(i?800:1050)
    if(session.current!==sid)return
    out=await send(body)
   }
   if(out.pending){
    if(!ticket){say('Check the current queue before retrying.');return}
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
   if(op==='book')save(proof(q.round,out.ticket),id)
   if(op==='cancel'){
    if(out.cancelling?.includes(value)){withdrawal.current={id:value,round:q.round};say('Waiting for the ESP32 to confirm cancellation of '+value+'.')}
    else say(value+' cancelled.')
   }
   if(ticket)save(requestKey+'.'+op,null)
   if(op==='book'&&key.current){
    const full=await send({key:key.current})
    if(session.current!==sid)return
    out={...full,ticket:out.ticket}
   }
   accept(out,n,out.ticket)
   return out.ticket||true
  }catch(e:any){if(ticket&&e.code===409)save(requestKey+'.'+op,null);if(sid===session.current)failure(e)}
  finally{current.current=false;setBusy(false)}
 }
 return {testing,switchClock,cancelling,owned:!!read(proof(queue.round,queue.sel)),queue,change,hub,pendingBook,staff,devices,logout,connection,notice,busy,loaded:ready.current,clearNotice:()=>say('')}
}
