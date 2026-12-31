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
 if(source.context===audio)sources.add(source)
 source.onended=()=>sources.delete(source)
 source.connect(output)
 source.start(time)
 source.stop(time+duration)
}
function note(index,t,output,type,octave,duration){
 const audio=output.context
 const hz=261.625565*2**(octave-4+index/12)
 const gain=audio.createGain(),level=gain.gain
 gain.connect(output)
 level.setValueAtTime(0,t)
 level.linearRampToValueAtTime(.19,t+.009)
 level.exponentialRampToValueAtTime([.012,.11,.16,.0001,.04][type],t+(type===3?1.6:2))
 const voices=[[[1,1],[2,.28],[3,.09]],[[1,.65],[1.005,.35]],[[1,.75],[2,.4],[4,.18]],[[1,.85],[2,.42],[3,.25],[5,.12],[7,.06]],[[1,1.45],[2,.34],[3,.15]]][type]
 const oscillators=voices.map(([ratio,weight])=>{
   const osc=audio.createOscillator(),mix=audio.createGain()
   osc.type=type===1?'triangle':'sine'
   osc.frequency.value=hz*ratio
   mix.gain.value=weight
   mix.connect(gain)
   play(osc,mix,t,120)
   return osc
 })
 if(duration)endNote(t+duration)
 return endNote
 function endNote(at=audio.currentTime){
   const end=Math.max(t+.012,at)
   if(level.cancelAndHoldAtTime)level.cancelAndHoldAtTime(end)
   else level.cancelScheduledValues(end)
   level.setTargetAtTime(.0001,end,.035)
   oscillators.forEach(o=>o.stop(end+.22))
 }
}
function drum(index,t,output=master){
 const audio=output.context
 function strike(hz,target,length,volume,offset=0){
   const at=t+offset
   const gain=audio.createGain()
   gain.connect(output)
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
 if(voice.take)finish(voice)
 if(![...active.values()].some(v=>v.button===voice.button))voice.button.classList.remove('playing')
}
function press(id,button){
 if(active.get(id)?.button===button)return
 release(id)
 if(!button)return
 unlock()
 const {pitch,pad}=button.dataset
 if(pad!==undefined)drum(+pad,audio.currentTime)
 const type=pad===undefined?$('tone').selectedIndex:5
 const key=+(pitch??pad)
 const voice={button}
 if(type!==5)voice.stop=note(key,audio.currentTime,master,type,octave)
 if(recording)capture(voice,type,key)
 active.set(id,voice)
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
 render()
}

const names=['キック','スネア','ハット','クラップ']
function silence(){
 stopSong()
 for(const id of active.keys())release(id)
 for(const source of sources)source.stop()
}
$('clear').onclick=silence
window.onblur=silence
window.addEventListener('pagehide',silence)
document.onvisibilitychange=()=>{if(document.hidden)silence()}
window.onkeydown=e=>{
 if(e.target.tagName==='SELECT'&&e.code==='Space')return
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

const storage='duo-studio-1'
const colors=['#87a4ff','#75ddc5','#c8b3fa','#ffb876','#f39bc2','#ff856b']
const titles=[...Array.from($('tone').options,o=>o.text),'ドラム']
const pitches=['ド','ド♯','レ','レ♯','ミ','ファ','ファ♯','ソ','ソ♯','ラ','ラ♯','シ','ド']
names.forEach((name,i)=>{
 const pad=instrument('pads',name,i+1)
 pad.dataset.pad=i
 pad.style.setProperty('--c',[colors[5],'#ffce63',colors[1],colors[2]][i])
})
function basicBeat(bars){
 const events=[]
 const pattern=['10001000','00100010','11111111']
 for(let at=0;at<bars*8;at++){
   pattern.forEach((line,key)=>{
     if(line[at%8]==='1')events.push({type:5,key,at,len:.1})
   })
 }
 return events
}
function newSong(){
 return {bars:4,bpm:100,events:basicBeat(4)}
}
let song=newSong()
let track=5,page=0,recording=false,timer=null,startAt,cursor,cycle,previous=-1
let take=[],historyStack=[],downloadUrl,revision=0
try{
 const stored=JSON.parse(localStorage.getItem(storage))
 if(stored)song=stored
}catch{}
for(let n=1;n<=16;n++)$('bars').add(new Option(n+'小節',n))
const lengthSteps=()=>song.bars*8
const seconds=()=>30/song.bpm
function remember(){
 historyStack.push(JSON.stringify(song))
 if(historyStack.length>24)historyStack.shift()
}
function invalidate(){
 revision++
 if(downloadUrl)URL.revokeObjectURL(downloadUrl)
 downloadUrl=null
 $('download').hidden=true
}
function save(){
 invalidate()
 try{
   localStorage.setItem(storage,JSON.stringify(song))
   $('status').textContent='このブラウザに保存済み ・ '+song.events.length+' 音'
 }catch{$('status').textContent='保存できません。ページを閉じる前にWAVを作成してください。'}
 render()
}
function selectTrack(i){
 track=i
 if(i!==5){
   $('tone').selectedIndex=i
   octave=i===4?2:4
   $('oct').textContent='C'+octave
   $('down').disabled=octave===2
   $('up').disabled=false
 }
 render()
}
$('tone').onchange=()=>selectTrack($('tone').selectedIndex)
const trackButtons=titles.map((name,i)=>{
 const b=document.createElement('button')
 b.style.setProperty('--c',colors[i])
 b.onclick=()=>selectTrack(i)
 $('tracks').append(b)
 return b
})
function render(){
 $('beat').textContent=hasBasicBeat()?'基本リズムを外す':'基本リズムを追加'
 $('bars').value=song.bars
 $('tempo').value=$('bpm').textContent=song.bpm
 $('undo').disabled=!historyStack.length||recording
 $('prev').disabled=!page
 $('next').disabled=page>=song.bars-1
 $('copy').disabled=$('next').disabled||recording
 $('page').textContent=(page+1)+'小節目'
 if(!timer)$('position').textContent='1 / '+song.bars
 trackButtons.forEach((b,i)=>{
   b.ariaPressed=String(i===track)
   b.textContent=titles[i]+(song.events.some(e=>e.type===i)?' •':'')
 })
 const grid=$('steps')
 grid.replaceChildren(document.createElement('span'))
 for(let i=0;i<8;i++){
   const label=document.createElement('b')
   label.textContent=i+1
   grid.append(label)
 }
 const drums=track===5
 const rows=drums?names:pitches
 const events=song.events.filter(e=>e.type===track)
 for(let i=0;i<rows.length;i++){
   const key=drums?i:12-i
   const label=document.createElement('span')
   label.textContent=rows[key]+(drums?'':octave+Math.floor(key/12))
   grid.append(label)
   const matches=events.filter(e=>drums?e.key===key:e.key+12*e.oct===key+12*octave)
   for(let j=0;j<8;j++){
     const at=page*8+j
     const hits=matches.filter(e=>Math.floor(e.at)===at)
     const cell=document.createElement('button')
     cell.style.setProperty('--c',colors[track])
     cell.ariaLabel=label.textContent+' '+(j+1)
     cell.ariaPressed=String(hits.length>0)
     cell.disabled=recording
     if(matches.some(e=>e.at<at&&e.at+e.len>at))cell.className='sustain'
     cell.onclick=()=>{
       remember()
       if(hits.length)song.events=song.events.filter(e=>!hits.includes(e))
       else{
         const event={type:track,key,at,oct:octave,len:.9}
         song.events.push(event)
         unlock()
         sound(event,audio.currentTime,master,seconds())
       }
       save()
     }
     grid.append(cell)
   }
 }
}
$('prev').onclick=()=>{page--;render()}
$('next').onclick=()=>{page++;render()}
function editPage(copy){
 const from=page*8,to=from+(copy?8:0)
 const within=(e,start)=>e.type===track&&e.at>=start&&e.at<start+8
 const existing=song.events.filter(e=>within(e,to))
 if(existing.length&&!confirm(titles[track]+'の'+(to/8+1)+'小節目を'+(copy?'上書き':'消去')+'しますか？'))return
 remember()
 song.events=song.events.filter(e=>!within(e,to))
 if(copy){
   song.events.push(...song.events.filter(e=>within(e,from)).map(e=>({...e,at:e.at+8,len:Math.min(e.len,lengthSteps()-e.at-8)})))
   page++
 }
 save()
}
$('copy').onclick=()=>editPage(true)
$('reset').onclick=()=>editPage(false)
$('undo').onclick=()=>{
 silence()
 song=JSON.parse(historyStack.pop())
 page=Math.min(page,song.bars-1)
 save()
}
function isBeat(e,beat){
 return e.type===5&&e.key===beat.key&&Math.floor(e.at)===beat.at
}
function hasBasicBeat(){
 const drums=song.events.filter(e=>e.type===5)
 const beats=basicBeat(song.bars)
 return drums.length===beats.length&&beats.every(b=>drums.some(e=>isBeat(e,b)&&e.at===b.at))
}
$('beat').onclick=()=>{
 remember()
 if(hasBasicBeat()){
   song.events=song.events.filter(e=>e.type!==5)
 }else{
   const missing=basicBeat(song.bars).filter(b=>!song.events.some(e=>isBeat(e,b)))
   if(!missing.length){
     historyStack.pop()
     $('status').textContent='基本リズムはすでに含まれています。'
     return
   }
   song.events.push(...missing)
 }
 track=5
 save()
}
$('fresh').onclick=()=>{
 if(song.events.length&&!confirm('現在の曲を消して新しい曲を始めますか？'))return
 silence();remember()
 song=newSong()
 page=0
 save()
}
$('bars').onchange=()=>{
 const bars=Number($('bars').value)
 if(bars<song.bars&&song.events.some(e=>e.at+e.len>bars*8)&&!confirm('曲の長さを超えた音を削除しますか？'))return render()
 silence();remember()
 const extendBeat=bars>song.bars&&hasBasicBeat()
 const oldEnd=lengthSteps()
 song.bars=bars
 if(extendBeat)song.events.push(...basicBeat(bars).filter(e=>e.at>=oldEnd))
 song.events=song.events.filter(e=>e.at<lengthSteps())
 for(const e of song.events)e.len=Math.min(e.len,lengthSteps()-e.at)
 page=Math.min(page,bars-1)
 save()
}
$('tempo').oninput=()=>$('bpm').textContent=$('tempo').value
$('tempo').onchange=()=>{
 const bpm=Number($('tempo').value)
 const playing=!!timer
 silence();remember()
 song.bpm=bpm
 save()
 if(playing)startSong(false)
}
$('volume').addEventListener('input',invalidate)

// Store time in eighth notes, retaining the timing within each step.
function playhead(){return Math.max(0,(audio.currentTime-startAt)/seconds())}
function capture(voice,type,key){
 const at=playhead()
 if(at>=lengthSteps())return
 const event={at,type,key,oct:octave,len:.1}
 take.push(event)
 if(type!==5)voice.take=event
}
function finish(voice){
 const e=voice.take
 e.len=Math.min(lengthSteps()-e.at,Math.max(.06,playhead()-e.at))
 delete voice.take
}
function sound(event,time,output,unit){
 if(event.type===5)drum(event.key,time,output)
 else note(event.key,time,output,event.type,event.oct,event.len*unit)
}
function stopSong(){
 if(!timer)return
 clearInterval(timer)
 timer=null
 for(const voice of active.values())if(voice.take)finish(voice)
 recording=false
 for(const id of ['bars','tempo','reset','export','fresh','beat'])$(id).disabled=false
 $('record').ariaPressed='false'
 $('record').textContent='● 録音'
 $('toggle').textContent='▶ 再生'
 $('toggle').ariaPressed='false'
 if(take.length){
   remember()
   song.events.push(...take)
   take=[]
   save()
 }else{
   render()
   if($('status').textContent.startsWith('録音中'))$('status').textContent='新しい音は録音されませんでした。'
 }
}
function schedule(){
 const pos=playhead()
 if(recording&&pos>=lengthSteps()){silence();return}
 const step=Math.floor(pos)%lengthSteps()
 if(step!==previous){
   previous=step
   $('position').textContent=(1+Math.floor(step/8))+' / '+song.bars+' · '+(step%8+1)
   document.querySelectorAll('#steps b').forEach((b,i)=>b.classList.toggle('current',i===step%8&&page===Math.floor(step/8)))
 }
 // Schedule a short distance ahead on the audio clock.
 const until=pos+.07/seconds()
 while(cursor<until && (!recording || cursor<lengthSteps())){
   const boundary=Math.min(until,(cycle+1)*lengthSteps())
   for(const e of song.events){
     const at=e.at+cycle*lengthSteps()
     if(at>=cursor&&at<boundary)sound(e,startAt+at*seconds(),master,seconds())
   }
   cursor=boundary
   if(cursor===(cycle+1)*lengthSteps()){
     if(recording)break
     cycle++
   }
 }
}
function startSong(rec){
 unlock()
 silence()
 recording=rec
 startAt=audio.currentTime+.01
 cursor=cycle=0
 previous=-1
 timer=setInterval(schedule,20)
 if(rec){
   for(const id of ['bars','tempo','reset','export','fresh','beat'])$(id).disabled=true
   $('record').ariaPressed='true'
   $('record').textContent='■ 録音中'
   $('status').textContent='録音中 ・ 1周で自動停止します。'
 }
 $('toggle').textContent='■ 停止'
 $('toggle').ariaPressed='true'
 render()
 schedule()
}
$('record').onclick=()=>recording?silence():startSong(true)
$('toggle').onclick=()=>timer?silence():startSong(false)
$('status').textContent=hasBasicBeat()?'「再生」で基本リズムに合わせて演奏できます。':'録音は1周ごとに重なります。楽器を選んでマスを押すと作曲できます。'
render()

// Render the same instrument voices without using a microphone or a codec.
function wav(buffer){
 const samples=buffer.getChannelData(0)
 const bytes=new DataView(new ArrayBuffer(44+2*samples.length))
 function tag(offset,text){
   for(let i=0;i<text.length;i++)bytes.setUint8(offset+i,text.charCodeAt(i))
 }
 tag(0,'RIFF')
 bytes.setUint32(4,bytes.byteLength-8,true)
 tag(8,'WAVEfmt ')
 bytes.setUint32(16,16,true)
 bytes.setUint16(20,1,true)
 bytes.setUint16(22,1,true)
 bytes.setUint32(24,buffer.sampleRate,true)
 bytes.setUint32(28,buffer.sampleRate*2,true)
 bytes.setUint16(32,2,true)
 bytes.setUint16(34,16,true)
 tag(36,'data')
 bytes.setUint32(40,samples.length*2,true)
 for(let i=0;i<samples.length;i++)bytes.setInt16(44+i*2,32767*Math.max(-1,Math.min(1,samples[i])),true)
 return new Blob([bytes],{type:'audio/wav'})
}
$('export').onclick=async()=>{
 silence()
 if(!song.events.length||!Number($('volume').value)){
   $('status').textContent='音を追加し、音量を上げてから作成してください。'
   return
 }
 unlock()
 invalidate()
 const current=revision
 $('export').disabled=true
 $('status').textContent='WAVを作成中…'
 try{
   const rate=44100
   const offline=new OfflineAudioContext(1,Math.ceil(rate*(lengthSteps()*seconds()+.55)),rate)
   const mix=offline.createGain()
   mix.gain.value=$('volume').value/100
   mix.connect(offline.createDynamicsCompressor()).connect(offline.destination)
   for(const e of song.events)sound(e,e.at*seconds(),mix,seconds())
   const result=await offline.startRendering()
   if(current!==revision)return
   downloadUrl=URL.createObjectURL(wav(result))
   $('download').href=downloadUrl
   $('download').hidden=false
   $('status').textContent='「WAVを保存」を押してください。再生画面が開いた場合は共有からファイルに保存できます。'
 }catch(error){
   console.error(error)
   $('status').textContent='書き出せませんでした。ブラウザの空きメモリをご確認ください。'
 }finally{$('export').disabled=recording}
}
