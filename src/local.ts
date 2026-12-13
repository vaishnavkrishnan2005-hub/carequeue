import {useState,useEffect,useRef} from 'react'
import {initial,update,type State as Queue} from './queue'
const key='carequeue.srp.demo.v3'
const valid=(s:any)=>s?.lines?.length===3&&Number.isSafeInteger(s.version)
function read() {
  try {
    const data = JSON.parse(localStorage.getItem(key)||'null')
    if (valid(data)) return data as Queue
  } catch {}
  return initial()
}
export function useQueue() {
  const [queue,setQueue] = useState<Queue>(read)
  const ref = useRef(queue)
  const broadcast = useRef<BroadcastChannel | null>(null)
  useEffect(()=>{
    const accept = (next:Queue)=>{
      if (!valid(next) || next.version < ref.current.version) return
      ref.current = next
      setQueue(next)
    }
    const sync=()=>accept(read())
    try{
      broadcast.current = new BroadcastChannel(key)
      broadcast.current.onmessage = (e)=>accept(e.data)
    } catch {}
    window.addEventListener('storage',sync)
    window.addEventListener('pageshow',sync)
    sync()
    return ()=>{
      broadcast.current?.close()
      window.removeEventListener('storage',sync)
      window.removeEventListener('pageshow',sync)
    }
  },[])
  function change(type:string,r:number=0,value:any=null){
    const latest = read()
    const next = update(latest.version>ref.current.version ? latest : ref.current,type,r,value)
    ref.current=next
    setQueue(next)
    try { localStorage.setItem(key,JSON.stringify(next)) } catch {}
    broadcast.current?.postMessage(next);return next
  }
  return {queue, change, connection:'local' as string,notice:'',clearNotice:()=>{}}
}
