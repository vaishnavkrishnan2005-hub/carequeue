import {playML,sequence,silence} from './audio'
import {SerialPanel,oledLines} from './serial'
import React,{useState,useRef,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {LockKeyhole,LogOut,UserRound,Stethoscope,RotateCcw,MapPin,Clock3,Radio,Ticket,UsersRound,Calculator,Minus,Plus,Check,X,BellRing,FlaskConical,Hospital,Timer,Grid3x3,Monitor,ChartColumn,Volume2,QrCode,Delete,Printer,Pause,Play,Languages,ChevronDown} from 'lucide-react'
import {useQueue} from './local'
import {bookingOpen,clinicStart,clinicEnd,openForBooking,minute,midnight,slots,expected,clock,rooms,clinics,all,avg,estimate,where,limit, type State,type Line} from './queue'
import QR from 'qrcode-generator'
import jsQR from 'jsqr'
const routes=['patient','staff','kiosk','display','admin']
const names=['Patient','Staff','Kiosk','Display','Insights']
const icons=[UserRound,Stethoscope,Grid3x3,Monitor,ChartColumn]
const langNames=['English','മലയാളം','हिन्दी']
const langs=['en-IN','ml-IN','hi-IN']
const waitLabels=['Estimated wait','കാത്തിരിപ്പ് സമയം','अनुमानित प्रतीक्षा']
const labels=[['Now serving','Your token','People ahead'],['ഇപ്പോൾ','നിങ്ങളുടെ ടോക്കൺ','മുന്നിലുള്ളവർ'],['वर्तमान टोकन','आपका टोकन','आपसे आगे']]
const unit=['min','മിനിറ്റ്','मिनट']
const initialRoute=()=>Math.max(0,routes.indexOf(location.hash.slice(1)))
function summary(l:Line,t:string,r:number,g:number){
 const {wait,status,ahead}=estimate(l,t)
 if(status==='halted'){
  const title=['Queue halted','ക്യൂ നിർത്തിവച്ചു','कतार रुकी है'][g],msg=['Please wait for staff to resume calls.','അറിയിപ്പ് വരുന്നതുവരെ കാത്തിരിക്കുക.','कृपया अगली सूचना का इंतज़ार करें।'][g]
  return {title,msg,voice:title+'. '+msg,ml:['halt']}
 }
 const title=status==='missed'?['Token missed','ടോക്കൺ വിട്ടുപോയി','टोकन छूट गया']:status==='done'?['Visit complete','പരിശോധന കഴിഞ്ഞു','जाँच पूरी हुई']:status==='serving'?['It’s your turn!','നിങ്ങളുടെ ഊഴം!','आपकी बारी है!']:status==='paused'?['On break','ഇടവേള','विराम']:waitLabels
 const msg=status==='missed'?['Ask staff to rejoin the queue.','വീണ്ടും ചേരാൻ കൗണ്ടറിൽ അറിയിക്കുക.','दोबारा जुड़ने के लिए काउंटर पर जाएँ।']:status==='done'?['Thank you for visiting.','നന്ദി.','धन्यवाद।']:status==='serving'?['Please proceed to Room '+rooms[r]+'.','റൂം '+rooms[r]+' ലേക്ക് വരൂ.','कमरा '+rooms[r]+' में जाएँ।']:l.delay?['Includes a '+l.delay+' min break.','ഇടവേള ഉൾപ്പെടെ '+wait+' മിനിറ്റ്.','विराम सहित '+wait+' मिनट।']:ahead<=3?[ahead===1?'You’re next. Stay nearby.':'Please return to the waiting area.','കാത്തിരിപ്പ് സ്ഥലത്ത് എത്തുക.','प्रतीक्षा कक्ष में आएँ।']:['Average consultation · '+avg(l)+' min','ശരാശരി '+avg(l)+' മിനിറ്റ്','औसत '+avg(l)+' मिनट']
 return {ml:sequence(l,t,r),title:title[g],msg:msg[g],voice:labels[g][1]+' '+t.split('').join(' ')+'. '+title[g]+'. '+(['waiting','paused'].includes(status)?labels[g][2]+' '+ahead+'. '+wait+' '+unit[g]+'. ':'')+msg[g]}
}
function speak(text:string,g:number,ml:string[]=['enabled']){
 silence()
 if(g===1){void playML(ml);return}
 if(!window.speechSynthesis){alert('Read aloud is unavailable across all connected devices.');return}
 const v=speechSynthesis.getVoices().find(v=>v.lang.startsWith(langs[g].slice(0,2)))
 if(!v&&g&&speechSynthesis.getVoices().length){alert('This device has no '+langNames[g]+' voice. Select English or install a voice.');return}
 speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(text);u.lang=langs[g];if(v)u.voice=v;u.rate=.9;speechSynthesis.speak(u)
}
function Card({label,value,i=0}:any){
 const Icon=[Radio,Ticket,UsersRound,Timer,Check,RotateCcw][i]
 return <div className={'card metric '+['teal','blue','amber'][i%3]}><span className="icon-block"><Icon/></span><div><div className="metric-name">{label}</div><strong>{value}</strong></div></div>
}
function Code({id}:{id:string}){
 const q=QR(0,'M');q.addData(id);q.make()
 return <div className="qr" aria-label={'QR code for '+id} dangerouslySetInnerHTML={{__html:q.createSvgTag(5,20)}}/>
}
function Reader({receive,cancel}:any){
 const vid=useRef<HTMLVideoElement>(null), [error,set]=useState('')
 useEffect(()=>{
 let active=true,stream:MediaStream, timer:number
 const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d',{willReadFrequently:true})!
 async function start(){
 try{
 stream=await navigator.mediaDevices.getUserMedia({video:{facingMode:'environment'},audio:false})
 if(!active){stream.getTracks().forEach(t=>t.stop());return}
 const v=vid.current!;v.srcObject=stream;await v.play()
 if(!active)return
 timer=window.setInterval(()=>{
 if(!v.videoWidth)return
 canvas.width=480;canvas.height=Math.round(480*v.videoHeight/v.videoWidth)
 ctx.drawImage(v,0,0,canvas.width,canvas.height)
 const code=jsQR(ctx.getImageData(0,0,canvas.width,canvas.height).data,canvas.width,canvas.height)
 if(code)receive(code.data)
 },240)
 }catch{set('Camera unavailable. Close this panel and use the keypad.')}
 }
 start();return ()=>{active=false;clearInterval(timer);stream?.getTracks().forEach(t=>t.stop())}
 },[])
 return <div className="scan"><video ref={vid} muted playsInline/><p>{error||'Point the camera at a CareQueue token.'}</p><button onClick={cancel}>Close camera</button></div>
}
function Kiosk({s,g,stale}:any){
 const [digits,setDigits]=useState(''),[prefix,setPrefix]=useState('A'),[result,setResult]=useState(()=>sessionStorage.getItem('cq-last')||''),[scan,setScan]=useState(false)
 useEffect(()=>{sessionStorage.setItem('cq-last',result)},[result])
 const r=where(s,result),l=s.lines[r],e=l&&estimate(l,result),info=l&&summary(l,result,r,g)
 function lookup(raw:string){
 const id=raw.toUpperCase().trim()
 setScan(false)
 if(!/^[ABC][0-9]{3}$/.test(id)||where(s,id)<0){setResult('invalid');setDigits('');return}
 setPrefix(id[0]);setDigits(id.slice(1));setResult(id)
 }
 function press(k:string){
 if(k==='OK'){lookup(digits?prefix+digits.padStart(3,'0'):'');return}
 const base=result?'':digits;setResult('');setDigits(k==='del'?base.slice(0,-1):(base+k).slice(0,3))
 }
 useEffect(()=>{const handle=(ev:KeyboardEvent)=>{if(scan||document.querySelector('dialog[open]')||ev.target instanceof HTMLSelectElement)return
 if(/^\d$/.test(ev.key)||ev.key==='Backspace'||ev.key==='Enter'){ev.preventDefault();press(ev.key==='Enter'?'OK':ev.key==='Backspace'?'del':ev.key)}}
 window.addEventListener('keydown',handle);return()=>window.removeEventListener('keydown',handle)})
 const lines=result&&stale?[result==='invalid'?'':result,'NO LIVE UPDATE','Check at counter','Please wait']:result?oledLines(s,result):['ENTER TOKEN',prefix+digits.padEnd(3,'_'),'','Press OK to check']
 return <div className="kiosk-grid">
 <section className="device">
 <div className="device-head"><span>CareQueue</span><small>128 × 64 OLED</small></div>
 <div className="screen" role="status" aria-label={lines.join(' ')}>
 <svg viewBox="0 0 128 64" width="128" height="64" aria-hidden="true">{lines.map((line,i)=><text x="64" y={13+15*i} textAnchor="middle" fontSize={i===1&&!result?14:11} key={i}>{line}</text>)}</svg></div>
 <div className="letters">{['A','B','C'].map(a=><button key={a} aria-pressed={prefix===a} onClick={()=>{setPrefix(a);setResult('');setDigits('')}}>{a}</button>)}</div>
 <div className="pad">{['1','2','3','4','5','6','7','8','9','del','0','OK'].map(k=><button key={k} aria-label={k==='del'?'Backspace':k} onClick={()=>press(k)}>{k==='del'?<Delete/>:k}</button>)}</div>
 </section>
 <section className="card panel guide"><h2>{l?result+' · Room '+rooms[r]:['Check a token','ടോക്കൺ പരിശോധിക്കുക','टोकन जाँचें'][g]}</h2>
 {l?<><h3 className="result">{info.title} {['waiting','paused'].includes(e.status)&&e.wait+' '+unit[g]}</h3><p>{info.msg}</p><button className="primary" disabled={stale} onClick={()=>speak(info.voice,g,info.ml)}><Volume2/> {['Read aloud','കേൾക്കുക','सुनें'][g]}</button></>:<p>{['Choose a letter, enter the number and press OK.','അക്ഷരവും നമ്പറും നൽകി OK അമർത്തുക.','अक्षर चुनें, संख्या डालें और OK दबाएँ।'][g]}</p>}
 <div className="row"><button className="soft" onClick={()=>{setResult('');setDigits('');setScan(false)}}>Clear</button><button className="soft" onClick={()=>setScan(!scan)}><QrCode/>Scan QR</button></div>
 {scan&&<Reader receive={lookup} cancel={()=>setScan(false)}/>}
 <hr/><h3>Optional lookup station</h3><p>Enter a printed walk-in token or a number booked online. A shared keypad lets people check their wait without a phone.</p>
 <p>This screen simulates the keypad and OLED. Connect the optional USB lookup unit below. The doctor units connect to the main ESP32 over local Wi-Fi.</p><SerialPanel s={s} stale={stale}/></section></div>
}
function Progress({l,id}:any){
 const e=estimate(l,id),m=avg(l)
 const order=[...l.done.slice(-Math.max(0,7-l.list.length)),...l.list].slice(-999)
 const items=l.list.length>=7?l.list:order
 return <section className="card timeline"><div className="timeline-heading"><h2>Queue progress</h2></div>
 <div className="track">{items.filter(Boolean).map((x:string,i:number)=><div className={x===l.list[0]?'now':x===id?'you':''} key={x}><b>{x}</b><small>{l.done.includes(x)?'Done':x===l.list[0]?l.halted?'Halted':l.delay?'Paused':'Serving':x===id?'Tracked':'Waiting'}</small></div>)}</div>
 {l.missed.includes(id)&&<p className="tracking">{id} is on the missed list. Staff can restore it.</p>}
 <details><summary><Calculator/> How it’s calculated <ChevronDown/></summary>
 {e.status==='halted'?<p>Estimates resume when the doctor restarts the queue.</p>:e.status==='missed'?<p>There is no estimate until the token rejoins.</p>:e.status==='done'?<p>Completed consultations have no waiting time.</p>:<><p>Count everyone ahead in service order, including the current patient. Subtract time already spent on the current visit, then add the remaining break.</p>
  {l.session&&!l.session.started||l.session?.places[id]?.fixed?<p>Estimates start at 9 AM and count patients ahead. A preferred time can move your call later. The doctor starts the session before calling anyone.</p>:<h3>{e.ahead} × {m} min − {e.ahead?Math.min(l.elapsed,m):0} min + {l.delay} min = {e.wait} min</h3>}
 <p>{l.automatic?'After the first completed visit, the average uses up to five recent visits, rounded to the nearest minute.':'Staff set the average consultation time.'} Staff update visit progress with the visit timer. Actual visits can take longer.</p></>}
 </details></section>
}
function Board({s,g,stale}:any){
 return <div className="board">{s.lines.map((l:Line,i:number)=><section className="card panel" key={i}>
 <h2>{clinics[i]} · Room {rooms[i]}<small className="session-label">{l.session&&!l.session.started?'Consultation not started':'Consultation started'}</small></h2>
 <div className="row"><div><small>{l.halted?'Halted':l.delay?'Break':l.session&&!l.session.started?'Standby':labels[g][0]}</small><strong key={l.list[0]}>{l.delay?l.delay+' min':l.list[0]||(l.session&&!l.session.started?'ABC'[i]+'000':'—')}</strong></div><div><small>Next</small><strong>{l.list[1]||'—'}</strong></div></div>
 <p>{Math.max(0,l.list.length-1)} waiting · {l.halted?'Calls paused':l.session&&!l.session.started?'Awaiting doctor':estimate({...l,list:[...l.list,'new']},'new').wait+' min for a new arrival'}</p>
 <span className={'load '+(l.list.filter(Boolean).length>5?'high':l.list.length>3?'mid':'')}>{!l.list.some(Boolean)?'Empty':l.list.filter(Boolean).length>5?'Busy':l.list.length>3?'Moderate':'Quiet'}</span>
 <button className="soft" disabled={stale||!l.list[0]||l.halted||!!l.delay} onClick={()=>speak(l.list[0].split('').join(' ')+'. '+summary(l,l.list[0],i,g).msg,g,sequence(l,l.list[0],i))}><Volume2/>{g===1?"അറിയിക്കുക":"Announce"}</button></section>)}</div>
}
function Insights({s}:any){
 const vs=s.visits,n=vs.length
 const mean=(fn:any)=>n?Math.round(vs.reduce((t:number,v:any)=>t+fn(v),0)/n*10)/10+' min':'—'
 const total=(key:string)=>s.lines.reduce((n:number,l:any)=>n+l[key],0)
 const scores=Object.values(s.ratings) as number[]
 return <><div className="metrics">{[['Visits completed',n],['Average wait',mean((v:any)=>v.wait)],['Average visit',mean((v:any)=>v.duration)],['Missed / restored',total('skips')+' / '+total('returns')],['Mean absolute error',mean((v:any)=>Math.abs(v.wait-v.predicted))],['Feedback',scores.length?(scores.reduce((a,b)=>a+b)/scores.length).toFixed(1)+' / 5':'—']].map(([label,value],i)=><Card key={i} {...{label,value,i}}/>)}</div>
 <div className="card panel"><h2>Predicted and simulated waits</h2><p>Minutes from issue or demo start to the call, including any delays. Each room advances independently. Time away on the missed list is excluded.</p>
 {n?<table><thead><tr><th>Token</th><th>Predicted</th><th>Waited</th><th>Visit</th></tr></thead><tbody>{vs.slice().reverse().map((v:any)=><tr key={v.id}><td>{v.id}</td><td>{v.predicted}</td><td>{v.wait}</td><td>{v.duration}</td></tr>)}</tbody></table>:<p>Complete a consultation in Staff to see the first result.</p>}</div>
 <div className="card panel"><h2>Current room demand</h2>{s.lines.map((l:Line,i:number)=><div className="bar" key={i}>Room {rooms[i]}<progress max={Math.max(8,...s.lines.map((x:Line)=>x.list.length))} value={l.list.filter(Boolean).length}/>{l.list.filter(Boolean).length} active</div>)}</div></>
}
function App(){
 const [testTime,setTestTime]=useState("08:00")
 const {testing,switchClock,owned,cancelling,queue:s,change,hub,pendingBook,staff,devices,logout,connection,notice,busy,loaded,clearNotice}=useQueue()
 const [booking,B]=useState(0),[code,C]=useState(''),[slider,setSlider]=useState<number|null>(null)
 const hardware=s.mode==='hardware',offline=connection!=='online',locked=hardware||offline||busy
 const [isolated,isolate]=useState(false)
 const stale=offline||hardware&&!['live','handover'].includes(hub.link)
 const [pref,P]=useState(0),[late,L]=useState('')
 const session=s.lines[booking].session
 const closed=session&&(!openForBooking(session.now)||midnight(session.now)!==session.day)
 const today=midnight(session?.now??Date.now())
 const closingTime=clock(today+clinicEnd*minute)
 const hoursMessage=!session?'':session.now<today+bookingOpen*minute?'Online booking opens today at 8:00 AM.':!openForBooking(session.now)?'Online booking is closed for today. It reopens at 8:00 AM IST.':'Waiting for staff to open today’s queue.'
 const bookingPaused=offline||!hub.booking||pendingBook||!!closed
 const bookLabel=['Book token','ടോക്കൺ എടുക്കുക','टोकन बुक करें']
 const bookLine=s.lines[booking]
 const choices=hardware?[]:slots(bookLine,booking)
 const unavailable=!hardware&&(!choices.length||pref>0&&!choices.some(x=>x.at===pref))
 const [resetKey,resetK]=useState(0)
 const [route,V]=useState(initialRoute),[g,G]=useState(()=>{try{return [1,2].find(n=>n===Number(localStorage.getItem("carequeue-lang")))||0}catch{return 0}}),[r,R]=useState(0),[delay,D]=useState(10),[duration,U]=useState(''),[sound,S]=useState(true),[slip,T]=useState(''),[note,N]=useState('')
 const doctor=!!hub.control?.rooms[r],counterActive=!!hub.control?.counter
 const view=staff&&route!==1&&route!==4?1:route
 useEffect(()=>{if(staff&&route!==view){history.replaceState(null,'','#staff');V(1)}},[staff,route,view])
 const [restored,showRestored]=useState(false)
 const wasPaused=useRef(false)
 const paused=offline||!hub.booking
 useEffect(()=>{
  if(connection==='connecting')return
  if(paused){
   wasPaused.current=true
   showRestored(false)
   if(stale)silence()
  }else if(wasPaused.current){
   wasPaused.current=false
   showRestored(true)
   const timer=window.setTimeout(()=>showRestored(false),7000)
   return ()=>window.clearTimeout(timer)
  }
 },[paused,connection,stale])
 const patientNotice=[
  'Online booking is paused. The queue may have changed. Check with the hospital counter.',
  'ഓൺലൈൻ ബുക്കിങ് താൽക്കാലികമായി നിർത്തി. ക്യൂവിൽ മാറ്റമുണ്ടാകാം. കൗണ്ടറിൽ അന്വേഷിക്കുക.',
  'ऑनलाइन बुकिंग रुकी है। कतार में बदलाव हो सकता है। कृपया काउंटर पर पूछें।'
 ][g]
 const pendingNotice=['Waiting for your token. We’ll check again automatically.','ടോക്കൺ സ്ഥിരീകരണത്തിനായി കാത്തിരിക്കുന്നു.','आपके टोकन की पुष्टि का इंतज़ार है।'][g]
 const hubLabel=offline?'Cloud unreachable':hub.link==='offline'?'ESP32 unreachable':hub.link==='waiting'?'Waiting for ESP32':hub.link==='syncing'?'Syncing local queue':hub.handover?'Returning control':'Cloud connected'
 const dialog=useRef<HTMLDialogElement>(null)
 const id=s.sel,room=Math.max(0,where(s,id)),a=s.lines[room],l=s.lines[r],e=estimate(a,id),info=summary(a,id,room,g)
 const ap=a.session,place=ap?.places[id],when=expected(a,id),arrival=when-15*minute
 const canCheck=!!(owned&&place&&!place.arrived&&!hardware&&(a.list.indexOf(id)>=0||a.missed.includes(id)))
 const due=canCheck&&!!ap&&ap.now>=arrival&&ap.now>=place!.eta
 const prompt=useRef<HTMLDivElement>(null)
 const notified=useRef('')
 useEffect(()=>{
  if(!due||view!==0||busy||stale||dialog.current?.open)return
  const event=s.round+id+':'+place?.tries
  if(notified.current===event)return
  notified.current=event
  prompt.current?.scrollIntoView({behavior:'smooth',block:'center'})
  navigator.vibrate?.([140,70,140])
 },[due,view,id,busy,stale,place?.tries,s.version,ap?.now])
 const beforeClinic=!!l.session&&l.session.now<midnight(l.session.now)+clinicStart*minute
 const awaiting=!!l.list[0]&&l.session?.places[l.list[0]]?.arrived===false
 const current=l.list[0],live=!!current&&!l.delay&&!l.halted,m=slider??avg(l)
 const restricted=view===1||view===4
 const previousRound=useRef(s.round)
 useEffect(()=>{
  if(previousRound.current!==s.round){dialog.current?.close();resetK(n=>n+1);sessionStorage.removeItem('cq-last');previousRound.current=s.round}
 },[s.round])
 useEffect(()=>{C('');setSlider(null)},[view,staff,testing])
 useEffect(()=>{if(!staff&&restricted)dialog.current?.close()},[staff,view])
 async function issue(online:boolean){
  const token=await change(online?'book':'issue',online?booking:r,online&&pref?pref:null)
  if(token==='pending')dialog.current?.close();else if(typeof token==='string')show(token)
 }
 const action=(type:string,val?:any)=>change(type,r,val)
 const show=(x:string)=>{isolate(false);if(x==='switch'||x==='recover')clearNotice();if(x==='book'){B(room);P(0);clearNotice()}if(x!=='reset')sessionStorage.removeItem('cq-last');T(x);dialog.current?.showModal()}
 const go=(n:number)=>{clearNotice();location.hash=routes[n];V(n);N('');window.scrollTo(0,0)}
 useEffect(()=>{const h=()=>V(initialRoute());window.addEventListener('hashchange',h);window.speechSynthesis?.getVoices();return()=>window.removeEventListener('hashchange',h)},[])
 useEffect(()=>{silence()},[g,view])
 const prev=useRef(s)
 useEffect(()=>{
 const old=prev.current;prev.current=s
 if(stale||!sound||old.version===s.version||old.round!==s.round)return
 if(view===3&&s.lines.some((line,i)=>line.halted&&!old.lines[i].halted))silence()
 if(view===3||staff&&(view===1||view===4))s.lines.forEach((q,i)=>{if(q.list[0]&&!q.delay&&!q.halted&&(q.call!==old.lines[i].call||q.list[0]!==old.lines[i].list[0]||old.lines[i].delay))speak(q.list[0].split('').join(' ')+'. '+summary(q,q.list[0],i,g).msg,g,sequence(q,q.list[0],i))})
 if(view===0&&id&&id===old.sel&&(e.ahead<=3||e.status==='missed'||e.status==='halted'||old.lines[where(old,id)]?.halted)){
 if(where(old,id)<0)return;const before=estimate(old.lines[where(old,id)],id)
 if(e.status!==before.status||e.ahead!==before.ahead||e.status==='serving'&&a.call!==old.lines[where(old,id)].call){speak(info.voice,g,info.ml);navigator.vibrate?.(180)}
 }
 },[s.version])
 const select=<select aria-label="Tracked token" value={id} onChange={ev=>action('select',ev.target.value)}><option disabled value="">{['Track existing token','ടോക്കൺ പരിശോധിക്കുക','टोकन देखें'][g]}</option>{s.lines.flatMap(all).sort().map(x=><option key={x}>{x}</option>)}</select>
 const alerts=<button className="soft" disabled={stale&&!sound} aria-pressed={sound} onClick={()=>{S(!sound);if(!sound)speak(view===0?info.voice:['Announcements on','അറിയിപ്പുകൾ ഓൺ','घोषणा चालू'][g],g,view===0?info.ml:['enabled']);else silence()}}><Volume2/>{sound?'Sound on':'Sound off'}</button>
 const cancelLabel=['Cancel token','ടോക്കൺ റദ്ദാക്കുക','टोकन रद्द करें'][staff?0:g]
 const cancelButton=(token:string)=><button className="soft" style={{color:'#a52c39'}} disabled={busy||stale||cancelling.includes(token)} onClick={()=>{clearNotice();show('cancel-'+token)}}>{cancelling.includes(token)?'Cancellation pending':cancelLabel}</button>
 const target=slip.slice(7),targetRoom=where(s,target)
 const waiting=e.status==='waiting',missing=e.status==='missed'
 return <>
 <header className="topbar"><div className="wrap header-inner">
 <div className="brand"><img src="/favicon.svg" width="41" alt=""/><span>Care<span>Queue</span></span></div>
 <nav aria-label="Views">{names.map((name,i)=>{if(staff?(i!==1&&i!==4):(i===1||i===4))return null;const Icon=icons[i];return <button key={i} aria-pressed={view===i} onClick={()=>go(i)}><Icon/>{name}</button>})}</nav>
 {staff?<button className="reset" onClick={()=>{logout();go(0)}}><LogOut/>Sign out</button>:<button className="reset" onClick={()=>go(1)}><LockKeyhole/>Staff sign in</button>}</div></header>
 <main className="wrap">
 {testing&&<aside className="notice" role="status"><strong>Test queue · {session?clock(session.now)+' IST':'Connecting…'}</strong> · Separate from the regular queue. {!staff&&<a href="?test=0#patient">Return to real time</a>}</aside>}
 <div className="intro"><h1>{restricted&&!staff?'Staff sign in':['Queue overview','Staff desk','Token kiosk','Waiting room','Queue insights'][view]}</h1>
 <div className="row">
 {loaded&&view===0&&<><button className="primary" disabled={bookingPaused} onClick={()=>show('book')}><Plus/>{bookLabel[g]}</button>{s.lines.some(l=>all(l).length>0)&&select}{id&&<button className="soft" onClick={()=>show(id)}><QrCode/>Token</button>}</>}
 {view===1&&staff&&<><select aria-label="Staff room" value={r} onChange={ev=>{R(+ev.target.value);setSlider(null);U('');N('')}}>{rooms.map((x,i)=><option value={i} key={x}>{clinics[i]} · {x}</option>)}</select><button className="primary" disabled={locked||s.lines.flatMap(all).includes('ABC'[r]+'999')} onClick={()=>issue(false)}><Plus/>Issue token</button><button className="soft" disabled={locked} onClick={()=>show('reset')}><RotateCcw/>Start new day</button></>}
 {[0,2,3].includes(view)&&<select aria-label="Language" value={g} onChange={ev=>{G(+ev.target.value);try{localStorage.setItem("carequeue-lang",ev.target.value)}catch{}}}>{langNames.map((x,i)=><option key={x} value={i}>{x}</option>)}</select>}
 {loaded&&(view===3||staff||view===0&&id)&&alerts}</div></div>
 {restored&&!paused&&!pendingBook&&<aside className="notice restored" role="status">{restricted?'Queue synced. Online booking is open.':['Live updates and online booking are back.','ക്യൂ വിവരങ്ങൾ പുതുക്കി. ഓൺലൈൻ ബുക്കിങ് വീണ്ടും ലഭ്യമാണ്.','लाइव अपडेट और ऑनलाइन बुकिंग फिर से शुरू हो गए हैं।'][g]}</aside>}
 {offline&&<aside className="notice" role="status">{connection==='connecting'?'Connecting to the shared queue…':restricted?'Cloud unreachable. Desk actions are locked. If hardware was active, check the ESP32’s local monitor.':patientNotice}</aside>}
 {!offline&&!restricted&&(!hub.booking&&!closed||pendingBook)&&<aside className="notice" role="status" lang={langs[g]}>{pendingBook?pendingNotice:patientNotice}</aside>}
 {staff&&restricted&&!offline&&hardware&&hub.link!=='live'&&<aside className="notice" role="status">{hub.link==='offline'?'The hospital controller has stopped reporting. It may still be serving patients locally. Check its monitor before taking over.':hub.link==='waiting'?'Waiting for the configured ESP32 to join. You can return to the desk if it is not connected.':hub.handover?'Finishing local updates. Desk controls unlock when the ESP32 confirms it has stopped.':'Receiving saved changes from the ESP32. Online booking will resume after sync.'}</aside>}
 {notice&&<aside className="notice" role="alert">{notice}<button aria-label="Dismiss" onClick={clearNotice}><X/></button></aside>}
 <div className="dashboard">
 {restricted&&!staff&&<form className="panel card signin" onSubmit={async ev=>{ev.preventDefault();if(code.trim()&&await change('login',0,code.trim()))C('')}}>
 <h2><LockKeyhole/> Staff desk &amp; Insights</h2><p>Enter your team’s private code. Sign out before handing over this device.</p>
 <label>Staff code<input autoComplete="current-password" type="password" value={code} required onChange={ev=>C(ev.target.value)} /></label>
 <div className="row"><button className="primary" type="submit" disabled={busy||!code.trim()}>Sign in</button><button className="soft" type="button" onClick={()=>go(0)}>Back to patient</button></div></form>}
 {loaded&&view===0&&<>
 <section className="card panel hours"><div><Clock3/><b>Online booking</b> 8:00 AM – {closingTime} IST</div><div><Stethoscope/><b>Consultations</b> 9:00 AM – {closingTime} IST</div>
 {closed&&<p role="status">{hoursMessage}</p>}</section>
 <section className="hero" aria-live="polite" lang={langs[g]}><img src="/waiting-room.svg" alt="" className="scene"/><div className="hero-copy">
 {!id?<><div className="hero-label"><Ticket/>CareQueue</div>
 <div className="callout">{['No token yet','ടോക്കൺ എടുത്തിട്ടില്ല','अभी कोई टोकन नहीं'][g]}</div>
 <p>{['Book a token to see your waiting time. If you already have one, use the kiosk to check it.','കാത്തിരിപ്പ് സമയം അറിയാൻ ടോക്കൺ എടുക്കുക അല്ലെങ്കിൽ നിലവിലുള്ളത് തിരഞ്ഞെടുക്കുക.','प्रतीक्षा समय देखने के लिए टोकन बुक करें या अपना टोकन चुनें।'][g]}</p></>:<>
 <div className="hero-label"><Clock3/>{waiting?info.title:missing||a.halted?id:e.wait+' '+unit[g]}</div>
 {waiting?<div className="big-time">{e.wait}<span>{unit[g]}</span></div>:<div className="callout">{info.title}</div>}
 <p>{waiting&&ap&&!ap.started?'Consultation not started. Times are estimates until the doctor starts the session.':info.msg}</p></>}</div></section>
 {id&&ap&&place&&(waiting||missing||a.halted||canCheck)&&<section className="card panel arrival">
 <div className="spread"><h2>{ap.started?'Consultation started · '+clock(ap.started):'Consultation not started'}</h2><strong>{place.arrived?'Checked in':missing?'Missed turn':place.eta>ap.now?'On the way':'Awaiting check-in'}</strong></div>
 {waiting&&!a.halted&&<div className="times"><div>Expected consultation · IST<b>{clock(when)}</b></div><div>Recommended arrival<b>{arrival<=ap.now?'Now':clock(arrival)}</b></div></div>}
 {place.fixed&&!missing&&<p>Preferred time · {clock(place.at)} IST</p>}
 {canCheck&&<div ref={prompt} className={due?'prompt':''} role="status"><h3>{missing?'Arrived? Rejoin with your original token': ['Have you arrived at the hospital?','ആശുപത്രിയിൽ എത്തിയോ?','क्या आप अस्पताल पहुँच गए हैं?'][g]}</h3>
 {place.eta>ap.now&&<p>Expected arrival · {clock(place.eta)}. Confirm when you arrive.</p>}
 <div className="row"><button className="primary" disabled={busy||stale} onClick={async()=>{if(await change('arrive',room,{token:id}))L('')}}><Check/>{['Yes, I’ve arrived','എത്തി','हाँ, पहुँच गया'][g]}</button>
 {waiting&&place.tries<2&&<button className="soft" onClick={()=>L(late===id?'':id)}>{['No, I’m on my way','വഴിയിലാണ്','रास्ते में हूँ'][g]}</button>}
 {(waiting||missing)&&cancelButton(id)}</div>
 {late===id&&waiting&&place.tries<2&&<><p>How much longer will you take to arrive?</p><div className="row">{[5,10,15,30].map(minutes=><button className="soft" key={minutes} disabled={busy||stale} onClick={async()=>{if(await change('late',room,{token:id,minutes}))L('')}}>{minutes} {unit[g]}</button>)}</div></>}
 <p>{due?'Please confirm now. ':''}If you miss your call, check in here to rejoin. Keep this page open for reminders.</p></div>}
 </section>}
 {id&&<><div className="metrics">{[a.halted?'Halted':a.delay?'Break':a.list[0]||'—',id,missing?'—':e.ahead].map((value,i)=><Card key={i} label={labels[g][i]} value={value} i={i}/>)}</div>
 <div className="row place"><Hospital/>{clinics[room]} · Room {rooms[room]}<button className="soft" disabled={stale} onClick={()=>speak(info.voice,g,info.ml)}><Volume2/>{['Read aloud','കേൾക്കുക','सुनें'][g]}</button>
 {owned&&!canCheck&&(a.list.indexOf(id)>0||missing)&&cancelButton(id)}</div>
 {e.status==='done'&&<section className="card panel"><h2>How was your visit?</h2><div className="row">{[1,2,3,4,5].map(n=><button className="soft" key={n} aria-pressed={s.ratings[id]===n} onClick={()=>change('rate',room,n)}>{n} ★</button>)}</div>{s.ratings[id]&&<p>Thank you. Your rating is included in Insights.</p>}</section>}
 <Progress l={a} id={id}/></>}</>}
 {view===1&&staff&&<>
 <section className="card panel">
 <div className="spread"><h2>Test clock</h2><strong>{testing?'Test time':'Real time'} · {session?clock(session.now)+' IST':'…'}</strong></div>
 <p>{testing?'All test rooms share this running clock. Changing time keeps bookings and completed calls.':'Try bookings after hours in a separate queue. Starting a test clears previous test tokens only.'}</p>
 <form className="row" onSubmit={ev=>{ev.preventDefault();const [h,m]=testTime.split(':').map(Number);switchClock(h*60+m,!testing)}}>
 <label>Time (IST) <input type="time" required value={testTime} onChange={ev=>setTestTime(ev.target.value)}/></label>
 <button className="primary" disabled={offline||busy||!testTime}>{testing?'Set time':'Start new test'}</button>
 {testing&&<button type="button" className="soft" disabled={offline||busy} onClick={()=>switchClock(null)}>Return to real time</button>}
 </form>
 {testing&&<><p>Open this link on a phone or in another tab to book a test token. Regular patient links keep real time.</p>
 <div className="row"><a href="?test=1#patient" target="_blank" rel="noopener">Open test patient view ↗</a>
 <button className="soft" disabled={offline||busy} onClick={()=>switchClock(540)}>Jump to 9 AM</button></div></>}
 </section>
 {!testing&&<section className="card panel control-switch"><div className="spread"><h2>{hardware?'Offline protection':offline?'Controls unavailable':doctor?'Doctor board priority':'Staff desk in control'}</h2>
 <button className="soft" disabled={busy||offline||hub.handover} onClick={()=>show('switch')}>{hub.handover?'Takeover requested':hardware?'Resume automatic control':'Prepare for offline use'}</button></div>
 <p>{hardware?'The ESP32 controls all rooms, even without internet. Automatic fallback is paused.':offline?'Waiting for the service.':(doctor?'Desk calls wait 1 second for the doctor board. Emergency halt works immediately from either side.':'Use the desk for calls and emergency halt.')+' '+(counterActive?'The counter button has priority. Both bookings keep their place.':'Issue walk-ins here.')+' After 12 seconds without a signal, the desk skips the delay.'} {offline||!hub.booking?'Online booking paused.':'Online booking open.'}</p>
 <div className="device-status" role="status"><span className={!stale?'on':'warn'}>{hubLabel}</span>
 {hardware&&hub.link==='offline'&&<span className="warn">Local operation unconfirmed</span>}</div>
 {hardware&&!offline&&hub.link==='offline'&&<details className="recovery"><summary>ESP32 has failed?</summary><p>If only the internet failed, leave hardware running and wait for the connection to return. For a failed controller, disconnect its main and backup power first.</p><button className="soft emergency" onClick={()=>show('recover')}>Recover at desk</button></details>}
 <div className="device-status">
 {['doctor','counter'].map((name,i)=>{const d=offline||hub.link==='offline'?null:devices[name+r];return <span key={i} className={d?.online?'on':''}>{i?'ESP32 hub':'Doctor'} · {d?.online?(i&&d.backup?'Backup power · print off':'Connected'):'No signal'}</span>})}
 <span>Room {rooms[r]}</span></div></section>}
 {busy&&!offline&&!hardware&&!l.halted&&<button className="soft emergency" onClick={()=>action('halt')}>Emergency halt · Room {rooms[r]}</button>}
 <fieldset disabled={locked} className="desk">
  {l.session&&<section className="card panel reservation"><div className="spread"><h2>{l.session.started?'Consultation started · '+clock(l.session.started):'Consultation not started'}</h2>
 <label>Walk-in share <select value={l.session.share} onChange={ev=>action('share',Number(ev.target.value))}>{[10,20,30,40,50,60,70,80,90].map(x=><option key={x} value={x}>{x}% walk-in · {100-x}% online</option>)}</select></label></div>
 <p>Room {rooms[r]} · The first time slot is reserved for walk-ins. Token numbers follow booking order. Changes affect only unbooked slots. Next calls the first eligible patient. Empty slots are skipped.</p></section>}
 <div className="staff-controls"><section className="call-panel">
 <div className="current-row"><div><div className="hero-label"><Radio/>{l.halted?'Emergency halt':l.delay?'On break':l.session&&!l.session.started?'Awaiting doctor':'Now serving'}</div><strong>{l.delay?l.delay+' min':current||(l.session&&!l.session.started?'ABC'[r]+'000':'Idle')}</strong></div><div className="up-next">Next up<b>{l.list[1]||'—'}</b></div></div>
 <button className="call-button" disabled={l.halted||beforeClinic||!current&&!l.session} onClick={()=>{if(l.delay)action('resume');else{action('next',Number(duration));U('')}}}><BellRing/>{l.halted?'Calls halted':beforeClinic?'Starts at 9:00 AM':l.delay?'Resume queue':!current?l.session&&!l.session.started?'Start consultation':'Call next token':l.list.length===1?awaiting?'End unanswered call':'Finish queue':'Call next token'}</button>
 {awaiting&&<div className="row"><button className="soft" onClick={()=>action('arrive',{token:current})}>Check in {current}</button><span>Calling next before check-in marks this token missed.</span></div>}
 <div className="row sub"><button disabled={!live} onClick={()=>{action('miss');U('')}}>Mark absent</button><button disabled={!live} onClick={async()=>{if(await action('repeat'))N('Repeat sent for '+current)}}>Repeat</button><button disabled={!current||l.halted||awaiting} onClick={()=>action('tick')}>+1 min</button></div></section>
 <section className="card duration"><h2><Timer/>Average consultation</h2>
 <div className="stepper"><button aria-label="Decrease average" disabled={l.halted||m<=1} onClick={()=>action('duration',m-1)}><Minus/></button><output>{m} <span>min</span></output><button disabled={l.halted||m>=30} aria-label="Increase average" onClick={()=>action('duration',m+1)}><Plus/></button></div>
 <input type="range" disabled={l.halted} min="1" max="30" aria-label="Average minutes" value={m} onChange={ev=>setSlider(+ev.target.value)} onPointerUp={ev=>{action('duration',+ev.currentTarget.value);setSlider(null)}} onKeyUp={ev=>{if(slider!==null){action('duration',slider);setSlider(null)}}} onBlur={()=>setSlider(null)} style={{backgroundSize:(m-1)*100/29+'% 5px,100% 5px'}}/>
 <label className="auto"><input type="checkbox" disabled={l.halted} checked={l.automatic} onChange={()=>action('auto')}/>Auto average · last 5 visits</label><p>{l.history.length?l.history.join(' + ')+' min':'No completed visits yet'} · {l.automatic?'Automatic':'Manual'}</p></section></div>
 <section className="card panel"><div className="spread"><h2>{l.halted?'Calls stopped':'Room controls'}</h2>
 <div className="row"><button className="soft" disabled={!l.missed.length||l.halted} onClick={()=>action('recall',l.missed[0])}>Recall {l.missed[0]||'missed'}</button>
 <button className={l.halted?'primary':'soft emergency'} onClick={()=>action(l.halted?'unhalt':'halt')}>{l.halted?'Resume calls':'Emergency halt'}</button></div></div>
 <p>Repeat announces the current token again. Recall puts the oldest missed token next, or calls it immediately if the room is idle.</p>
 {note&&<p role="status">{note}</p>}</section>
 <section className="card panel"><div className="spread"><h2>Visit timer</h2><span>{l.elapsed} min elapsed</span></div>
 <div className="row"><label>Visit length <input aria-label="Visit minutes" type="number" min={Math.max(1,l.elapsed)} max={30} placeholder={String(l.elapsed||m)} value={duration} onChange={ev=>U(ev.target.value)} onBlur={()=>duration&&U(String(Math.max(limit(+duration),l.elapsed)))}/> min</label>
 <label>Break <input aria-label="Break minutes" type="number" value={delay||''} min="1" max="30" onChange={ev=>D(+ev.target.value)} onBlur={()=>D(limit(delay))}/> min</label>
 <button className="soft" disabled={!live} onClick={()=>action('pause',delay)}><Pause/>Start break</button></div>
 <p>The visit timer counts whole minutes after the patient is called and checked in, up to 30 minutes. Use +1 min or enter a visit length to simulate a longer visit. Missed calls do not affect the average.</p></section>
 <section className="card panel"><div className="spread"><h2>Patient preview</h2>{select}</div><p role="status">{!id?'No tokens issued yet.':<>{id} · Room {rooms[room]} · {missing?'Missed':e.status==='halted'?'Calls halted':e.status==='done'?'Visit complete':e.status==='serving'?'Your turn':e.ahead+' ahead · '+e.wait+' min wait'}</>}</p></section>
 <section className="card panel"><h2>Missed tokens ({l.missed.length})</h2><p>Returning patients rejoin behind up to two active patients, including the person being seen.</p>
 {l.missed.map(x=><div className="spread line" key={x}><b>{x}</b><div className="row"><button className="soft" disabled={l.halted} onClick={()=>action('recall',x)}>Recall next</button><button className="soft" disabled={l.halted} onClick={()=>action('return',x)}>Rejoin queue</button>{cancelButton(x)}</div></div>)}</section>
 <section className="card panel"><h2>Service order · Room {rooms[r]}</h2><p>Priority moves a token to the next position. Transfers between General Medicine rooms keep the same number. Confirm the patient’s choice first.</p>
 {l.list.map((x,i)=>x&&<div className="spread line" key={x}><button onClick={()=>show(x)}><Ticket/>{x}{s.source[x]&&<small className="source">{s.source[x]}</small>}</button><span>{l.halted?'Halted':!i&&!l.delay?'Serving':estimate(l,x).wait+' min'}</span>
 {i>0&&<div className="row">{l.session?.places[x]&&!l.session.places[x].arrived?<button className="soft" onClick={()=>action('arrive',{token:x})}>Check in</button>:<small>Present</small>}{cancelButton(x)}<button className="soft" disabled={l.halted||i===1} onClick={()=>action('priority',x)}>Priority</button>{r<2&&<button className="soft" disabled={l.halted||s.lines[1-r].halted} onClick={async()=>{if(await action('move',x))N(x+' transferred to Room '+rooms[1-r])}}>Move to {rooms[1-r]} · {estimate({...s.lines[1-r],list:[...s.lines[1-r].list,x]},x).wait} min</button>}</div>}</div>)}</section></fieldset></>}
 {loaded&&view===2&&<Kiosk key={resetKey} s={s} g={g} stale={stale}/>}
 {loaded&&view===3&&<><div className="spread sound-guide"><span>New calls play automatically when sound is on. Tap Test sound once if your browser blocks audio.</span><button className="soft" onClick={()=>{S(true);speak(['Announcements on','അറിയിപ്പുകൾ ഓൺ','घोषणा चालू'][g],g,['enabled'])}}><Volume2/>Test sound</button></div><Board s={s} g={g} stale={stale}/></>}
 {view===4&&staff&&<><Insights s={s}/><Board s={s} g={g} stale={stale}/></>}
 </div></main>
 <button id="playing-ml" hidden onClick={silence}><Volume2/> മലയാളം · Stop ⏹</button><footer className="wrap"><span><FlaskConical/>Simulated patients · {stale?'Last known queue':'Live queue'}</span><i/>Smart Hospital Queue Management System</footer>
 <dialog ref={dialog} onCancel={ev=>{if(busy)ev.preventDefault()}} onClick={ev=>{if(!busy&&ev.target===dialog.current)dialog.current.close()}}><section className="dialog-content">
 {slip.startsWith('cancel-')?<><h2>{cancelLabel} · {target}?</h2>
 <p>{['You will lose your place in the queue. A new booking goes to the back.','ക്യൂവിലെ സ്ഥാനം നഷ്ടപ്പെടും. വീണ്ടും ബുക്ക് ചെയ്താൽ ഏറ്റവും പിന്നിലാകും.','आपकी बारी हट जाएगी। दोबारा बुक करने पर आप कतार के अंत में होंगे।'][staff?0:g]}</p>
 {notice&&<p role="alert">{notice}</p>}
 <div className="dialog-actions"><button className="cancel" disabled={busy} onClick={()=>dialog.current?.close()}>{['Keep token','വേണ്ട','टोकन रखें'][staff?0:g]}</button>
 <button className="confirm" disabled={busy||stale||targetRoom<0} onClick={async()=>{if(await change('cancel',targetRoom,target))dialog.current?.close()}}>{cancelLabel}</button></div></>:slip==='book'?<><h2>{['Book a token online','ഓൺലൈൻ ടോക്കൺ','ऑनलाइन टोकन'][g]}</h2>
 <p>{['Choose a room for today.','ക്യൂവിൽ ചേരാൻ മുറി തിരഞ്ഞെടുക്കുക.','कतार में शामिल होने के लिए कमरा चुनें।'][g]}</p>
 <select aria-label="Booking room" className="booking-room" value={booking} disabled={busy} onChange={ev=>{B(+ev.target.value);P(0)}}>{rooms.map((x,i)=><option key={x} value={i}>{clinics[i]} · {x}</option>)}</select>
 {!hardware&&<label className="time-select">Preferred consultation time · IST
 <select aria-label="Preferred consultation time" className="booking-room" value={pref} disabled={busy} onChange={ev=>P(+ev.target.value)}><option value={0}>No preference · earliest available</option>
 {unavailable&&pref>0&&<option disabled value={pref}>Time taken · choose again</option>}
 {choices.map(x=><option value={x.at} key={x.at}>{clock(x.at)}</option>)}</select></label>}
 {!hardware&&!closed&&<p role="status">{choices.length?'9:00 AM start · '+avg(bookLine)+' min per token. '+(!pref?'Your token number is assigned when booking is confirmed.':'Your preferred time determines when you can be called.'):'No online slots left today in this room. Try another room.'}</p>}
 <p>{bookLine.session?.started?'Consultation started':'Consultation not started · scheduled for 9:00 AM'}. {session?.share}% of slots are reserved for walk-ins. Times may change if the doctor starts late.</p>
 <p>{['Please arrive 15 minutes early and check in on this page.','15 മിനിറ്റ് നേരത്തെ എത്തി ഈ പേജിൽ അറിയിക്കുക.','कृपया 15 मिनट पहले आकर इस पेज पर पुष्टि करें।'][g]}</p>
 {bookingPaused&&<p role="status">{pendingBook?pendingNotice:closed?hoursMessage:patientNotice}</p>}
 {notice&&<p role="alert">{notice}</p>}<div className="dialog-actions"><button className="cancel" disabled={busy} onClick={()=>dialog.current?.close()}>Cancel</button>
 <button className="primary" disabled={busy||bookingPaused||unavailable} onClick={()=>issue(true)}>{busy?'Booking…':bookLabel[g]}</button></div></>:slip==='recover'&&staff?<><h2>Recover without syncing?</h2>
 <p>Use only after the ESP32 has been physically disconnected. Unsynced changes will be lost. Check printed slips manually. The next 128 numbers per room will be skipped to avoid duplicates.</p>
 <label className="auto"><input type="checkbox" checked={isolated} onChange={ev=>isolate(ev.target.checked)}/> I disconnected main and backup power to the ESP32.</label>
 {notice&&<p role="alert">{notice}</p>}
 <div className="dialog-actions"><button className="cancel" onClick={()=>dialog.current?.close()}>Cancel</button><button className="confirm" disabled={!isolated||busy||offline||hub.link!=='offline'} onClick={async()=>{if(await action('mode','recover'))dialog.current?.close()}}>Recover</button></div></>:slip==='switch'&&staff?<><h2>{hardware?'Resume automatic control?':'Prepare for an internet outage?'}</h2>
 <p>{hardware?'If a hub has taken control, the desk waits for it to sync and lock. If the hub is offline, this request waits for reconnection.':'Use this only before a planned outage. Wait for the ESP32 to sync before disconnecting. Local controls will continue without internet. Automatic desk fallback will be suspended to prevent conflicting queues.'}</p>
 {notice&&<p role="alert">{notice}</p>}<div className="dialog-actions"><button className="cancel" onClick={()=>dialog.current?.close()}>Cancel</button><button className="primary" disabled={busy||offline} onClick={async()=>{if(await action('mode',hardware?'desk':'hardware')){U('');N('');dialog.current?.close()}}}>{hardware?'Resume automatic control':'Enable offline protection'}</button></div></>:slip==='reset'&&staff?<><h2>Start a new day?</h2><p>Clear all tokens, bookings, visits and feedback in every room. Numbering will restart at 001. This cannot be undone.</p>{notice&&<p role="alert">{notice}</p>}<div className="dialog-actions"><button className="cancel" onClick={()=>dialog.current?.close()}>Cancel</button><button className="confirm" disabled={busy||locked} onClick={async()=>{if(!await action('reset'))return;sessionStorage.removeItem('cq-last');R(0);U('');D(10);N('');dialog.current?.close()}}>Start new day</button></div></>:<><div className="slip"><h3>CareQueue · Demo token</h3><strong>{slip}</strong><p>{clinics[where(s,slip)]} · Room {rooms[where(s,slip)]}</p>{where(s,slip)>=0&&<Code id={slip}/>}{where(s,slip)>=0&&s.lines[where(s,slip)].list.indexOf(slip)>0&&s.lines[where(s,slip)].session&&<p>Expected consultation · {clock(expected(s.lines[where(s,slip)],slip))} IST</p>}<p>Type this number at the kiosk or scan the code.</p></div>
 <div className="row"><button className="soft" onClick={()=>window.print()}><Printer/>Print</button><button className="primary" onClick={()=>{dialog.current?.close();}}>{staff?'Done':'Track token'}</button><button onClick={()=>dialog.current?.close()} aria-label="Close"><X/></button></div></>}
 </section></dialog></>
}
createRoot(document.getElementById('app')!).render(<App/>)
