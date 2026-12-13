import {useEffect,useState,useRef} from 'react'
import {where,estimate} from './queue'
export function oledLines(s:any,id:string){
 const r=where(s,id)
 if(r<0)return ['TOKEN NOT FOUND','Check number','Try again','']
 const l=s.lines[r],e=estimate(l,id)
 if(e.status==='halted')return [id+'    ROOM 0'+(4+r),'CALLS HALTED','Wait for update','See counter']
 return [id+'    ROOM 0'+(4+r),l.delay?'BREAK '+l.delay+' min':'NOW  '+(l.list[0]||'---'),e.status==='missed'?'MISSED TOKEN':e.status==='done'?'VISIT COMPLETE':e.status==='serving'?'YOUR TURN':e.ahead+' ahead',e.status==='missed'?'See counter':e.status==='serving'?'Go to room 0'+(4+r):'WAIT  '+e.wait+' min']
}
export function SerialPanel({s,stale}:any){
 const [state,status]=useState(''),[connected,on]=useState(false)
 const current=useRef(s),reader=useRef<any>(null),alive=useRef(true)
 current.current=stale?null:s
 useEffect(()=>()=>{alive.current=false;reader.current?.cancel().catch(()=>{})},[])
 async function start(){
  const api=(navigator as any).serial
  if(!api){status('USB serial is unavailable here. Try desktop Chrome or use the keypad above.');return}
  let port,writer
  try{
   port=await api.requestPort()
   await port.open({baudRate:115200})
   if(!alive.current)return
   reader.current=port.readable.getReader();writer=port.writable.getWriter()
   on(true);status('Connected. Enter a token on the physical keypad.')
   let buffer=''
   while(alive.current){
    const {value,done}=await reader.current.read()
    if(done)break
    const lines=(buffer+new TextDecoder().decode(value)).split('\n')
    buffer=lines.pop()!.slice(-64)
    for(const msg of lines){
     const id=msg.trim().match(/^CQ:([ABC][0-9]{3})$/)?.[1]
     if(!id)continue
     const rows=current.current?oledLines(current.current,id):[id,'NO LIVE UPDATE','Check at counter','Please wait']
     await writer.write(new TextEncoder().encode('CQ:'+rows.join('|')+'\n'))
     status('Connected · '+id+' · '+rows[3])
    }
   }
   status('Disconnected.')
  }catch(err:any){status(err.name==='NotFoundError'?'No device selected.':'Could not read the board. Check the USB cable and close the serial monitor.')}
  finally{reader.current?.releaseLock();reader.current=null;writer?.releaseLock();await port?.close().catch(()=>{});on(false)}
 }
 return <details><summary>Optional ESP32 connection <span>＋</span></summary>
 <p>Use a compatible desktop browser and a board running the <a href="https://github.com/vaishnavkrishnan2005-hub/carequeue/tree/main/hardware" target="_blank" rel="noreferrer">CareQueue sketch</a>. Keep this tab open and use Staff in another tab.</p>
 <button className="soft" onClick={connected?()=>reader.current?.cancel():start}>{connected?'Disconnect USB':'Connect USB'}</button><p role="status">{state}</p></details>
}
