"use client";

import { useState, useEffect, useRef, type ReactNode } from "react";
import { UserRound, Stethoscope, RotateCcw, MapPin, Clock3, Radio, Ticket, UsersRound,
  Calculator, ChevronDown, Minus, Plus, Check, X, BellRing, CircleCheck, Hourglass,
  FlaskConical, Hospital, ListChecks, Timer, type LucideIcon } from "lucide-react";
import { useQueue } from "./local";
import { INITIAL, MIN_DURATION, MAX_DURATION, TOKENS, LAST, PATIENT, token, estimate,
  type Queue, type Action } from "./queue";

function Header({ staff, switchRole, onReset }: {
  staff: boolean; switchRole: (next: boolean) => void; onReset: () => void;
}) {
  return <header className="topbar">
    <div className="wrap header-inner">
      <div className="brand"><img src="/favicon.svg" width="41" height="41" alt=""/><span>Care<span>Queue</span></span></div>
      <nav aria-label="Queue views">
        <button type="button" aria-pressed={!staff} onClick={() => switchRole(false)}><UserRound/>Patient view</button>
        <button type="button" aria-pressed={staff} onClick={() => switchRole(true)}><Stethoscope/>Staff view</button>
      </nav>
      <button type="button" className="reset" onClick={onReset}><RotateCcw/>Reset demo</button>
    </div>
  </header>;
}

function Metric({label, value, Icon, color}: {
  label:string; value:ReactNode; Icon:LucideIcon; color:string;
}) {
  return <div className={`card metric ${color}`}>
    <span className="icon-block"><Icon/></span>
    <div><div className="metric-name">{label}</div><strong key={String(value)}>{value}</strong></div>
  </div>;
}

function PatientBanner({q}: {q:Queue}) {
  const {wait, status, ahead} = estimate(q);
  const waiting = status === "waiting";
  const serving = status === "serving";
  return <section className={`hero ${status}`} aria-label="Waiting time">
    <img src="/waiting-room.svg" className="scene" alt="" fetchPriority="high"/>
    <div className="hero-copy">
      <div className="hero-label">{waiting ? <Clock3/> : serving ? <BellRing/> : <CircleCheck/>}
        {waiting ? "Estimated wait" : "0 min wait"}</div>
      {waiting ? <div key={wait} className="big-time">{wait} <span>min</span></div> :
        <div className="callout">{serving ? "It’s your turn!" : "Visit complete"}</div>}
      <p>{waiting ? ahead===1 ? "You’re next. Please stay near Room 04." : <>Based on <b>{q.minutes} min</b> <span className="per">per consultation</span></> :
        serving ? "Please proceed to Room 04." : "Your consultation has ended."}</p>
    </div>
  </section>;
}

function StaffControls({q,change}:{q:Queue;change:(action:Action)=>void}) {
  const {finished} = estimate(q);
  const atEnd = q.current===LAST;
  return <div className="staff-controls">
    <section className="call-panel" aria-label="Advance queue">
      <div className="current-row">
        <div><div className="hero-label"><Radio/>{finished ? "Session finished" : "Now serving"}</div>
          <strong key={q.current}>{finished ? "Queue complete" : token(q.current)}</strong>
        </div>
        {!finished && !atEnd && <div className="up-next">Next up <b>{token(q.current+1)}</b></div>}
      </div>
      <button type="button" className="call-button" onClick={()=>change({type:finished?"reset":"next"})}>
        {finished ? <RotateCcw/> : atEnd ? <ListChecks/> : <BellRing/>}
        {finished ? "Restart demo" : atEnd ? "Finish queue" : "Call next token"}
      </button>
    </section>
    <section className="card duration" aria-labelledby="duration-title">
      <h2 id="duration-title"><Timer/>Average consultation time</h2>
      <div className="stepper">
        <button aria-label="Decrease consultation time" disabled={q.minutes<=MIN_DURATION}
          onClick={()=>change({type:"duration",minutes:q.minutes-1})}><Minus/></button>
        <output>{q.minutes} <span>min</span></output>
        <button aria-label="Increase consultation time" disabled={q.minutes>=MAX_DURATION}
          onClick={()=>change({type:"duration",minutes:q.minutes+1})}><Plus/></button>
      </div>
      <input aria-label="Minutes per patient" aria-valuetext={q.minutes+" minutes"} type="range" min={MIN_DURATION} max={MAX_DURATION}
        value={q.minutes} onChange={e=>change({type:"duration",minutes:Number(e.target.value)})}
        style={{backgroundSize: `${100*(q.minutes-MIN_DURATION)/(MAX_DURATION-MIN_DURATION)}% 5px, 100% 5px`}}/>
      <div className="range-ends"><span>1 min</span><span>30 min</span></div>
    </section>
  </div>;
}

function Timeline({q,staff}:{q:Queue;staff:boolean}) {
  const {status,finished,ahead,wait} = estimate(q);
  const [expanded,setExpanded] = useState(false);
  const completed = status==="completed";
  return <section className="card timeline" aria-labelledby="timeline-title">
    <div className="timeline-heading">
      <h2 id="timeline-title">Queue progress</h2>
      <button className="explain" aria-expanded={expanded} aria-controls="calculation" onClick={()=>setExpanded(!expanded)}>
        <Calculator/><span>How it’s calculated</span><ChevronDown className="chev"/>
      </button>
    </div>
    <ol className="steps">
      {TOKENS.map(n=>{
        const mine=n===PATIENT, current=n===q.current, done=n<q.current;
        const label = mine ? current ? (staff ? "Serving" : "Your turn") : done ? "Done" : staff ? "Tracked" : "You" :
          current ? "Serving" : done ? "Done" : "Waiting";
        return <li key={n} aria-current={current?"step":undefined}
          className={`${mine?"mine ":""}${current?"current":done?"done":"pending"}`}>
            <div className="token"><span>{token(n)}</span></div>
            <span className="step-label">{done && <Check/>}{current && !mine ? <><span className="full-label">Serving</span><span className="short-label">Now</span></> : label}</span>
          </li>;
      })}
    </ol>
    <div className="formula" id="calculation" hidden={!expanded}>
      <h3>Estimated wait = people ahead × average consultation time</h3>
      <div className="formula-sum">
        <b>{ahead} {ahead===1?"person":"people"}</b> × <b>{q.minutes} min</b> = <strong>{wait} min</strong>
      </div>
      <p>{completed ? "Token A016 has already been seen. Its wait stays at zero." :
        status==="serving" ? "A016 is being served, so nobody is ahead and the wait is zero." :
        <>From <b>{token(q.current)}</b> to <b>{token(PATIENT)}</b>, the difference is {PATIENT} − {q.current} = {ahead}.
        {" "}This counts the patient being seen and everyone waiting before A016.</>}</p>
      <p>This demo assumes one doctor and a full consultation for each person ahead. The estimate updates when staff call a token or change the average. Actual visits can take more or less time.</p>
    </div>
    {staff && <p className="tracking">
      {finished ? "All seven consultations are complete." : status==="serving" ? "A016 is being served. The patient view now shows “It’s your turn!”" :
      completed ? "A016 has completed the consultation." : "The patient view follows token A016."}
    </p>}
  </section>;
}

function Home() {
  const [staff,setStaff]=useState(window.location.hash==="#staff");
  const {queue:q,connection,change,notice,clearNotice} = useQueue();
  const {wait,ahead,status,finished} = estimate(q);
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(()=>{
    const update=()=>setStaff(window.location.hash==="#staff");
    update();
    window.addEventListener("hashchange",update);
    return ()=>window.removeEventListener("hashchange",update);
  },[]);
  function switchRole(next:boolean) {
    setStaff(next);
    window.history.replaceState(null,"",next?"#staff":"#patient");
  }
  return <>
    <Header staff={staff} switchRole={switchRole} onReset={()=>dialog.current?.showModal()}/>
    <main className="wrap">
      <div className="intro">
        <div className="intro-title">
          <h1>{staff?"Queue controls":"Queue overview"}</h1>
          <span className={"connection "+connection} title={connection==="online"?"Connected to the shared demo queue":undefined}>
            {connection==="local"?"Local":connection==="online"?"Live":connection==="connecting"?"Connecting":"Offline"}
          </span>
        </div>
        <div className="location"><span><Hospital/>General Medicine</span><i/><span><MapPin/>Room 04</span></div>
      </div>
      {connection==="offline" && <div className="notice" role="status">Showing this device’s queue. Trying to reconnect…</div>}
      {notice && <div className="notice" role="status">{notice}<button onClick={clearNotice} aria-label="Dismiss"><X/></button></div>}
      <div className="sr-only" role="status" aria-atomic="true">
        {finished ? "Queue complete." : "Now serving "+token(q.current)+"."} Token A016.
        {status==="serving"?" It’s your turn! Go to Room 04.":status==="completed"?" Visit complete.":""}
        {" "}{ahead} ahead. Estimated wait {wait} minutes.
      </div>
      <div className="dashboard">
        {staff ? <StaffControls q={q} change={change}/> : <PatientBanner q={q}/>}
        <section className="metrics" aria-label="Queue details">
          {staff ? <Metric label="Estimated wait" value={<>{wait} <small>min</small></>} Icon={Hourglass} color="teal"/> :
            <Metric label="Now serving" value={finished?"Closed":token(q.current)} Icon={Radio} color="teal"/>}
          <Metric label={staff?"Tracked token":"Your token"} value={token(PATIENT)} Icon={Ticket} color="blue"/>
          <Metric label="People ahead" value={ahead} Icon={UsersRound} color="amber"/>
        </section>
        <Timeline q={q} staff={staff}/>
      </div>
    </main>
    <footer className="wrap"><span><FlaskConical/>Simulated data · This browser only</span><i/>Smart Hospital Queue Management System</footer>
    <dialog ref={dialog} aria-labelledby="reset-heading" onClick={e=>{if(e.target===dialog.current) dialog.current.close()}}>
      <div className="dialog-content">
        <div className="icon-block"><RotateCcw/></div>
        <h2 id="reset-heading">Reset the demo?</h2>
        <p>Start again at {token(INITIAL.current)} with {INITIAL.minutes} minutes per consultation. This resets the queue in this browser.</p>
        <div className="dialog-actions">
          <button className="cancel" onClick={()=>dialog.current?.close()}>Cancel</button>
          <button className="confirm" onClick={()=>{change({type:"reset"});dialog.current?.close()}}>Reset demo</button>
        </div>
      </div>
    </dialog>
  </>;
}

import {createRoot} from "react-dom/client"; createRoot(document.getElementById("app")!).render(<Home/>);