const $=id=>document.getElementById(id)
const active=new Map(), shortcuts=new Map(), sources=new Set()
let audio,master,noise,octave=4

function unlock(){
 if(!audio){
   audio=new AudioContext({latencyHint:'interactive'})
   master=audio.createGain()
   master.gain.value=$('volume').value/100
   const limiter=audio.createDynamicsCompressor()
   master.connect(limiter).connect(audio.destination)
   noise=audio.createBuffer(1,audio.sampleRate,audio.sampleRate)
   const samples=noise.getChannelData(0)
   for(let i=0;i<samples.length;i++)samples[i]=Math.random()*2-1
 }
 if(audio.state!=='running')audio.resume()
}
$('volume').oninput=()=>{if(master)master.gain.setTargetAtTime($('volume').value/100,audio.currentTime,.01)}

// Mobile browsers may require a completed touch before enabling sound.
window.addEventListener('touchend',()=>{
 if(audio && audio.state!=='running')audio.resume()
},{passive:true})
function play(source,output,time,duration){
 sources.add(source)
 source.onended=()=>sources.delete(source)
 source.connect(output)
 source.start(time)
 source.stop(time+duration)
}
function note(index){
 const t=audio.currentTime
 const hz=261.625565*2**(octave-4+index/12)
 const gain=audio.createGain(),level=gain.gain
 gain.connect(master)
 const type=$('tone').selectedIndex
 level.setValueAtTime(0,t)
 level.linearRampToValueAtTime(.19,t+.009)
 level.exponentialRampToValueAtTime([.012,.11,.16][type],t+2)
 const voices=[[[1,1],[2,.28],[3,.09]],[[1,.65],[1.005,.35]],[[1,.75],[2,.4],[4,.18]]][type]
 const oscillators=voices.map(([ratio,weight])=>{
   const osc=audio.createOscillator(),mix=audio.createGain()
   osc.type=type===1?'triangle':'sine'
   osc.frequency.value=hz*ratio
   mix.gain.value=weight
   mix.connect(gain)
   play(osc,mix,t,120)
   return osc
 })
 return ()=>{
   const end=Math.max(t+.012,audio.currentTime)
   if(level.cancelAndHoldAtTime)level.cancelAndHoldAtTime(end)
   else level.cancelScheduledValues(end)
   level.setTargetAtTime(.0001,end,.035)
   oscillators.forEach(o=>o.stop(end+.22))
 }
}
function drum(index,t,loop=false){
 function strike(hz,target,length,volume,offset=0){
   const at=t+offset
   const gain=audio.createGain()
   gain.connect(loop?bus:master)
   gain.gain.setValueAtTime(volume,at)
   gain.gain.exponentialRampToValueAtTime(.0001,at+length)
   if(target){
     const osc=audio.createOscillator()
     osc.frequency.setValueAtTime(hz,at)
     osc.frequency.exponentialRampToValueAtTime(target,at+length*.28)
     play(osc,gain,at,length)
   }else{
     const src=audio.createBufferSource(),filter=audio.createBiquadFilter()
     src.buffer=noise
     filter.type='highpass'
     filter.frequency.value=hz
     filter.connect(gain)
     play(src,filter,at,length)
   }
 }
 if(index===0)strike(175,48,.52,.85)
 if(index===1){strike(240,155,.18,.38);strike(1200,0,.3,.55)}
 if(index===2)strike(7100,0,.115,.38)
 if(index===3)for(const d of [0,.014,.029])strike(900,0,d ? .18 : .06,.42,d)
}

function release(id){
 const voice=active.get(id)
 if(!voice)return
 active.delete(id)
 voice.stop?.()
 if(![...active.values()].some(v=>v.button===voice.button))voice.button.classList.remove('playing')
}
function press(id,button){
 if(active.get(id)?.button===button)return
 release(id)
 if(!button)return
 unlock()
 const {pitch,pad}=button.dataset
 if(pad!==undefined)drum(+pad,audio.currentTime)
 active.set(id,{button,stop:pitch===undefined?null:note(+pitch)})
 button.classList.add('playing')
}
function instrument(parent,name,key){
 const b=document.createElement('button')
 b.innerHTML=name+'<kbd>'+key+'</kbd>'
 shortcuts.set(String(key),b)
 $(parent).append(b)
 b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);press(e.pointerId,b)}
 b.onpointermove=e=>{
   if(!b.hasPointerCapture(e.pointerId))return
   const over=document.elementFromPoint(e.clientX,e.clientY)?.closest('button')
   press(e.pointerId,over?.parentNode===$(parent)?over:null)
 }
 b.onpointerup=b.onpointercancel=b.onlostpointercapture=e=>release(e.pointerId)
 b.oncontextmenu=e=>e.preventDefault()
 b.onclick=e=>{
   if(e.detail)return
   const id=Symbol()
   press(id,b)
   setTimeout(()=>release(id),250)
 }
 return b
}
let whites=0
;['ド','','レ','','ミ','ファ','','ソ','','ラ','','シ','ド'].forEach((name,i)=>{
 const b=instrument('keys',name,'AWSEDFTGYHUJK'[i])
 b.dataset.pitch=i
 b.ariaLabel=name||['','ド♯','','レ♯','','','ファ♯','','ソ♯','','ラ♯'][i]
 b.className=name?'white':'black'
 if(name)whites++
 else b.style.left=whites*12.5+'%'
})
for(const [id,step] of [['up',1],['down',-1]])$(id).onclick=()=>{
 octave=Math.max(2,Math.min(6,octave+step))
 $('oct').textContent='C'+octave
 $('up').disabled=octave===6
 $('down').disabled=octave===2
}

const names=['キック','スネア','ハット','クラップ']
const pattern=['10001000','00100010','11111111','00000000']
const labels=[]
$('steps').append(document.createElement('span'))
for(let i=1;i<=8;i++){
 const label=document.createElement('b')
 label.textContent=i
 labels.push(label)
 $('steps').append(label)
}
const cells=names.map((name,i)=>{
 const color=['#ff856b','#ffce63','#75ddc5','#c8b3fa'][i]
 const pad=instrument('pads',name,i+1)
 pad.dataset.pad=i
 pad.style.setProperty('--c',color)
 const label=document.createElement('span')
 label.textContent=name
 $('steps').append(label)
 return Array.from(pattern[i],(bit,j)=>{
   const cell=document.createElement('button')
   cell.style.setProperty('--c',color)
   cell.ariaLabel=name+' '+(j+1)
   cell.ariaPressed=String(bit==='1')
   cell.onclick=()=>cell.ariaPressed=String(cell.ariaPressed!=='true')
   $('steps').append(cell)
   return cell
 })
})
$('reset').onclick=()=>cells.flat().forEach(c=>c.ariaPressed='false')
$('tempo').oninput=()=>$('bpm').textContent=$('tempo').value
let bus,timer,step,next,markers=[]
function schedule(){
 const now=audio.currentTime
 if(next<now-.1)next=now
 while(next<now+.08){
   cells.forEach((row,i)=>{if(row[step].ariaPressed==='true')drum(i,next,true)})
   markers.push({time:next,index:step})
   step=(step+1)%8
   next+=30/Number($('tempo').value)
 }
 while(markers.length&&markers[0].time<=now){
   const {index}=markers.shift()
   labels.forEach((label,i)=>label.classList.toggle('current',i===index))
 }
}
function stopLoop(){
 clearInterval(timer)
 timer=null
 bus?.disconnect()
 markers=[]
 labels.forEach(l=>l.classList.remove('current'))
 $('toggle').ariaPressed='false'
 $('toggle').textContent='▶ 再生'
}
$('toggle').onclick=()=>{
 if(timer)return stopLoop()
 unlock()
 bus=audio.createGain()
 bus.connect(master)
 next=audio.currentTime+.01
 step=0
 schedule()
 timer=setInterval(schedule,20)
 $('toggle').ariaPressed='true'
 $('toggle').textContent='■ 停止'
}
function silence(){
 stopLoop()
 for(const id of active.keys())release(id)
 for(const source of sources)source.stop()
}
$('clear').onclick=silence
window.onblur=silence
window.addEventListener('pagehide',silence)
document.onvisibilitychange=()=>{if(document.hidden)silence()}
window.onkeydown=e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||e.isComposing)return
 const key=e.code.replace(/^(Key|Digit)/,'')
 if(key==='Escape')return silence()
 if(key!=='Space'&&!shortcuts.has(key))return
 e.preventDefault()
 if(e.repeat)return
 if(key==='Space')$('toggle').click()
 else press(e.code,shortcuts.get(key))
}
window.onkeyup=e=>release(e.code)
