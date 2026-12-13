import {playML,sequence,silence} from './audio'
import {SerialPanel,oledLines} from './serial'
import React,{useState,useRef,useEffect} from 'react'
import {createRoot} from 'react-dom/client'
import {UserRound,Stethoscope,RotateCcw,MapPin,Clock3,Radio,Ticket,UsersRound,Calculator,Minus,Plus,Check,X,BellRing,FlaskConical,Hospital,Timer,Grid3x3,Monitor,ChartColumn,Volume2,QrCode,Delete,Printer,Pause,Play,Languages,ChevronDown} from 'lucide-react'
import {useQueue} from './local'
import {rooms,clinics,all,avg,estimate,where,limit, type State,type Line} from './queue'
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
 const title=status==='missed'?['Token missed','ടോക്കൺ വിട്ടുപോയി','टोकन छूट गया']:status==='done'?['Visit complete','പരിശോധന കഴിഞ്ഞു','जाँच पूरी हुई']:status==='serving'?['It’s your turn!','നിങ്ങളുടെ ഊഴം!','आपकी बारी है!']:status==='paused'?['On break','ഇടവേള','विराम']:waitLabels
 const msg=status==='missed'?['Ask staff to rejoin the queue.','വീണ്ടും ചേരാൻ കൗണ്ടറിൽ അറിയിക്കുക.','दोबारा जुड़ने के लिए काउंटर पर जाएँ।']:status==='done'?['Thank you for visiting.','നന്ദി.','धन्यवाद।']:status==='serving'?['Please proceed to Room '+rooms[r]+'.','റൂം '+rooms[r]+' ലേക്ക് വരൂ.','कमरा '+rooms[r]+' में जाएँ।']:l.delay?['Includes a '+l.delay+' min break.','ഇടവേള ഉൾപ്പെടെ '+wait+' മിനിറ്റ്.','विराम सहित '+wait+' मिनट।']:ahead<=3?[ahead===1?'You’re next. Stay nearby.':'Please return to the waiting area.','കാത്തിരിപ്പ് സ്ഥലത്ത് എത്തുക.','प्रतीक्षा कक्ष में आएँ।']:['Average consultation · '+avg(l)+' min','ശരാശരി '+avg(l)+' മിനിറ്റ്','औसत '+avg(l)+' मिनट']
 return {ml:sequence(l,t,r),title:title[g],msg:msg[g],voice:labels[g][1]+' '+t.split('').join(' ')+'. '+title[g]+'. '+(['waiting','paused'].includes(status)?labels[g][2]+' '+ahead+'. '+wait+' '+unit[g]+'. ':'')+msg[g]}
}
function speak(text:string,g:number,ml:string[]=['enabled']){
 silence()
 if(g===1){void playML(ml);return}
 if(!window.speechSynthesis){alert('Read aloud is unavailable in this browser.');return}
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
function Kiosk({s,g}:any){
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
 const lines=result?oledLines(s,result):['ENTER TOKEN',prefix+digits.padEnd(3,'_'),'','Press OK to check']
 return <div className="kiosk-grid">
 <section className="device">
 <div className="device-head"><span>CareQueue</span><small>128 × 64 OLED</small></div>
 <div className="screen" role="status" aria-label={lines.join(' ')}>
 <svg viewBox="0 0 128 64" width="128" height="64" aria-hidden="true">{lines.map((line,i)=><text x="64" y={13+15*i} textAnchor="middle" fontSize={i===1&&!result?14:11} key={i}>{line}</text>)}</svg></div>
 <div className="letters">{['A','B','C'].map(a=><button key={a} aria-pressed={prefix===a} onClick={()=>{setPrefix(a);setResult('');setDigits('')}}>{a}</button>)}</div>
 <div className="pad">{['1','2','3','4','5','6','7','8','9','del','0','OK'].map(k=><button key={k} aria-label={k==='del'?'Backspace':k} onClick={()=>press(k)}>{k==='del'?<Delete/>:k}</button>)}</div>
 </section>
 <section className="card panel guide"><h2>{l?result+' · Room '+rooms[r]:['Check a token','ടോക്കൺ പരിശോധിക്കുക','टोकन जाँचें'][g]}</h2>
 {l?<><h3 className="result">{info.title} {['waiting','paused'].includes(e.status)&&e.wait+' '+unit[g]}</h3><p>{info.msg}</p><button className="primary" onClick={()=>speak(info.voice,g,info.ml)}><Volume2/> {['Read aloud','കേൾക്കുക','सुनें'][g]}</button></>:<p>{['Choose a letter, enter the number and press OK. Try','അക്ഷരവും നമ്പറും നൽകി OK അമർത്തുക. ഉദാഹരണം','अक्षर चुनें, संख्या डालें और OK दबाएँ। उदाहरण'][g]} <b>{s.sel}</b>.</p>}
 <div className="row"><button className="soft" onClick={()=>{setResult('');setDigits('');setScan(false)}}>Clear</button><button className="soft" onClick={()=>setScan(!scan)}><QrCode/>Scan QR</button></div>
 {scan&&<Reader receive={lookup} cancel={()=>setScan(false)}/>}
 <hr/><h3>Printer-free prototype</h3><p>Staff can say the number aloud or show it on a phone. A patient can enter it here without a phone or paper slip.</p>
 <p>This keypad and OLED are simulated. For a physical prototype, a keypad and a small OLED could connect to an ESP32 linked to this browser.</p><SerialPanel s={s}/></section></div>
}
function Progress({l,id}:any){
 const e=estimate(l,id),m=avg(l)
 const order=[...l.done.slice(-Math.max(0,7-l.list.length)),...l.list].slice(-999)
 const items=l.list.length>=7?l.list:order
 return <section className="card timeline"><div className="timeline-heading"><h2>Queue progress</h2></div>
 <div className="track">{items.map((x:string,i:number)=><div className={x===l.list[0]?'now':x===id?'you':''} key={x}><b>{x}</b><small>{l.done.includes(x)?'Done':x===l.list[0]?l.delay?'Paused':'Serving':x===id?'Tracked':'Waiting'}</small></div>)}</div>
 {l.missed.includes(id)&&<p className="tracking">{id} is on the missed list. Staff can restore it.</p>}
 <details><summary><Calculator/> How it’s calculated <ChevronDown/></summary>
 {e.status==='missed'?<p>There is no estimate until the token rejoins.</p>:e.status==='done'?<p>Completed consultations have no waiting time.</p>:<><p>Count everyone ahead in service order, including the current patient. Subtract time already spent on the current visit, then add the remaining break.</p>
 <h3>{e.ahead} × {m} min − {e.ahead?Math.min(l.elapsed,m):0} min + {l.delay} min = {e.wait} min</h3>
 <p>{l.automatic?'The mean of the last five consultation lengths is rounded to the nearest minute.':'Staff set the average consultation time.'} The simulation clock advances with staff actions. Actual visits can take longer.</p></>}
 </details></section>
}
function Board({s,g}:any){
 return <div className="board">{s.lines.map((l:Line,i:number)=><section className="card panel" key={i}>
 <h2>{clinics[i]} · Room {rooms[i]}</h2>
 <div className="row"><div><small>{l.delay?'Break':labels[g][0]}</small><strong key={l.list[0]}>{l.delay?l.delay+' min':l.list[0]||'—'}</strong></div><div><small>Next</small><strong>{l.list[1]||'—'}</strong></div></div>
 <p>{Math.max(0,l.list.length-1)} waiting · {estimate({...l,list:[...l.list,'new']},'new').wait} min for a new arrival</p>
 <span className={'load '+(l.list.length>5?'high':l.list.length>3?'mid':'')}>{l.list.length>5?'Busy':l.list.length>3?'Moderate':'Quiet'}</span>
 <button className="soft" disabled={!l.list.length} onClick={()=>speak(l.list[0].split('').join(' ')+'. '+summary(l,l.list[0],i,g).msg,g,sequence(l,l.list[0],i))}><Volume2/>{g===1?"അറിയിക്കുക":"Announce"}</button></section>)}</div>
}
function Insights({s}:any){
 const vs=s.visits,n=vs.length
 const mean=(fn:any)=>n?Math.round(vs.reduce((t:number,v:any)=>t+fn(v),0)/n*10)/10+' min':'—'
 const total=(key:string)=>s.lines.reduce((n:number,l:any)=>n+l[key],0)
 const scores=Object.values(s.ratings) as number[]
 return <><div className="metrics">{[['Visits completed',n],['Average wait',mean((v:any)=>v.wait)],['Average visit',mean((v:any)=>v.duration)],['Missed / restored',total('skips')+' / '+total('returns')],['Mean absolute error',mean((v:any)=>Math.abs(v.wait-v.predicted))],['Feedback',scores.length?(scores.reduce((a,b)=>a+b)/scores.length).toFixed(1)+' / 5':'—']].map(([label,value],i)=><Card key={i} {...{label,value,i}}/>)}</div>
 <div className="card panel"><h2>Predicted and simulated waits</h2><p>Minutes from issue or demo start to the call, including any delays. Each room advances independently. Recalled patients include the missed period.</p>
 {n?<table><thead><tr><th>Token</th><th>Predicted</th><th>Waited</th><th>Visit</th></tr></thead><tbody>{vs.slice().reverse().map((v:any)=><tr key={v.id}><td>{v.id}</td><td>{v.predicted}</td><td>{v.wait}</td><td>{v.duration}</td></tr>)}</tbody></table>:<p>Complete a consultation in Staff to see the first result.</p>}</div>
 <div className="card panel"><h2>Current room demand</h2>{s.lines.map((l:Line,i:number)=><div className="bar" key={i}>Room {rooms[i]}<progress max={Math.max(8,...s.lines.map((x:Line)=>x.list.length))} value={l.list.length}/>{l.list.length} active</div>)}</div></>
}
function App(){
 const {queue:s,change}=useQueue()
 const [resetKey,resetK]=useState(0)
 const [view,V]=useState(initialRoute),[g,G]=useState(()=>{try{return [1,2].find(n=>n===Number(localStorage.getItem("carequeue-lang")))||0}catch{return 0}}),[r,R]=useState(0),[delay,D]=useState(10),[duration,U]=useState(''),[sound,S]=useState(false),[slip,T]=useState(''),[note,N]=useState('')
 const dialog=useRef<HTMLDialogElement>(null)
 const id=s.sel,room=where(s,id),a=s.lines[room],l=s.lines[r],e=estimate(a,id),info=summary(a,id,room,g)
 const current=l.list[0],live=!!current&&!l.delay,m=avg(l)
 const action=(type:string,val?:any)=>change(type,r,val)
 const show=(x:string)=>{if(x!=='reset')sessionStorage.removeItem('cq-last');T(x);dialog.current?.showModal()}
 const go=(n:number)=>{location.hash=routes[n];V(n);N('');window.scrollTo(0,0)}
 useEffect(()=>{const h=()=>V(initialRoute());window.addEventListener('hashchange',h);window.speechSynthesis?.getVoices();return()=>window.removeEventListener('hashchange',h)},[])
 useEffect(()=>{silence()},[g,view])
 const prev=useRef(s)
 useEffect(()=>{
 const old=prev.current;prev.current=s
 if(!sound||old.version===s.version)return
 if(view===3)s.lines.forEach((q,i)=>{if(q.list[0]&&!q.delay&&(q.list[0]!==old.lines[i].list[0]||old.lines[i].delay))speak(q.list[0].split('').join(' ')+'. '+summary(q,q.list[0],i,g).msg,g,sequence(q,q.list[0],i))})
 if(view===0&&id===old.sel&&(e.ahead<=3||e.status==='missed')){
 const before=estimate(old.lines[where(old,id)],id)
 if(e.status!==before.status||e.ahead!==before.ahead){speak(info.voice,g,info.ml);navigator.vibrate?.(180)}
 }
 },[s.version])
 const select=<select aria-label="Tracked token" value={id} onChange={ev=>action('select',ev.target.value)}>{s.lines.flatMap(all).sort().map(x=><option key={x}>{x}</option>)}</select>
 const alerts=<button className="soft" aria-pressed={sound} onClick={()=>{S(!sound);if(!sound)speak(view===0?info.voice:['Announcements on','അറിയിപ്പുകൾ ഓൺ','घोषणा चालू'][g],g,view===0?info.ml:['enabled']);else silence()}}><Volume2/>{sound?'Sound on':'Sound off'}</button>
 const waiting=e.status==='waiting',missing=e.status==='missed'
 return <>
 <header className="topbar"><div className="wrap header-inner">
 <div className="brand"><img src="/favicon.svg" width="41" alt=""/><span>Care<span>Queue</span></span></div>
 <nav aria-label="Views">{names.map((name,i)=>{const Icon=icons[i];return <button key={i} aria-pressed={view===i} onClick={()=>go(i)}><Icon/>{name}</button>})}</nav>
 <button className="reset" onClick={()=>show('reset')}><RotateCcw/>Reset demo</button></div></header>
 <main className="wrap"><div className="intro"><h1>{['Queue overview','Staff desk','Token kiosk','Waiting room','Queue insights'][view]}</h1>
 <div className="row">
 {view===0&&<>{select}<button className="soft" onClick={()=>show(id)}><QrCode/>Token</button></>}
 {view===1&&<><select aria-label="Staff room" value={r} onChange={ev=>{R(+ev.target.value);U('');N('')}}>{rooms.map((x,i)=><option value={i} key={x}>{clinics[i]} · {x}</option>)}</select><button className="primary" disabled={s.lines.flatMap(all).includes('ABC'[r]+'999')} onClick={()=>show(action('issue').sel)}><Plus/>Issue token</button></>}
 {[0,2,3].includes(view)&&<select aria-label="Language" value={g} onChange={ev=>{G(+ev.target.value);try{localStorage.setItem("carequeue-lang",ev.target.value)}catch{}}}>{langNames.map((x,i)=><option key={x} value={i}>{x}</option>)}</select>}
 {[0,3].includes(view)&&alerts}</div></div>
 <div className="dashboard">
 {view===0&&<>
 <section className="hero" aria-live="polite" lang={langs[g]}><img src="/waiting-room.svg" alt="" className="scene"/><div className="hero-copy">
 <div className="hero-label"><Clock3/>{waiting?info.title:missing?id:e.wait+' '+unit[g]}</div>
 {waiting?<div className="big-time">{e.wait}<span>{unit[g]}</span></div>:<div className="callout">{info.title}</div>}
 <p>{info.msg}</p></div></section>
 <div className="metrics">{[a.delay?'Break':a.list[0]||'—',id,missing?'—':e.ahead].map((value,i)=><Card key={i} label={labels[g][i]} value={value} i={i}/>)}</div>
 <div className="row place"><Hospital/>{clinics[room]} · Room {rooms[room]}<button className="soft" onClick={()=>speak(info.voice,g,info.ml)}><Volume2/>{['Read aloud','കേൾക്കുക','सुनें'][g]}</button></div>
 {e.status==='done'&&<section className="card panel"><h2>How was your visit?</h2><div className="row">{[1,2,3,4,5].map(n=><button className="soft" key={n} aria-pressed={s.ratings[id]===n} onClick={()=>change('rate',room,n)}>{n} ★</button>)}</div>{s.ratings[id]&&<p>Thank you. Your rating is included in Insights.</p>}</section>}
 <Progress l={a} id={id}/></>}
 {view===1&&<>
 <div className="staff-controls"><section className="call-panel">
 <div className="current-row"><div><div className="hero-label"><Radio/>{l.delay?'On break':'Now serving'}</div><strong>{l.delay?l.delay+' min':current||'Idle'}</strong></div><div className="up-next">Next up<b>{l.list[1]||'—'}</b></div></div>
 <button className="call-button" disabled={!current} onClick={()=>{if(l.delay)action('resume');else{action('next',Number(duration));U('')}}}><BellRing/>{l.delay?'Resume queue':!current?'No active tokens':l.list.length===1?'Finish queue':'Call next token'}</button>
 <div className="row sub"><button disabled={!live} onClick={()=>{action('miss');U('')}}>Mark absent</button><button disabled={!current} onClick={()=>action('tick')}>+1 min</button></div></section>
 <section className="card duration"><h2><Timer/>Average consultation</h2>
 <div className="stepper"><button aria-label="Decrease average" disabled={m<=1} onClick={()=>action('duration',m-1)}><Minus/></button><output>{m} <span>min</span></output><button disabled={m>=30} aria-label="Increase average" onClick={()=>action('duration',m+1)}><Plus/></button></div>
 <input type="range" min="1" max="30" aria-label="Average minutes" value={m} onChange={ev=>action('duration',+ev.target.value)} style={{backgroundSize:(m-1)*100/29+'% 5px,100% 5px'}}/>
 <label className="auto"><input type="checkbox" checked={l.automatic} onChange={()=>action('auto')}/>Auto average · last 5 visits</label><p>{l.history.join(' + ')} minutes · {l.automatic?'Automatic':'Manual'}</p></section></div>
 <section className="card panel"><div className="spread"><h2>Simulation clock</h2><span>{l.elapsed} min elapsed</span></div>
 <div className="row"><label>Visit length <input aria-label="Visit minutes" type="number" min={Math.max(1,l.elapsed)} max={30} placeholder={String(l.elapsed||m)} value={duration} onChange={ev=>U(ev.target.value)} onBlur={()=>duration&&U(String(Math.max(limit(+duration),l.elapsed)))}/> min</label>
 <label>Break <input aria-label="Break minutes" type="number" value={delay||''} min="1" max="30" onChange={ev=>D(+ev.target.value)} onBlur={()=>D(limit(delay))}/> min</label>
 <button className="soft" disabled={!live} onClick={()=>action('pause',delay)}><Pause/>Start break</button></div>
 <p>Call next records the visit length. Leave it blank to use elapsed time or the average. Use +1 min to advance a consultation or count down a break.</p></section>
 <section className="card panel"><div className="spread"><h2>Patient preview</h2>{select}</div><p role="status">{id} · Room {rooms[room]} · {missing?'Missed':e.status==='done'?'Visit complete':e.status==='serving'?'Your turn':e.ahead+' ahead · '+e.wait+' min wait'}</p></section>
 <section className="card panel"><h2>Missed tokens ({l.missed.length})</h2><p>Returning patients rejoin behind up to two active patients, including the person being seen.</p>
 {l.missed.map(x=><div className="spread line" key={x}><b>{x}</b><button className="soft" onClick={()=>action('return',x)}>Rejoin queue</button></div>)}</section>
 <section className="card panel"><h2>Service order · Room {rooms[r]}</h2><p>Priority moves a token to the next position. Transfers between General Medicine rooms keep the same number. Confirm the patient’s choice first.</p>
 {note&&<p role="status">{note}</p>}
 {l.list.map((x,i)=><div className="spread line" key={x}><button onClick={()=>show(x)}><Ticket/>{x}</button><span>{!i&&!l.delay?'Serving':estimate(l,x).wait+' min'}</span>
 {i>0&&<div className="row"><button className="soft" disabled={i===1} onClick={()=>action('priority',x)}>Priority</button>{r<2&&<button className="soft" onClick={()=>{action('move',x);N(x+' transferred to Room '+rooms[1-r])}}>Move to {rooms[1-r]} · {estimate({...s.lines[1-r],list:[...s.lines[1-r].list,x]},x).wait} min</button>}</div>}</div>)}</section></>}
 {view===2&&<Kiosk key={resetKey} s={s} g={g}/>}
 {view===3&&<Board s={s} g={g}/>}
 {view===4&&<><Insights s={s}/><Board s={s} g={g}/></>}
 </div></main>
 <button id="playing-ml" hidden onClick={silence}><Volume2/> മലയാളം · Stop ⏹</button><footer className="wrap"><span><FlaskConical/>Simulated patients · This browser only</span><i/>Smart Hospital Queue Management System</footer>
 <dialog ref={dialog} onClick={ev=>{if(ev.target===dialog.current)dialog.current.close()}}><section className="dialog-content">
 {slip==='reset'?<><h2>Reset the demo?</h2><p>Restore all three rooms and clear simulated visits and feedback in this browser.</p><div className="dialog-actions"><button className="cancel" onClick={()=>dialog.current?.close()}>Cancel</button><button className="confirm" onClick={()=>{sessionStorage.removeItem('cq-last');action('reset');resetK(n=>n+1);R(0);U('');D(10);N('');dialog.current?.close()}}>Reset demo</button></div></>:<><div className="slip"><h3>CareQueue · Demo token</h3><strong>{slip}</strong><p>{clinics[where(s,slip)]} · Room {rooms[where(s,slip)]}</p>{slip&&<Code id={slip}/>}<p>Type this number at the kiosk or scan the code.</p></div>
 <div className="row"><button className="soft" onClick={()=>window.print()}><Printer/>Print</button><button className="primary" onClick={()=>{dialog.current?.close();go(2)}}>Open kiosk</button><button onClick={()=>dialog.current?.close()} aria-label="Close"><X/></button></div></>}
 </section></dialog></>
}
createRoot(document.getElementById('app')!).render(<App/>)
