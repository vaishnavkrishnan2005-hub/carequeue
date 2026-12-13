import clips from './ml.json'
import {estimate,type Line} from './queue'
let context:AudioContext, decoded:Promise<AudioBuffer>|undefined, current:AudioBufferSourceNode[]=[]
let revision=0
function indicator(visible:boolean){
 const el=document.getElementById('playing-ml')
 if(el)el.hidden=!visible
}
export function silence(){
 revision++;indicator(false)
 for(const source of current)source.stop()
 current=[]
 window.speechSynthesis?.cancel()
}
const number=(n:number)=>n<=60?[String(n)]:String(n).split('')
export function sequence(l:Line,t:string,r:number){
 const {status,ahead,wait}=estimate(l,t)
 const parts=['token',...t.split('')]
 if(status==='serving')return parts.concat('turn','room'+(4+r))
 if(status==='done'||status==='missed')return parts.concat(status)
 if(l.delay)parts.push('pause')
 if(ahead)parts.push('ahead',...number(ahead))
 parts.push('wait',...number(wait),'minutes')
 if(ahead<=3)parts.push('near')
 return parts
}
export async function playML(words:string[]){
 const ticket=revision
 try{
  context??=new AudioContext()
  await context.resume()
  decoded??=context.decodeAudioData(Uint8Array.from(atob(clips.mp3),c=>c.charCodeAt(0)).buffer)
  const buffer=await decoded
  if(ticket!==revision)return
  let time=context.currentTime+.05
  for(const word of words){
   const [offset,length]=(clips.offsets as Record<string,number[]>)[word]
   const source=context.createBufferSource()
   source.buffer=buffer
   source.connect(context.destination)
   source.start(time,offset,length)
   current.push(source)
   time+=length+(/^[ABC0-9]$/.test(word)?.045:.12)
  }
  indicator(true)
  current[current.length-1].onended=()=>{if(ticket===revision){indicator(false);current=[]}}
 }catch{
  decoded=undefined
  if(ticket===revision)alert('Could not play the announcement. Tap the sound button again or try another browser.')
 }
}
