import { useState, useEffect, useRef } from 'react'
import { INITIAL, apply, FIRST, LAST, MAX_DURATION, MIN_DURATION, type Queue, type Action } from './queue'
const key = 'carequeue.srp.local.v1'
const valid = (data: Queue) => data && Number.isSafeInteger(data.version) && data.version>=0 &&
  Number.isInteger(data.current) && data.current >= FIRST && data.current <= LAST+1 &&
  Number.isInteger(data.minutes) && data.minutes >= MIN_DURATION && data.minutes <= MAX_DURATION

function read() {
  try {
    const data = JSON.parse(localStorage.getItem(key)||'null')
    if (valid(data)) return data as Queue
  } catch {}
  return INITIAL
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
  function change(action:Action){
    const latest = read()
    const next = apply(latest.version>ref.current.version ? latest : ref.current, action)
    ref.current=next
    setQueue(next)
    try { localStorage.setItem(key,JSON.stringify(next)) } catch {}
    broadcast.current?.postMessage(next)
  }
  return {queue, change, connection:'local' as string,notice:'',clearNotice:()=>{}}
}
