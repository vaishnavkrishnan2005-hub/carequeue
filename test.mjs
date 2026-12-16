import test from 'node:test'
import assert from 'node:assert/strict'
import {initial as empty,update,estimate,where,avg,all} from './src/queue.ts'
import QR from 'qrcode-generator'
import jsQR from 'jsqr'
function initial(){
 const s=empty()
 s.lines.forEach((l,r)=>l.list=Array.from({length:[7,3,5][r]},(_,i)=>'ABC'[r]+String([12,8,4][r]+i).padStart(3,'0')))
 return s
}
test('five minutes per visit, exact turn, completion and reset',()=>{
 let s=initial()
 for(const n of [20,15,10,5,0,0]){
  const e=estimate(s.lines[0],'A016')
  assert.equal(e.wait,n)
  assert.equal(e.ahead,n/5)
  if(!n)assert.equal(e.status,s.visits.length===4?'serving':'done')
  s=update(s,'next')
 }
 assert.equal(s.visits[4].wait,20)
 assert.equal(update(s,'reset').visits.length,0)
})
test('all supported durations',()=>{
 for(let n=1;n<=30;n++){
  let s=update(initial(),'duration',0,n)
  for(let i=4;i>=-3;i--){
   assert.equal(estimate(s.lines[0],'A016').wait,Math.max(0,i*n))
   s=update(s,'next')
  }
 }
})
test('issue, miss, rejoin and priority',()=>{
 let s=update(initial(),'issue')
 assert.equal(s.sel,'A019')
 assert.equal(estimate(s.lines[0],s.sel).wait,35)
 s=update(s,'miss')
 assert.equal(estimate(s.lines[0],'A012').status,'missed')
 s=update(s,'return',0,'A012')
 assert.equal(s.lines[0].list[2],'A012')
 s=update(s,'priority',0,'A019')
 assert.equal(s.lines[0].list[1],'A019')
 s=update(s,'move',0,'A019')
 assert.equal(where(s,'A019'),1)
 assert.equal(estimate(s.lines[1],'A019').wait,12)
 assert.equal(s.lines.flatMap(all).filter(x=>x==='A019').length,1)
})
test('clock, breaks, automatic averaging and feedback',()=>{
 let s=update(initial(),'pause',0,10)
 assert.equal(estimate(s.lines[0],'A016').wait,30)
 s=update(s,'tick')
 assert.equal(estimate(s.lines[0],'A016').wait,29)
 s=update(s,'resume')
 s=update(s,'tick')
 assert.equal(estimate(s.lines[0],'A016').wait,19)
 s=update(s,'auto')
 s=update(s,'next',0,9)
 assert.equal(avg(s.lines[0]),6)
 assert.equal(estimate(s.lines[0],'A016').wait,18)
 s=update(s,'select',0,'A012')
 assert.equal(update(s,'rate',0,5).ratings.A012,5)
})
test('QR round trip',()=>{
 const q=QR(0,'M');q.addData('A019');q.make()
 const n=(q.getModuleCount()+8)*6
 const data=new Uint8ClampedArray(4*n*n).fill(255)
 for(let i=0;i<n*n;i++){
  const y=Math.floor(i/n/6)-4,x=Math.floor(i%n/6)-4
  if(Math.min(x,y)>=0&&Math.max(x,y)<q.getModuleCount()&&q.isDark(y,x))data.fill(0,4*i,4*i+3)
 }
 assert.equal(jsQR(data,n,n).data,'A019')
})
