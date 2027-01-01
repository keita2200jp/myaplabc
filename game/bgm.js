(()=>{
 const button=document.getElementById('bgm')
 const volume=document.getElementById('volume')
 const key='myaplabc-pairs-bgm'
 let enabled=true,started=false,ctx,mix,timer,next,step=0
 try{
   const prefs=JSON.parse(localStorage.getItem(key))
   if(prefs){enabled=prefs.enabled;volume.value=prefs.volume}
 }catch{}

 // A sixteen-bar loop. Each row has a bass note, three chord tones and a bell phrase.
 const bars=[
   [41,[57,60,64],[72,0,69,0,0,76,74,0]],
   [45,[55,60,64],[0,0,72,67,0,0,0,0]],
   [43,[55,59,62],[71,0,0,74,0,67,0,0]],
   [40,[55,59,64],[0,64,0,0,71,0,0,0]],
   [38,[53,57,60],[69,0,72,0,0,65,67,0]],
   [43,[53,59,62],[0,0,71,0,74,0,0,0]],
   [36,[52,55,62],[76,0,0,72,0,0,67,0]],
   [36,[52,57,60],[69,0,0,0,0,0,0,0]],
   [41,[52,57,60],[0,72,69,0,0,76,0,0]],
   [40,[55,59,62],[79,0,0,74,0,0,71,0]],
   [45,[55,60,64],[72,0,0,0,76,0,69,0]],
   [43,[53,59,62],[0,67,0,71,0,0,0,0]],
   [38,[53,57,64],[65,0,0,69,0,72,0,76]],
   [41,[55,57,60],[0,0,74,0,72,0,0,0]],
   [43,[55,59,62],[67,0,71,0,0,74,0,0]],
   [36,[52,55,60],[72,0,0,0,0,0,0,0]]
 ]
 function tone(pitch,time,level,duration){
   const osc=ctx.createOscillator(),gain=ctx.createGain()
   osc.frequency.value=440*2**((pitch-69)/12)
   gain.gain.setValueAtTime(0,time)
   gain.gain.linearRampToValueAtTime(level,time+.025)
   gain.gain.exponentialRampToValueAtTime(.0001,time+duration)
   osc.connect(gain).connect(mix)
   osc.start(time)
   osc.stop(time+duration)
 }
 function schedule(){
   next=Math.max(next,ctx.currentTime)
   while(next<ctx.currentTime+.14){
     const [bass,chord,phrase]=bars[Math.floor(step/8)]
     const i=step%8
     if(i===0)tone(bass,next,.23,3)
     if(i%2===0)tone(chord[[0,2,1,2][i/2]],next,.085,1.9)
     if(phrase[i]){
       tone(phrase[i],next,.13,1.55)
       tone(phrase[i]+12,next,.023,.48)
       tone(phrase[i],next+.52,.022,1)
     }
     next+=30/84
     step=(step+1)%(8*bars.length)
   }
 }
 function sync(){
   button.ariaPressed=String(enabled)
   button.textContent=enabled?'♫ BGM ON':'♫ BGM OFF'
   if(!started||!enabled||document.hidden){
     clearInterval(timer)
     timer=null
     ctx?.suspend()
     return
   }
   if(!ctx){
     ctx=new AudioContext()
     mix=ctx.createGain()
     mix.gain.value=volume.value/100
     mix.connect(ctx.destination)
     next=ctx.currentTime+.02
   }
   if(ctx.state!=='running')ctx.resume()
   if(!timer){schedule();timer=setInterval(schedule,60)}
 }
 function change(){
   started=true
   try{localStorage.setItem(key,JSON.stringify({enabled,volume:volume.value}))}catch{}
   sync()
   if(mix)mix.gain.setTargetAtTime(volume.value/100,ctx.currentTime,.02)
 }
 button.onclick=()=>{
   enabled=!enabled
   if(enabled&&+volume.value===0)volume.value=35
   change()
 }
 volume.oninput=()=>{enabled=+volume.value>0;change()}
 document.getElementById('board').addEventListener('click',e=>{
   if(e.target.closest('button')){started=true;sync()}
 })
 document.addEventListener('visibilitychange',sync)
 window.addEventListener('pagehide',()=>ctx?.suspend())
 window.addEventListener('pageshow',sync)
 sync()
})()
