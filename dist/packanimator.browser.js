/*
MIT License

Copyright (c) 2026 Sherif Ramadan

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
/** One native frame request for all queued library callbacks. Logical time excludes document-hidden time. */
class FrameScheduler {
  constructor({clock,document:doc=globalThis.document,onError=error=>{queueMicrotask(()=>{throw error;});}}={}) {
    this.clock=clock??{now:()=>performance.now(),request:fn=>requestAnimationFrame(fn),cancel:id=>cancelAnimationFrame(id)};
    this.doc=doc;this.onError=onError;this.queue=new Map();this.native=null;this.next=0;this.offset=0;this.hiddenAt=null;this.destroyed=false;
    this.metrics={nativeFrames:0,callbacks:0};this.visibility=()=>this.setHidden(!!doc?.hidden);doc?.addEventListener('visibilitychange',this.visibility);this.visibility();
  }
  now(){return (this.hiddenAt??this.clock.now())-this.offset;}
  get pending(){return this.queue.size;}
  request(fn){if(this.destroyed)throw Error('FrameScheduler destroyed');if(typeof fn!=='function')throw TypeError('Frame callback required');const id=++this.next;this.queue.set(id,fn);this.schedule();return id;}
  cancel(id){this.queue.delete(id);if(!this.queue.size&&this.native!==null){this.clock.cancel(this.native);this.native=null;}}
  schedule(){if(this.destroyed||this.native!==null||this.hiddenAt!==null||!this.queue.size)return;this.native=this.clock.request(now=>this.tick(now));}
  tick(now){this.native=null;if(this.destroyed||this.hiddenAt!==null)return;this.metrics.nativeFrames++;const ids=[...this.queue.keys()];for(const id of ids){const fn=this.queue.get(id);if(!fn)continue;this.queue.delete(id);this.metrics.callbacks++;try{fn(now-this.offset);}catch(error){this.onError(error);}}this.schedule();}
  setHidden(hidden){if(hidden&&this.hiddenAt===null){this.hiddenAt=this.clock.now();if(this.native!==null)this.clock.cancel(this.native);this.native=null;}else if(!hidden&&this.hiddenAt!==null){this.offset+=this.clock.now()-this.hiddenAt;this.hiddenAt=null;this.schedule();}}
  destroy(){if(this.destroyed)return;this.destroyed=true;this.doc?.removeEventListener('visibilitychange',this.visibility);if(this.native!==null)this.clock.cancel(this.native);this.native=null;this.queue.clear();}
}
let sharedFrames;
function getFrameScheduler(){return sharedFrames??=new FrameScheduler();}

/** Renderer-independent physics, in seconds and arbitrary spatial units. */
function integrateBody(body, dt, gravity=0) {
  body.vy += gravity * dt; body.x += body.vx * dt; body.y += body.vy * dt;
  body.angle = (body.angle ?? 0) + (body.spin ?? 0) * dt; return body;
}
class Spring {
  constructor(value=0,{stiffness=120,damping=18}={}) { Object.assign(this,{value,velocity:0,target:value,stiffness,damping}); }
  step(dt) { for(let remaining=Math.min(Math.max(dt,0),.25);remaining>0;) { const h=Math.min(remaining,1/120);this.velocity+=(this.stiffness*(this.target-this.value)-this.damping*this.velocity)*h;this.value+=this.velocity*h;remaining-=h; } return this.value; }
  reset(value=0){this.value=this.target=value;this.velocity=0;}
}
class Oscillator {
  constructor({amplitude=5,frequency=.6,phase=0}={}){Object.assign(this,{amplitude,frequency,phase});}
  sample(seconds){return this.amplitude*Math.sin(2*Math.PI*this.frequency*seconds+this.phase);}
}
class FrameLoop {
  constructor(update,{scheduler=getFrameScheduler()}={}){this.update=update;this.scheduler=scheduler;this.frame=null;this.running=false;this.paused=false;this.stats=this.fresh();}
  fresh(){return {frames:0,elapsed:0,fps:0,averageUpdateMs:0};}
  start(){if(this.running)return;this.running=true;this.paused=false;this.stats=this.fresh();this.last=this.scheduler.now();this.schedule();}
  schedule(){if(!this.running||this.paused||this.frame!==null)return;this.frame=this.scheduler.request(now=>{this.frame=null;if(!this.running||this.paused)return;const raw=Math.max(0,(now-this.last)/1000);this.last=now;const stats=this.stats;const begin=performance.now();stats.elapsed+=raw;this.update(Math.min(.05,raw),stats.elapsed);if(this.stats!==stats)return;stats.frames++;stats.fps=stats.elapsed>0?stats.frames/stats.elapsed:0;stats.averageUpdateMs+=(performance.now()-begin-stats.averageUpdateMs)/stats.frames;this.schedule();});}
  pause(){if(!this.running||this.paused)return;this.paused=true;if(this.frame!==null)this.scheduler.cancel(this.frame);this.frame=null;}
  resume(){if(!this.running||!this.paused)return;this.paused=false;this.last=this.scheduler.now();this.schedule();}
  stop(){this.running=false;this.paused=false;if(this.frame!==null)this.scheduler.cancel(this.frame);this.frame=null;}
}

const fxClamp=(v,min,max)=>Math.max(min,Math.min(max,v));
const fxNumber=(v,f,min,max)=>fxClamp(Number.isFinite(v)?v:f,min,max);
const fxColor=(v,f='#a78bfa')=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v)?v:f;
const blankFrame=()=>({x:0,y:0,rx:0,ry:0,glow:0,glowColor:'#a78bfa',shine:0,hx:50,hy:50,particles:[]});
/** Effects contribute to a fresh frame; only the renderer writes to the DOM. */
class HoverEffect {
  name='hover';
  constructor({amplitude=4,frequency=.55,direction='vertical'}={}){this.wave=new Oscillator({amplitude:fxNumber(amplitude,4,0,40),frequency:fxNumber(frequency,.55,0,3)});this.direction=direction==='horizontal'?'horizontal':'vertical';}
  update({elapsed,reduced},frame){if(!reduced)frame[this.direction==='horizontal'?'x':'y']+=this.wave.sample(elapsed);}
}
class GlowEffect {
  name='glow';
  constructor({color='#a78bfa',intensity=.65,pulse=true,frequency=.35}={}){this.color=fxColor(color);this.intensity=fxNumber(intensity,.65,0,1);this.pulse=!!pulse;this.wave=new Oscillator({amplitude:.2,frequency:fxNumber(frequency,.35,0,3)});}
  update({elapsed,reduced},frame){frame.glowColor=this.color;frame.glow=this.intensity*(this.pulse&&!reduced?.8+this.wave.sample(elapsed):1);}
}
class TiltEffect {
  name='tilt';
  constructor({stiffness=120,damping=18,maxX=10,maxY=12}={}){const options={stiffness:fxNumber(stiffness,120,1,400),damping:fxNumber(damping,18,1,60)};this.x=new Spring(0,options);this.y=new Spring(0,options);this.maxX=fxNumber(maxX,10,0,45);this.maxY=fxNumber(maxY,12,0,45);}
  update({dt,pointer,reduced},frame){if(reduced)return;this.x.target=(.5-pointer.y)*2*this.maxX;this.y.target=(pointer.x-.5)*2*this.maxY;frame.rx+=this.x.step(dt);frame.ry+=this.y.step(dt);}
  reset(){this.x.reset();this.y.reset();}
}
class HolographicEffect {
  name='holographic';
  constructor({intensity=.8}={}){this.intensity=fxNumber(intensity,.8,0,1);}
  update({pointer,reduced},frame){frame.shine=this.intensity;frame.hx=reduced?50:pointer.x*100;frame.hy=reduced?50:pointer.y*100;}
}
class ParticleEffect {
  name='particles';
  constructor({count=14,color='#a78bfa',speed=.35,radius=1}={}){this.count=Math.round(fxNumber(count,14,0,40));this.color=fxColor(color);this.speed=fxNumber(speed,.35,0,2);this.radius=fxNumber(radius,1,.5,1.5);this.reset();}
  reset(){this.bodies=Array.from({length:this.count},(_,i)=>{const a=i*2*Math.PI/this.count;return{x:Math.cos(a)*55*this.radius,y:Math.sin(a)*65*this.radius,vx:0,vy:0,phase:a};});}
  update({dt,elapsed,reduced},frame){if(reduced)return;for(const p of this.bodies){const a=p.phase+elapsed*this.speed;const tx=Math.cos(a)*55*this.radius,ty=Math.sin(a)*65*this.radius;for(let rem=dt;rem>0;){const h=Math.min(rem,1/120);p.vx+=(45*(tx-p.x)-12*p.vx)*h;p.vy+=(45*(ty-p.y)-12*p.vy)*h;integrateBody(p,h);rem-=h;}frame.particles.push({x:50+p.x,y:50+p.y,color:this.color,opacity:.35+.55*(.5+.5*Math.sin(elapsed*2+p.phase))});}}
}
/** Generic DOM renderer; pack mode preserves its existing flip/tilt layers. */
function createFXRenderer(element,pack=false){
  const style=element.style, saved=new Map();
  const set=(key,val)=>{if(!saved.has(key))saved.set(key,[style.getPropertyValue(key),style.getPropertyPriority(key)]);style.setProperty(key,val);};
  const base=style.transform;let layer=null,glow=null,holo=null,dots=[];
  function ensure(){if(layer)return;const doc=element.ownerDocument;layer=doc.createElement('div');layer.setAttribute('aria-hidden','true');layer.dataset.paEffects='';Object.assign(layer.style,{position:'absolute',inset:'0',pointerEvents:'none',borderRadius:'inherit',zIndex:'4'});if(getComputedStyle(element).position==='static')set('position','relative');glow=doc.createElement('div');holo=doc.createElement('div');for(const child of [glow,holo]){Object.assign(child.style,{position:'absolute',inset:'0',borderRadius:'inherit',pointerEvents:'none'});layer.append(child);}element.append(layer);}
  return {render(f){
    if(pack){set('--float',`${f.y}px`);set('--pa-x',`${f.x}px`);set('--rx',`${f.rx}deg`);set('--ry',`${f.ry}deg`);set('--hx',`${f.hx}%`);set('--hy',`${f.hy}%`);set('--pa-shine',String(f.shine));}
    else{set('transform',`${base&&base!=='none'?base+' ':''}translate(${f.x}px,${f.y}px) perspective(800px) rotateX(${f.rx}deg) rotateY(${f.ry}deg)`);}
    if(f.glow||(!pack&&f.shine)||f.particles.length||layer){ensure();glow.style.boxShadow=f.glow?`0 0 ${12+f.glow*30}px ${f.glowColor}${Math.round(f.glow*210).toString(16).padStart(2,'0')}`:'none';glow.style.borderRadius='12px';holo.style.background=pack?'none':`radial-gradient(circle at ${f.hx}% ${f.hy}%,#fff9,transparent 45%),conic-gradient(from 35deg at ${f.hx}% ${f.hy}%,#d6a1fb33,#80d3e94a,#ffdc8133,#e8a5e844,#d6a1fb33)`;holo.style.mixBlendMode='screen';holo.style.opacity=pack?'0':String(f.shine);
      while(dots.length<f.particles.length){const dot=element.ownerDocument.createElement('span');Object.assign(dot.style,{position:'absolute',width:'4px',height:'4px',borderRadius:'50%',transform:'translate(-50%,-50%)'});layer.append(dot);dots.push(dot);}while(dots.length>f.particles.length)dots.pop().remove();f.particles.forEach((p,i)=>Object.assign(dots[i].style,{left:`${p.x}%`,top:`${p.y}%`,background:p.color,boxShadow:`0 0 7px ${p.color}`,opacity:String(p.opacity)}));}
  },clear(){layer?.remove();layer=glow=holo=null;dots=[];for(const [key,[value,priority]] of saved){if(value)style.setProperty(key,value,priority);else style.removeProperty(key);}saved.clear();}};
}
/** One logical loop per manager, multiplexed by the shared frame scheduler. */
class EffectManager {
  constructor(element,{reducedMotion='auto',pack=false,autoPointer=true,pauseOffscreen=true}={}){if(!element?.style)throw new TypeError('EffectManager requires an HTML element');this.element=element;this.effects=new Map();this.pointer={x:.5,y:.5};this.active=false;this.destroyed=false;this.visible=true;this.renderer=createFXRenderer(element,pack);this.media=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;this.reducedMotion=reducedMotion;this.loop=new FrameLoop((dt,t)=>this.render(dt,t));this.listeners=new AbortController();const signal=this.listeners.signal;
    if(autoPointer){element.addEventListener('pointermove',e=>this.point(e),{signal});element.addEventListener('pointerdown',e=>{if(e.button===0){element.setPointerCapture?.(e.pointerId);this.point(e);}},{signal});for(const name of ['pointerleave','pointerup','pointercancel','lostpointercapture'])element.addEventListener(name,()=>this.center(),{signal});}
    if(reducedMotion==='auto')this.media?.addEventListener('change',()=>this.sync(),{signal});if(pauseOffscreen&&typeof IntersectionObserver==='function'){this.observer=new IntersectionObserver(entries=>{if(this.destroyed)return;this.visible=entries.at(-1).isIntersecting;this.sync();});this.observer.observe(element);}}
  get reduced(){return this.reducedMotion==='auto'?!!this.media?.matches:!!this.reducedMotion;}
  get names(){return [...this.effects.keys()];}
  use(effect){if(this.destroyed)throw new Error('EffectManager destroyed');if(!effect||typeof effect.name!=='string'||!effect.name||typeof effect.update!=='function')throw new TypeError('Effect requires name and update');const old=this.effects.get(effect.name);if(old===effect)return this;old?.destroy?.();this.effects.set(effect.name,effect);effect.reset?.();this.sync();return this;}
  remove(name){const effect=this.effects.get(name);if(effect){this.effects.delete(name);effect.destroy?.();this.sync();}return this;}
  setPointer(x,y){this.pointer={x:fxNumber(x,.5,0,1),y:fxNumber(y,.5,0,1)};if(this.active&&this.visible&&!this.loop.running)this.render(0,0);}
  point(e){const b=this.element.getBoundingClientRect();if(b.width&&b.height)this.setPointer((e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height);}
  center(){this.setPointer(.5,.5);}
  render(dt,elapsed){const frame=blankFrame(),context={dt,elapsed,pointer:{...this.pointer},reduced:this.reduced};for(const effect of this.effects.values())effect.update(context,frame);this.renderer.render(frame);return frame;}
  sync(){if(!this.active||this.destroyed)return;if(!this.effects.size){this.loop.stop();this.renderer.clear();return;}if(this.reduced){this.loop.stop();this.render(0,0);}else if(!this.visible){this.loop.pause();}else if(!this.loop.running){this.render(0,0);this.loop.start();}else{this.loop.resume();this.render(0,this.loop.stats.elapsed);}}
  start(){if(this.destroyed)return this;this.active=true;this.sync();return this;}
  stop(){this.active=false;this.loop.stop();this.renderer.clear();return this;}
  reset(){this.stop();this.pointer={x:.5,y:.5};for(const effect of this.effects.values())effect.reset?.();return this;}
  destroy(){if(this.destroyed)return;this.stop();this.observer?.disconnect();this.listeners.abort();for(const effect of this.effects.values())effect.destroy?.();this.effects.clear();this.destroyed=true;}
}

/** Artistic material presets, not measured physical constants. */
const presets = {
  foil: {resistance:1, flexibility:1, reflectivity:1, roughness:1, audio:{highpass:420,lowpass:7500,brightness:1800,texture:.55}},
  paper: {resistance:1.2, flexibility:.7, reflectivity:.12, roughness:1.4, audio:{highpass:220,lowpass:3700,brightness:1000,texture:.7}},
  plastic: {resistance:1.4, flexibility:1.35, reflectivity:.65, roughness:.55, audio:{highpass:600,lowpass:8200,brightness:2200,texture:.4}},
  cardboard: {resistance:1.8, flexibility:.35, reflectivity:.05, roughness:1.7, audio:{highpass:160,lowpass:2500,brightness:650,texture:.8}}
};
const materialPresets = Object.freeze(Object.fromEntries(Object.entries(presets).map(([name,p])=>[name,Object.freeze({...p,audio:Object.freeze(p.audio)})])));
const bounded=(value,min,max,name)=>{if(!Number.isFinite(value)||value<min||value>max)throw new RangeError(`${name} must be between ${min} and ${max}`);return value;};
function resolveMaterial(input='foil') {
  const options=typeof input==='string'?{preset:input}:input;
  if(!options||typeof options!=='object')throw new TypeError('Invalid material');
  const preset=options.preset??'foil';
  if(!Object.hasOwn(materialPresets,preset))throw new RangeError('Unknown material preset');
  const base=materialPresets[preset], p={...base,...options,preset,audio:{...base.audio,...options.audio}};
  for(const [key,min,max] of [['resistance',1,3],['flexibility',0,1.5],['reflectivity',0,1],['roughness',0,2]])bounded(p[key],min,max,key);
  for(const [key,min,max] of [['highpass',60,1800],['lowpass',2000,12000],['brightness',0,4000],['texture',0,1]])bounded(p.audio[key],min,max,key);
  return p;
}
/** Add normalized traversal distance; legacy foil tears immediately on contact. */
function tearMaterial(torn,effort,a,b,left,right,resistance=1) {
  if(!torn.length||a===b)return 0;
  const width=(right-left)/torn.length, start=Math.max(left,Math.min(a,b)), end=Math.min(right,Math.max(a,b));
  if(end<=start)return 0;
  let count=0;
  for(let i=Math.max(0,Math.floor((start-left)/width));i<Math.min(torn.length,Math.ceil((end-left)/width));i++){
    if(torn[i])continue;
    const overlap=Math.max(0,Math.min(end,left+(i+1)*width)-Math.max(start,left+i*width));
    if(overlap<=0)continue;
    effort[i]+=overlap/width;
    if(resistance===1||effort[i]+1e-8>=resistance){torn[i]=true;count++;}
  }
  return count;
}

/** Continuous, gesture-modulated noise. No DOM or runtime dependencies. */
const audioClamp=(v,min,max,fallback)=>Math.max(min,Math.min(max,Number.isFinite(v)?v:fallback));
/** Smoothly saturating speed response with bounded spectral brightness and a coverage-dependent tail. */
function tearSoundParameters({speed=0,newSegments=0,totalSegments=48}={},options={}) {
  const rate=audioClamp(speed,0,1e6,0), velocity=rate/(rate+420);
  const coverage=audioClamp(newSegments/Math.max(1,totalSegments),0,1,0);
  const level=audioClamp(options.volume,0,.5,.14)*(.22+.63*Math.sqrt(velocity)+.1*Math.sqrt(coverage));
  const hold=audioClamp(options.hold,.008,.15,.045)+.055*Math.sqrt(coverage)*velocity;
  const lowpass=audioClamp(options.lowpass,2000,12000,7500), brightness=audioClamp(options.brightness,0,4000,1800);
  return {level:newSegments>0?level:0,hold,cutoff:lowpass*(.73+.27*velocity)+brightness*velocity};
}
class TearAudio {
  constructor({enabled=false,volume=.14,hold=.045,attack=.003,release=.012,highpass=420,lowpass=7500,brightness=1800,texture=.55}={}) {
    this.enabled=!!enabled;this.volume=audioClamp(volume,0,.5,.14);this.hold=audioClamp(hold,.008,.15,.045);
    this.attack=audioClamp(attack,.001,.05,.003);this.release=audioClamp(release,.002,.1,.012);
    this.highpass=audioClamp(highpass,60,1800,420);this.lowpass=audioClamp(lowpass,2000,12000,7500);this.brightness=audioClamp(brightness,0,4000,1800);this.texture=audioClamp(texture,0,1,.55);
    this.context=null;this.source=null;this.grains=0;this.destroyed=false;this.lastParameters=null;this.lastError=null;this.unlockAttempt=0;
  }
  /** The current context state, or a diagnostic state when no context is available. */
  get status() {
    if(this.destroyed)return 'destroyed';
    if(!this.enabled)return 'disabled';
    if(this.lastError)return 'error';
    if(!(globalThis.AudioContext||globalThis.webkitAudioContext))return 'unsupported';
    return this.context?.state??'idle';
  }
  /** Call from a trusted input event. Never reject or bypass autoplay restrictions. */
  unlock() {
    if(!this.enabled||this.destroyed)return Promise.resolve(false);
    const attempt=++this.unlockAttempt;this.lastError=null;
    try {
      const Audio=globalThis.AudioContext||globalThis.webkitAudioContext;if(!Audio)return Promise.resolve(false);
      this.context??=new Audio({latencyHint:'interactive'});const a=this.context;
      if(!this.source) {
        const buffer=a.createBuffer(1,Math.ceil(a.sampleRate*3),a.sampleRate),d=buffer.getChannelData(0);
        let texture=1,target=1,next=0;const smoothing=1-Math.exp(-1/(a.sampleRate*.0015));
        for(let i=0;i<d.length;i++) {
          if(i>=next){target=1-this.texture*.65*Math.random();next=i+Math.round(a.sampleRate*(.002+Math.random()*.010));}
          texture+=(target-texture)*smoothing;
          d[i]=(Math.random()*2-1)*texture*Math.min(1,i/64,(d.length-1-i)/64);
        }
        this.source=a.createBufferSource();this.source.buffer=buffer;this.source.loop=true;
        this.high=a.createBiquadFilter();this.high.type='highpass';this.high.frequency.value=this.highpass;this.high.Q.value=.4;
        this.low=a.createBiquadFilter();this.low.type='lowpass';this.low.frequency.value=Math.min(this.lowpass,a.sampleRate*.45);this.low.Q.value=.4;
        this.gain=a.createGain();this.gain.gain.value=0;
        this.source.connect(this.high).connect(this.low).connect(this.gain).connect(a.destination);this.source.start();
      }
      if(a.state==='running')return Promise.resolve(true);
      // Invoke resume synchronously in the gesture handler, before any await.
      return a.resume().then(
        ()=>this.context===a&&!this.destroyed&&this.enabled&&a.state==='running',
        error=>{if(this.context===a&&!this.destroyed&&attempt===this.unlockAttempt)this.lastError=String(error);return false;}
      );
    }catch(error){
      // A failed graph must not be reused. A later gesture can try again.
      this.lastError=String(error);this.disposeGraph();return Promise.resolve(false);
    }
  }
  disposeGraph(){
    const context=this.context;
    try{this.source?.stop();}catch{}
    for(const node of [this.source,this.high,this.low,this.gain]){try{node?.disconnect();}catch{}}
    this.context=null;this.source=this.high=this.low=this.gain=null;
    try{context?.close().catch(()=>{});}catch{}
  }
  holdParam(param,t) {
    if(typeof param.cancelAndHoldAtTime==='function')param.cancelAndHoldAtTime(t);
    else {const value=param.value;param.cancelScheduledValues(t);param.setValueAtTime(value,t);}
  }
  update(input={}) {if(!(input.newSegments>0))return false;return this.modulate(input);}
  modulate(input,overrideHold) {
    const a=this.context;if(!this.enabled||!this.source||!a||a.state!=='running')return false;
    const p=tearSoundParameters(input,this);const t=a.currentTime,g=this.gain.gain;
    this.holdParam(g,t);g.setTargetAtTime(p.level,t,this.attack);g.setTargetAtTime(0,t+(overrideHold??p.hold),this.release);
    const cutoff=this.low.frequency;this.holdParam(cutoff,t);cutoff.setTargetAtTime(Math.min(a.sampleRate*.45,p.cutoff),t,.012);
    this.lastParameters=p;this.grains++;return true;
  }
  grain(speed=120,segments=1){return this.modulate({speed,newSegments:segments},.12);}
  stop(){if(!this.gain||!this.context)return;const t=this.context.currentTime,g=this.gain.gain;this.holdParam(g,t);g.setTargetAtTime(0,t,this.release);}
  setEnabled(value){this.enabled=!!value;if(!this.enabled)this.stop();}
  destroy(){if(this.destroyed)return;try{this.setEnabled(false);}catch(error){this.lastError=String(error);}finally{this.destroyed=true;this.disposeGraph();}}
}

/** Renderer-independent timeline. All times are milliseconds. Tracks should be pure render callbacks. */
const Easing = Object.freeze({
  linear:t=>t, easeInQuad:t=>t*t, easeOutQuad:t=>t*(2-t),
  easeInOutCubic:t=>t<.5?4*t*t*t:1-Math.pow(-2*t+2,3)/2,
  easeOutCubic:t=>1-Math.pow(1-t,3)
});
class Timeline {
  constructor({reducedMotion=false,clock}={}) {
    this.reducedMotion=reducedMotion;this.clock=clock??getFrameScheduler();
    this.tracks=[];this.duration=0;this.elapsed=0;this.state='idle';this.frame=null;this.run=null;
  }
  add(update,{at=this.duration,duration=0,easing='linear'}={}) {
    if(this.run)throw Error('Cannot edit an active timeline');
    if(typeof update!=='function'||![at,duration,at+duration].every(v=>Number.isFinite(v)&&v>=0))throw new TypeError('Invalid timeline track');
    const ease=typeof easing==='function'?easing:Easing[easing];if(typeof ease!=='function')throw new TypeError('Unknown easing');
    this.tracks.push({update,at,duration,ease,order:this.tracks.length});this.duration=Math.max(this.duration,at+duration);return this;
  }
  cue(callback,{at=this.duration}={}) {return this.add(()=>callback(),{at});}
  play(){
    if(this.run)return this.run.promise;
    const run={finished:new Set(),tracks:[...this.tracks].sort((a,b)=>a.at-b.at||a.order-b.order)};
    run.promise=new Promise((resolve,reject)=>Object.assign(run,{resolve,reject}));this.run=run;this.state='playing';this.elapsed=0;this.anchor=this.clock.now();
    this._render(run,this.reducedMotion?this.duration:0);if(this.run===run&&this.state==='playing')this._schedule(run);return run.promise;
  }
  _schedule(run){this.frame=this.clock.request(now=>{this.frame=null;if(this.run!==run||this.state!=='playing')return;this._render(run,Math.min(this.duration,Math.max(this.elapsed,now-this.anchor)));if(this.run===run&&this.state==='playing')this._schedule(run);});}
  _render(run,time){
    this.elapsed=time;
    try{
      for(const track of run.tracks){if(this.run!==run||this.state!=='playing')return;if(time<track.at||run.finished.has(track))continue;
        const progress=track.duration===0?1:Math.min(1,(time-track.at)/track.duration);
        if(progress===1)run.finished.add(track);
        track.update(track.ease(progress),{progress,elapsed:time,duration:track.duration});
      }
      if(this.run===run&&this.state==='playing'&&time>=this.duration)this._finish('completed');
    }catch(error){if(this.run===run)this._finish('failed',error);}
  }
  pause(){if(this.state!=='playing')return false;this.state='paused';if(this.frame!==null)this.clock.cancel(this.frame);this.frame=null;return true;}
  resume(){if(this.state!=='paused')return false;this.state='playing';this.anchor=this.clock.now()-this.elapsed;this._schedule(this.run);return true;}
  cancel(){if(!this.run)return false;this._finish('cancelled');return true;}
  _finish(status,error){const run=this.run;this.run=null;if(this.frame!==null)this.clock.cancel(this.frame);this.frame=null;this.state=status;if(error)run.reject(error);else run.resolve({status,elapsed:this.elapsed});}
}

/** Presentation strategies return normalized offsets and angles for thumbnail cards. */
const presentationLayouts=Object.freeze(['showcase','stack','fan','grid']);
function cardPositions(layout,count){
  if(!presentationLayouts.includes(layout)||!Number.isInteger(count)||count<0)throw new RangeError('Invalid card presentation');
  return Array.from({length:count},(_,i)=>{const t=count===1?0:(i/(count-1)-.5)*2;
    if(layout==='fan')return {x:t*104,y:Math.abs(t)*16,angle:t*24};
    if(layout==='stack')return {x:t*90,y:t*8,angle:t*3};
    return {x:0,y:0,angle:0};});
}
/** All layouts are secondary selectors; the active card stays in the main inspection stage. */
class CardPresentation {
  constructor(root,cards,onSelect,{layout='showcase',reducedMotion=false}={}){
    this.root=root;this.cards=cards;this.onSelect=onSelect;this.reducedMotion=reducedMotion;this.index=0;this.visible=false;this.buttons=[];
    this.listener=e=>{const button=e.target.closest('button[data-card-index]');if(button&&root.contains(button))onSelect(Number(button.dataset.cardIndex));};
    root.addEventListener('click',this.listener);this.setLayout(layout);
  }
  setLayout(layout){if(!presentationLayouts.includes(layout))throw new RangeError('Unknown presentation layout');this.layout=layout;this.render();return this;}
  render(){this.root.replaceChildren();this.buttons=[];this.root.dataset.layout=this.layout;this.root.hidden=!this.visible||this.layout==='showcase'||this.cards.length<2;if(this.root.hidden)return;
    // Large packs use a grid instead of unreadably overlapping cards.
    const effective=this.cards.length>7?'grid':this.layout;this.root.dataset.layout=effective;
    for(const [i,position] of cardPositions(effective,this.cards.length).entries()){
      const card=this.cards[i],button=document.createElement('button');button.type='button';button.className='pa-layout-card';button.dataset.cardIndex=String(i);button.setAttribute('aria-label',card.name);button.title=card.name;
      button.style.setProperty('--layout-x',position.x+'px');button.style.setProperty('--layout-y',position.y+'px');button.style.setProperty('--layout-angle',position.angle+'deg');button.style.zIndex=String(i+1);
      if(card.image){const img=document.createElement('img');img.src=card.image;img.alt='';button.append(img);}else{const symbol=document.createElement('span');symbol.textContent=card.symbol??'✦';button.append(symbol);}
      const label=document.createElement('span');label.className='pa-layout-label';label.textContent=card.name;button.append(label);this.root.append(button);this.buttons.push(button);
    }this.select(this.index);
  }
  select(index){this.index=index;this.buttons.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===index)));}
  show(index=0){this.visible=true;this.index=index;this.render();if(!this.reducedMotion)for(const [i,b] of this.buttons.entries())b.animate([{opacity:0},{opacity:1}],{duration:220,delay:this.layout==='grid'?0:i*55,fill:'backwards'});}
  hide(){this.visible=false;this.render();}
  destroy(){this.root.removeEventListener('click',this.listener);this.hide();}
}

/* PackAnimator 0.1.0-alpha.1 — framework-independent animation controller. */
let instanceCount = 0;
class PackAnimator extends EventTarget {
  constructor(root, options = {}) {
    super();
    this.root = typeof root === 'string' ? document.querySelector(root) : root;
    if (!this.root) throw new Error('PackAnimator: root not found');
    this.options = { tearThreshold: .93, tearSegments: 48, glowEnabled: true, persistentTearing: true, bidirectionalTearing: true, reducedMotion: 'auto', ...options };
    if (!Number.isInteger(this.options.tearSegments) || this.options.tearSegments < 8 || this.options.tearSegments > 200) throw new RangeError('tearSegments must be 8–200');
    if (!(this.options.tearThreshold > 0 && this.options.tearThreshold <= 1)) throw new RangeError('tearThreshold must be in (0,1]');
    this.options.theme = { wrapperImage: null, cardBackImage: null, foilColor: '#8b5cf6', cardWidth: 180, cardHeight: 260, ...options.theme };
    this.options.effects = { glow: this.options.glowEnabled, debris: true, holographic: true, sound: false, hover: true, ...options.effects };
    this.cards = (options.cards ?? [{id:'RL-001',name:'Phoenix Dragon',symbol:'🐉'}]).map(card => ({...card}));
    if (!this.cards.length || this.cards.some(c => typeof c.id !== 'string' || typeof c.name !== 'string')) throw new TypeError('cards must be a nonempty array of records with string id and name');
    const {cardWidth:w,cardHeight:h} = this.options.theme;
    if (![w,h].every(v=>Number.isFinite(v)&&v>0)) throw new RangeError('Card dimensions must be positive numbers');
    // Namespaced SVG IDs permit several packs on the same page.
    const prefix = `pa-${++instanceCount}-`;
    const ids = new Map([...this.root.querySelectorAll('svg [id]')].map(el => [el.id,prefix+el.id]));
    for(const el of this.root.querySelectorAll('svg *')) {
      for(const attr of [...el.attributes]) {
        if(attr.name==='id' && ids.has(attr.value)) el.id=ids.get(attr.value);
        else if(attr.value.includes('url(#')) el.setAttribute(attr.name,attr.value.replace(/url\(#([^)]*)\)/g,(_,id)=>`url(#${ids.get(id)??id})`));
      }
    }
    this.$ = name => this.root.querySelector(`[data-part="${name}"]`);
    this.stage = this.$('stage'); this.svg = this.$('foil'); this.hit = this.$('hit');
    this.card = this.$('card'); this.status = this.$('status'); this.bar = this.$('bar');
    this.openButton = this.$('open'); this.resetButton = this.$('reset');
    this.L = 88; this.R = 292; this.Y = 126; this.N = this.options.tearSegments;
    this.material=resolveMaterial(options.material);
    this.torn = Array(this.N).fill(false);this.effort=Array(this.N).fill(0);
    this.jag = Array.from({length: this.N + 1}, (_, i) => 3.5 * Math.sin(i*2.37) + 2 * Math.sin(i*5.1));
    this.scheduler=getFrameScheduler(); this.listeners = new AbortController(); this.epoch = 0; this.frame = 0; this.particles = [];
    this.index=0;this.soundEnabled=!!this.options.effects.sound;
    this.tearAudio=new TearAudio({enabled:this.soundEnabled,...this.material.audio,...options.audio});this.tearAudio.setEnabled(this.soundEnabled);
    this.effectManager=new EffectManager(this.card,{pack:true,autoPointer:false,reducedMotion:this.options.reducedMotion,pauseOffscreen:this.options.pauseOffscreen!==false});
    this.hoverLoop=this.effectManager.loop; // compatible diagnostics alias
    const fx=options.visualEffects??{};
    if(this.options.effects.hover&&fx.hover!==false)this.use(new HoverEffect(fx.hover));
    if(this.options.effects.holographic){if(fx.tilt!==false)this.use(new TiltEffect(fx.tilt));if(fx.holographic!==false)this.use(new HolographicEffect(fx.holographic));}
    if(fx.glow)this.use(new GlowEffect(fx.glow));
    if(fx.particles)this.use(new ParticleEffect(fx.particles));
    this.presentationLayout=options.presentation??'showcase';
    if(!presentationLayouts.includes(this.presentationLayout))throw new RangeError('Unknown presentation layout');
    const layoutRoot=this.$('presentation')??document.createElement('div');
    if(!layoutRoot.parentNode){layoutRoot.className='pa-presentation';layoutRoot.dataset.part='presentation';this.$('gallery').after(layoutRoot);}
    this.presentation=new CardPresentation(layoutRoot,this.cards,i=>this.showCard(i),{layout:this.presentationLayout,reducedMotion:this.reduced});
    this.timeline=null;
    this.configure(); this.bind(); this.reset();
  }
  configure(){
    const t=this.options.theme, scale=Math.min(184/t.cardWidth,260/t.cardHeight);
    this.card.style.setProperty('--card-w',`${t.cardWidth*scale/380*100}%`);
    this.card.style.setProperty('--card-h',`${t.cardHeight*scale/420*100}%`);
    this.root.classList.remove('no-holo');
    this.card.style.setProperty('--pa-shine','0');
    this.root.classList.toggle('pa-reduced',this.reduced);
    const foil=this.$('foil');foil.classList.toggle('custom-art',!!t.wrapperImage);
    for(const image of foil.querySelectorAll('[data-part="wrapper-art"]')){
      if(t.wrapperImage){image.setAttribute('href',t.wrapperImage);image.removeAttribute('hidden');}else{image.removeAttribute('href');image.setAttribute('hidden','');}
    }
    const stops=foil.querySelectorAll('linearGradient:first-of-type stop');
    if(stops[1])stops[1].setAttribute('stop-color',t.foilColor);
    this.setImage(this.$('back-image'),t.cardBackImage,'Collectible card back');
    this.$('sound').checked=this.soundEnabled;
    const reflection=this.$('reflection');reflection.querySelectorAll('stop').forEach((stop,i)=>stop.setAttribute('stop-opacity',[.55,.17,0][i]*this.material.reflectivity));
  }
  setImage(el,source,alt){if(source){el.src=source;el.alt=alt;el.hidden=false;}else{el.removeAttribute('src');el.alt='';el.hidden=true;}}
  displayCard(){
    const card=this.cards[this.index];
    this.$('card-name').textContent=card.name;this.$('card-symbol').textContent=card.symbol??'✦';
    this.setImage(this.$('front-image'),card.image,card.name);
    this.$('counter').textContent=`${this.index+1} / ${this.cards.length}`;
    this.$('prev').disabled=this.index===0;this.$('next').disabled=this.index===this.cards.length-1;
    return card;
  }
  showCard(index){
    if(this.state!=='revealed'||!Number.isInteger(index)||index<0||index>=this.cards.length||index===this.index)return false;
    this.index=index;this.untilt();const card=this.displayCard();this.presentation.select(index);
    this.status.textContent=card.name;
    if(!this.reduced) this.card.animate([{opacity:.25},{opacity:1}],{duration:260});
    this.emit('cardchange',{cardId:card.id,index,count:this.cards.length});return true;
  }
  setLayout(layout){this.presentation.setLayout(layout);this.presentationLayout=layout;return this;}
  unlockAudio(){this.tearAudio.unlock();}
  on(type, callback) { this.addEventListener(type, callback); return () => this.removeEventListener(type, callback); }
  emit(type, detail = {}) { this.dispatchEvent(new CustomEvent(type, { detail: { state: this.state, progress: this.progress, ...detail } })); }
  get progress() { return this.torn.filter(Boolean).length / this.N; }
  get reduced() { return this.options.reducedMotion === 'auto' ? matchMedia('(prefers-reduced-motion: reduce)').matches : !!this.options.reducedMotion; }
  clamp(x, a, b) { return Math.max(a, Math.min(b, x)); }
  point(e) { const p = this.svg.createSVGPoint(); p.x=e.clientX; p.y=e.clientY; return p.matrixTransform(this.svg.getScreenCTM().inverse()); }
  bind() {
    const listen = (el, type, fn) => el.addEventListener(type, fn, {signal:this.listeners.signal});
    listen(this.hit, 'pointerdown', e => this.start(e));
    listen(this.hit, 'pointermove', e => this.move(e));
    for (const event of ['pointerup','pointercancel','lostpointercapture']) listen(this.hit,event,e=>this.end(e));
    listen(this.openButton,'click',()=>{this.unlockAudio();this.buttonOpening=true;this.reveal();});
    listen(this.$('prev'),'click',()=>this.showCard(this.index-1));
    listen(this.$('next'),'click',()=>this.showCard(this.index+1));
    listen(this.$('sound'),'change',e=>{this.soundEnabled=e.target.checked;this.tearAudio.setEnabled(this.soundEnabled);if(this.soundEnabled)this.unlockAudio();});
    listen(this.resetButton,'click',()=>this.reset());
    listen(this.card,'pointermove',e=>this.tilt(e));
    for (const event of ['pointerleave','pointerup','pointercancel','lostpointercapture']) listen(this.card,event,e=>{ if(e.pointerType !== 'mouse' || event==='pointerleave') this.untilt(); });
    listen(this.card,'pointerdown',e=>{if(this.state==='revealed'){this.card.setPointerCapture(e.pointerId);this.tilt(e);}});
    listen(this.stage,'contextmenu',e=>e.preventDefault());
  }
  start(e) {
    if (!['sealed','partial'].includes(this.state) || this.active !== null || e.button !== 0) return;
    e.preventDefault(); this.unlockAudio(); const p = this.point(e);
    this.active=e.pointerId; this.last=p; this.lastTime=e.timeStamp; this.state='tearing';
    this.hit.setPointerCapture(e.pointerId); this.root.classList.add('dragging');
    this.shine(p); this.status.textContent='Slide across the foil seam'; this.emit('tearstart');
  }
  move(e) {
    if(e.pointerId!==this.active || this.state!=='tearing') return;
    e.preventDefault(); const p=this.point(e); this.shine(p); const dt=Math.max(.008,(e.timeStamp-this.lastTime)/1000);this.lastTime=e.timeStamp;
    // A broad vertical corridor tolerates diagonal gestures, but no tearing occurs far away.
    if(Math.abs(p.y-this.Y)>100 || Math.abs(this.last.y-this.Y)>100){this.last=p;return;}
    const a=this.clamp(this.last.x,this.L,this.R), b=this.clamp(p.x,this.L,this.R);
    if((this.options.bidirectionalTearing || b>=a) && Math.abs(b-a)>.05){
      const newlyTorn=tearMaterial(this.torn,this.effort,a,b,this.L,this.R,this.material.resistance);
      this.tearAudio.update({newSegments:newlyTorn,speed:Math.abs(b-a)/dt,totalSegments:this.N});
      this.last=p;if(newlyTorn)this.render();this.status.textContent=`Torn ${Math.round(this.progress*100)}%`;
      this.emit('tearprogress',{newSegments:newlyTorn,speed:Math.abs(b-a)/dt});
      if(this.progress>=this.options.tearThreshold)this.reveal();
    } else if (Math.abs(b-a)>.05) this.last=p;
  }
  release() {
    const id=this.active;this.active=null;
    if(id!==null && this.hit.hasPointerCapture(id))this.hit.releasePointerCapture(id);
    this.root.classList.remove('dragging');this.$('glow').setAttribute('opacity','0');
  }
  end(e) {
    if(e.pointerId!==this.active)return;
    this.release();this.tearAudio.stop();
    if(!this.options.persistentTearing){this.torn.fill(false);this.effort.fill(0);}
    this.state=this.progress||this.effort.some(v=>v>0)?'partial':'sealed';this.render();
    this.status.textContent=this.state==='partial'?'Continue from any intact section':'Ready to tear';
    this.emit('tearend');
  }
  shine(p) {
    const x=this.clamp(p.x,this.L,this.R),y=this.clamp(p.y,this.Y-65,this.Y+65);
    const glow=this.$('glow');glow.setAttribute('cx',x);glow.setAttribute('cy',y);glow.setAttribute('opacity',this.options.effects.glow?'1':'0');
    this.$('reflection').setAttribute('cx',x);this.$('reflection').setAttribute('cy',y);
  }
  render() {
    const top=[],bottom=[],curl=[];let edge='',fold='';
    // Adjacent torn intervals define a raised, locally bent edge and a curled foil underside.
    for(let i=0;i<=this.N;i++){
      const x=this.L+(this.R-this.L)*i/this.N;
      const left=i>0&&this.torn[i-1],right=i<this.N&&this.torn[i];
      const cut=left||right;let neighbors=0;
      for(let j=Math.max(0,i-4);j<Math.min(this.N,i+4);j++)if(this.torn[j])neighbors++;
      const lift=cut?(6+neighbors*2.7)*this.material.flexibility:0, y=this.Y+(cut?this.jag[i]*this.material.roughness:0);
      top.push([x,y-lift]);bottom.push([x,y+(cut?3:0)]);curl.push([x,y-lift-(cut?(5+neighbors*.8)*this.material.flexibility:0)]);
      if(right){edge+=(left?'L':'M')+top[i].join(',')+' '; if(i+1<=this.N){/* end point appended next pass */}}
      if(left&&!right)edge+='L'+top[i].join(',')+' ';
    }
    const path=points=>points.map(p=>p.join(',')).join(' L');
    this.$('top-path').setAttribute('d',`M${this.L} 60 H${this.R} L${path([...top].reverse())} Z`);
    this.$('bottom-path').setAttribute('d',`M${path(bottom)} V350 H${this.L} Z`);
    // Separate ribbons for disconnected tears; do not draw folds across intact sections.
    for(let i=0;i<this.N;){if(!this.torn[i]){i++;continue;}let j=i;while(j<this.N&&this.torn[j])j++;fold+=`M${path(curl.slice(i,j+1))} L${path(top.slice(i,j+1).reverse())} Z `;i=j;}
    this.$('curl').setAttribute('d',fold);this.$('edge').setAttribute('d',edge);
    this.bar.style.width=`${Math.round(this.progress*100)}%`;this.$('meter').setAttribute('aria-valuenow',Math.round(this.progress*100));
  }
  async reveal() {
    if(['opening','revealed','destroyed'].includes(this.state))return;
    this.state='opening';const token=++this.epoch;this.release();this.torn.fill(true);this.render();
    this.openButton.disabled=this.resetButton.disabled=true;this.root.classList.add('opening');this.status.textContent='Removing foil…';this.emit('tearcomplete');
    if(token!==this.epoch||this.state!=='opening')return;
    // Button-based opening is the accessible alternative; gesture audio is not replayed at completion.
    if(this.buttonOpening){this.tearAudio.grain(350,5);this.buttonOpening=false;}
    if(!this.reduced&&this.options.effects.debris)this.spawn();
    if(token!==this.epoch||this.state!=='opening')return;
    const timeline=new Timeline({reducedMotion:this.reduced});this.timeline=timeline;
    timeline.cue(()=>{if(token!==this.epoch)return;this.svg.style.visibility='hidden';this.root.classList.add('flipped');this.status.textContent='Turning the card…';},{at:700});
    timeline.cue(()=>{if(token!==this.epoch)return;this.state='revealed';this.root.classList.add('revealed');this.effectManager.start();this.resetButton.disabled=false;
      const card=this.displayCard();this.$('gallery').hidden=this.cards.length<2;this.presentation.show(this.index);
      this.status.textContent=card.name+' — move your finger over the card';this.emit('reveal',{cardId:card.id,cardIds:this.cards.map(c=>c.id),count:this.cards.length});},{at:1480});
    await timeline.play();if(this.timeline===timeline)this.timeline=null;
  }
  spawn() {
    const layer=this.$('debris');const ns='http://www.w3.org/2000/svg';
    this.particles=Array.from({length:12},(_,i)=>{const el=document.createElementNS(ns,'path');const size=3+Math.random()*5;el.setAttribute('d',`M0 0 L${size} -2 L${size*.6} ${size} Z`);el.setAttribute('fill',i%2?'#d8c6f2':'#7752b0');layer.append(el);return{el,x:this.L+Math.random()*(this.R-this.L),y:this.Y,vx:(Math.random()-.5)*240,vy:-60-Math.random()*160,angle:0,spin:(Math.random()-.5)*600};});
    const start=this.scheduler.now();let last=start;
    const tick=now=>{const t=(now-start)/1000,dt=Math.min(.04,(now-last)/1000);last=now;
      for(const p of this.particles){integrateBody(p,dt,420);p.el.setAttribute('transform',`translate(${p.x} ${p.y}) rotate(${p.angle})`);p.el.setAttribute('opacity',Math.max(0,1-t/1.05));}
      if(t<1.05)this.frame=this.scheduler.request(tick);else this.clearParticles();};
    this.frame=this.scheduler.request(tick);
  }
  clearParticles(){this.scheduler.cancel(this.frame);this.frame=0;for(const p of this.particles)p.el.remove();this.particles=[];}
  use(effect){this.effectManager.use(effect);return this;}
  removeEffect(name){this.effectManager.remove(name);return this;}
  tilt(e){if(this.state==='revealed')this.effectManager.point(e);}
  untilt(){this.effectManager.center();}
  reset(){if(this.state==='destroyed')return;this.epoch++;this.timeline?.cancel();this.timeline=null;this.presentation.hide();this.release();this.tearAudio.stop();this.buttonOpening=false;this.effectManager.reset();this.clearParticles();this.state='sealed';this.index=0;this.displayCard();this.$('gallery').hidden=true;this.torn.fill(false);this.effort.fill(0);this.root.classList.remove('opening','flipped','revealed');this.svg.style.visibility='';this.untilt();this.$('reflection').setAttribute('cx','190');this.$('reflection').setAttribute('cy','155');this.openButton.disabled=this.resetButton.disabled=false;this.status.textContent='Ready to tear';this.render();this.emit('reset');}
  destroy(){this.reset();this.listeners.abort();this.effectManager.destroy();this.presentation.destroy();this.tearAudio.destroy();this.state='destroyed';}
}


const markup="<main data-component-root><div class=\"eyebrow\">PACKANIMATOR / ALPHA.1</div><h1>Collectible pack</h1><p>Swipe across the seam in either direction. Pause and resume whenever you like.</p>\n<div class=\"stage\" data-part=\"stage\">\n<div class=\"card\" data-part=\"card\"><div class=\"tilt\"><div class=\"inner\"><div class=\"face\"><img data-part=\"back-image\" hidden alt=\"\"><span style=\"font-size:42px;font-weight:900\">RL</span><small>COLLECTOR SERIES</small></div><div class=\"face front\"><img data-part=\"front-image\" hidden alt=\"\"><small>RL · 001</small><span class=\"art\" data-part=\"card-symbol\">🐉</span><strong data-part=\"card-name\">Phoenix Dragon</strong><small>FICTIONAL COLLECTIBLE</small></div></div></div></div>\n<svg class=\"foil\" data-part=\"foil\" viewBox=\"0 0 380 420\" aria-hidden=\"true\"><defs>\n<linearGradient id=\"foil-metal\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\".8\"><stop stop-color=\"#362254\"/><stop offset=\".23\" stop-color=\"#7252a8\"/><stop offset=\".42\" stop-color=\"#d1b7f2\"/><stop offset=\".50\" stop-color=\"#62418a\"/><stop offset=\".73\" stop-color=\"#a481d2\"/><stop offset=\"1\" stop-color=\"#31204e\"/></linearGradient>\n<linearGradient id=\"curl-metal\" x1=\"0\" y1=\"0\" x2=\"0\" y2=\"1\"><stop stop-color=\"#3a2858\"/><stop offset=\".45\" stop-color=\"#f2e9ff\"/><stop offset=\"1\" stop-color=\"#85749c\"/></linearGradient>\n<radialGradient id=\"foil-light\" data-part=\"reflection\" gradientUnits=\"userSpaceOnUse\" cx=\"190\" cy=\"155\" r=\"105\"><stop stop-color=\"#fff\" stop-opacity=\".55\"/><stop offset=\".4\" stop-color=\"#e5d6ff\" stop-opacity=\".17\"/><stop offset=\"1\" stop-color=\"#fff\" stop-opacity=\"0\"/></radialGradient>\n<radialGradient id=\"finger-light\"><stop stop-color=\"#fff\"/><stop offset=\".2\" stop-color=\"#e8d3ff\" stop-opacity=\".85\"/><stop offset=\"1\" stop-color=\"#b59afc\" stop-opacity=\"0\"/></radialGradient>\n<pattern id=\"foil-crimp\" width=\"5\" height=\"14\" patternUnits=\"userSpaceOnUse\"><path d=\"M1 0V14\" stroke=\"#fff\" opacity=\".35\"/></pattern>\n<clipPath id=\"clip-upper\"><path data-part=\"top-path\"/></clipPath><clipPath id=\"clip-lower\"><path data-part=\"bottom-path\"/></clipPath>\n</defs>\n<g data-part=\"upper\"><g clip-path=\"url(#clip-upper)\"><rect x=\"88\" y=\"60\" width=\"204\" height=\"290\" fill=\"url(#foil-metal)\" stroke=\"#d1b7f2\"/><rect x=\"88\" y=\"60\" width=\"204\" height=\"16\" fill=\"url(#foil-crimp)\"/><image data-part=\"wrapper-art\" x=\"88\" y=\"60\" width=\"204\" height=\"290\" preserveAspectRatio=\"none\" hidden/><rect x=\"88\" y=\"60\" width=\"204\" height=\"290\" fill=\"url(#foil-light)\"/></g><path data-part=\"curl\" fill=\"url(#curl-metal)\" stroke=\"#ddcbed\" stroke-width=\".7\"/><path data-part=\"edge\" stroke=\"#f7ecff\" stroke-width=\"1.3\" fill=\"none\"/></g>\n<g data-part=\"lower\" clip-path=\"url(#clip-lower)\"><rect x=\"88\" y=\"60\" width=\"204\" height=\"290\" fill=\"url(#foil-metal)\" stroke=\"#d1b7f2\"/><rect x=\"88\" y=\"334\" width=\"204\" height=\"16\" fill=\"url(#foil-crimp)\"/><image data-part=\"wrapper-art\" x=\"88\" y=\"60\" width=\"204\" height=\"290\" preserveAspectRatio=\"none\" hidden/><rect x=\"88\" y=\"60\" width=\"204\" height=\"290\" fill=\"url(#foil-light)\"/><g data-part=\"wrapper-brand\" fill=\"white\" text-anchor=\"middle\"><path d=\"M190 153l24 24-24 24-24-24z\" stroke=\"#f2e7ff\" fill=\"none\" stroke-width=\"2\"/><path d=\"M190 163l14 14-14 14-14-14z\" fill=\"#eee2ff\"/><text x=\"190\" y=\"233\" font-size=\"29\" font-weight=\"900\" letter-spacing=\"3\">RIPLAB</text><text x=\"190\" y=\"253\" font-size=\"9\" letter-spacing=\"2\">COLLECTOR SERIES</text><text x=\"190\" y=\"312\" font-size=\"9\" letter-spacing=\"1\">ONE COLLECTIBLE CARD</text></g></g>\n<path data-part=\"guide\" d=\"M88 126H292\" stroke=\"#e8ddff\" stroke-dasharray=\"4 5\" opacity=\".65\"/><circle data-part=\"glow\" r=\"35\" fill=\"url(#finger-light)\" opacity=\"0\"/><rect class=\"hit\" data-part=\"hit\" x=\"48\" y=\"60\" width=\"284\" height=\"155\" fill=\"transparent\"/>\n</svg><svg class=\"debris\" viewBox=\"0 0 380 420\" aria-hidden=\"true\"><g data-part=\"debris\"/></svg></div>\n<div class=\"status\" data-part=\"status\" role=\"status\">Ready to tear</div><div class=\"meter\" data-part=\"meter\" role=\"progressbar\" aria-label=\"Tear progress\" aria-valuemin=\"0\" aria-valuemax=\"100\" aria-valuenow=\"0\"><div data-part=\"bar\"></div></div>\n<button data-part=\"open\">Open without dragging</button><button class=\"secondary\" data-part=\"reset\">Reset</button><div class=\"gallery\" data-part=\"gallery\" hidden><button class=\"secondary\" data-part=\"prev\">Previous</button><span class=\"card-counter\" data-part=\"counter\" aria-live=\"polite\"></span><button data-part=\"next\">Next card</button></div><div class=\"pa-presentation\" data-part=\"presentation\" aria-label=\"Card collection\" hidden></div><label class=\"settings\"><input type=\"checkbox\" data-part=\"sound\"> Enable reactive tear sound</label><div class=\"foot\">ORIGINAL VECTOR ART · NO PURCHASES · NO RUNTIME DEPENDENCIES</div></main>";
const componentCSS="\n*{box-sizing:border-box}:host{margin:0;background:#0e101c;color:#eee;font:15px system-ui,sans-serif;overscroll-behavior-x:none}main{max-width:550px;margin:auto;padding:22px 16px;text-align:center}.eyebrow{color:#b4a2df;letter-spacing:3px;font-size:10px;font-weight:700}h1{font-size:26px;line-height:1.1;margin:10px 0}p{color:#c0b9d2;font-size:13px;line-height:1.5;margin:10px 0}.stage{width:min(100%,380px);aspect-ratio:380/420;margin:auto;position:relative;isolation:isolate;background:radial-gradient(ellipse,#2f2349 0%,#141525 61%,transparent 78%);touch-action:none;overscroll-behavior:contain;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}.stage svg{position:absolute;inset:0;width:100%;height:100%;overflow:hidden;touch-action:none}.foil{z-index:2;pointer-events:none}.hit{pointer-events:all;cursor:grab;touch-action:none}.dragging .hit{cursor:grabbing}.debris{z-index:3;pointer-events:none}.card{position:absolute;left:26%;top:19%;width:48%;height:62%;perspective:800px;pointer-events:none;touch-action:none;--rx:0deg;--ry:0deg;--hx:50%;--hy:50%}.tilt{position:absolute;inset:0;transform:rotateX(var(--rx)) rotateY(var(--ry));transform-style:preserve-3d;transition:none}.inner{position:absolute;inset:0;transform-style:preserve-3d;transition:transform .75s cubic-bezier(.25,.8,.25,1)}.face{position:absolute;inset:0;border:3px solid #aaa1e3;border-radius:12px;backface-visibility:hidden;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;overflow:hidden;background:repeating-linear-gradient(45deg,#24214e 0 12px,#333068 12px 24px);box-shadow:0 10px 24px #0007}.front{transform:rotateY(180deg);border-color:#e0c183;background:radial-gradient(ellipse at 50% 40%,#754cb1,#1c1838 75%)}.front:after{content:'';position:absolute;inset:0;pointer-events:none;background:radial-gradient(circle at var(--hx) var(--hy),#fff8,transparent 44%),conic-gradient(from 35deg at var(--hx) var(--hy),#d6a1fb33,#80d3e94a,#ffdc8133,#e8a5e844,#d6a1fb33);mix-blend-mode:screen;opacity:.8}.art{font-size:clamp(40px,13vw,75px);line-height:1.05}.front small{font-size:9px;letter-spacing:1.2px;color:#e9d7a4}.front strong{font-size:clamp(12px,3.4vw,16px)}.flipped .inner{transform:rotateY(180deg)}.revealed .card{pointer-events:auto;cursor:grab}.opening [data-part=\"upper\"]{animation:fly .68s ease-in forwards;transform-origin:190px 95px}.opening [data-part=\"lower\"]{animation:drop .68s ease-in forwards;transform-origin:190px 245px}.opening [data-part=\"guide\"],.opening [data-part=\"hit\"],.opening [data-part=\"glow\"]{visibility:hidden}.opening [data-part=\"hit\"]{pointer-events:none}@keyframes fly{0%{transform:rotate(0)}40%{transform:translate(20px,-30px) rotate(15deg) scaleY(.8)}100%{transform:translate(125px,-150px) rotate(70deg) scaleY(.55);opacity:0}}@keyframes drop{to{transform:translate(-35px,150px) rotate(-15deg);opacity:0}}.meter{height:6px;width:min(240px,85%);background:#292a3d;border-radius:9px;overflow:hidden;margin:12px auto 20px}.meter div{height:100%;background:#b5a1df;width:0;transition:width .12s}.status{min-height:24px;font-size:13px;color:#d1c4ed}button{font:inherit;font-size:13px;font-weight:700;border:1px solid transparent;border-radius:8px;padding:12px 17px;background:#b9a6e8;color:#1b152b;cursor:pointer;margin:4px;min-height:44px}button.secondary{background:#24263a;border-color:#414258;color:#e4e1ee}button:disabled{opacity:.4;cursor:default}button:focus-visible{outline:2px solid white;outline-offset:3px}.foot{margin-top:18px;font-size:10px;color:#9b96af;letter-spacing:1px}@media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:1ms!important;transition-duration:1ms!important}}\n\n/* Artwork, gallery and accessible control additions. */\n.stage{touch-action:none}.card{left:50%;top:48%;width:var(--card-w,48%);height:var(--card-h,62%);transform:translate(-50%,calc(-50% + var(--float,0px)))}.face img{position:absolute;inset:0;width:100%;height:100%;object-fit:fill;pointer-events:none}.face img[hidden]{display:none}.no-holo .front:after{display:none}.gallery{display:flex;justify-content:center;align-items:center;gap:8px;flex-wrap:wrap}.gallery[hidden]{display:none}.gallery button{min-width:95px}.card-counter{font-variant-numeric:tabular-nums;color:#d1c4ed;font-size:13px}.settings{display:flex;justify-content:center;align-items:center;gap:8px;margin:12px auto;font-size:13px;color:#d1c4ed}.settings input{width:20px;height:20px;accent-color:#b9a6e8}.pa-reduced *, .pa-reduced *:before,.pa-reduced *:after{animation-duration:1ms!important;transition-duration:1ms!important}.artwork-label{color:#c0b9d2;font-size:12px}.stage [data-part=wrapper-art]{pointer-events:none}.stage [data-part=wrapper-art][hidden]{display:none}.stage .custom-art [data-part=wrapper-brand]{display:none}.stage .custom-art [data-part=wrapper-art]{display:block}.stage .hit{touch-action:none}.stage .card{touch-action:none} @media(max-width:350px){main{padding:16px 8px}button{padding:10px 12px}}\n\n/* Composable revealed-card channels; wrapper glow is separate. */\n.card{transform:translate(calc(-50% + var(--pa-x,0px)),calc(-50% + var(--float,0px)))}.front:after{opacity:var(--pa-shine,0)}\n\n/* Secondary card presentations retain a single full-size inspection card. */\n.pa-presentation{position:relative;margin:14px auto;width:min(100%,310px);min-height:145px;isolation:isolate}.pa-presentation[hidden]{display:none}.pa-presentation .pa-layout-card{position:absolute;top:6px;left:50%;width:76px;height:108px;padding:0;margin:0;transform:translateX(-50%) translate(var(--layout-x),var(--layout-y)) rotate(var(--layout-angle));border:1px solid #b6a6df;background:#292343;color:#eee;border-radius:6px;box-shadow:0 5px 12px #0008;overflow:hidden}.pa-layout-card img{width:100%;height:100%;object-fit:contain;display:block}.pa-layout-card[aria-pressed=true]{outline:2px solid #e7c878;outline-offset:2px}.pa-layout-card:focus-visible{z-index:100!important;outline:3px solid white}.pa-layout-label{position:absolute;bottom:0;left:0;right:0;font-size:8px;background:#151020da;padding:3px;line-height:1.2}.pa-presentation[data-layout=grid]{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;min-height:0}.pa-presentation[data-layout=grid][hidden]{display:none}.pa-presentation[data-layout=grid] .pa-layout-card{position:relative;top:auto;left:auto;transform:none}.pa-presentation[data-layout=stack] .pa-layout-card{width:70px;height:102px}\n@media(max-width:340px){.pa-presentation:not([data-layout=grid]){transform:scale(.82);transform-origin:top center;margin-bottom:-18px}}\n\n:host{display:block;border-radius:16px;overflow:hidden;color:#eee}";

const packEventNames=['tearstart','tearprogress','tearend','tearcomplete','reveal','cardchange','reset'];
class RipPack extends HTMLElement {
  constructor(){super();this.attachShadow({mode:'open'});this._config=null;this.animator=null;}
  static get observedAttributes(){return ['wrapper','card-back','sound','heading','config'];}
  get config(){return this._config;}
  set config(value){this._config=value;if(this.isConnected)this.mount();}
  connectedCallback(){if(!this.animator)this.mount();}
  disconnectedCallback(){this.unmount();}
  attributeChangedCallback(){if(this.isConnected)this.mount();}
  unmount(){for(const off of this._off??[])off();this._off=[];this.animator?.destroy();this.animator=null;}
  mount(){this.unmount();const attr=this.getAttribute('config');const supplied=this._config??(attr?JSON.parse(attr):{});const options={...supplied,theme:{...supplied.theme},effects:{...supplied.effects}};if(this.hasAttribute('wrapper'))options.theme.wrapperImage=this.getAttribute('wrapper');if(this.hasAttribute('card-back'))options.theme.cardBackImage=this.getAttribute('card-back');if(this.hasAttribute('sound'))options.effects.sound=this.getAttribute('sound')!=='false';this.shadowRoot.innerHTML=`<style>${componentCSS}</style>${markup}`;const root=this.shadowRoot.querySelector('[data-component-root]');root.querySelector('h1').textContent=this.getAttribute('heading')||'Collectible pack';this.animator=new PackAnimator(root,options);this._off=packEventNames.map(type=>this.animator.on(type,e=>this.dispatchEvent(new CustomEvent(type,{detail:e.detail,bubbles:true,composed:true}))));}
  use(effect){if(!this.animator)throw new Error('Pack is not connected');this.animator.use(effect);return this;}
  removeEffect(name){this.animator?.removeEffect(name);return this;}
  reveal(){return this.animator?.reveal();}
  reset(){this.animator?.reset();}
  setLayout(layout){this.animator?.setLayout(layout);return this;}
  showCard(index){return this.animator?.showCard(index)??false;}
  get diagnostics(){return this.animator?{...this.animator.hoverLoop.stats,audioGrains:this.animator.tearAudio.grains}:null;}
  get state(){return this.animator?.state??'disconnected';}
  get progress(){return this.animator?.progress??0;}
}
function registerRipPack(){if(!customElements.get('rip-pack'))customElements.define('rip-pack',RipPack);return customElements.get('rip-pack');}

registerRipPack();
/** Bounded frame-interval statistics; missed slots are estimates, not compositor measurements. */
class FrameDiagnostics {
  constructor({capacity=600,refreshHz=60}={}){if(!Number.isInteger(capacity)||capacity<2||!Number.isFinite(refreshHz)||refreshHz<=0)throw new RangeError('Invalid diagnostics configuration');this.capacity=capacity;this.refreshHz=refreshHz;this.reset();}
  reset(){this.samples=[];this.gestures=[];this.last=null;}
  discontinuity(){this.last=null;}
  append(list,value){if(!Number.isFinite(value)||value<0)return;list.push(value);if(list.length>this.capacity)list.shift();}
  frame(timestamp){if(!Number.isFinite(timestamp))return;if(this.last!==null&&timestamp>this.last)this.append(this.samples,timestamp-this.last);this.last=timestamp;}
  gesture(ms){this.append(this.gestures,ms);}
  snapshot(){const intervals=this.samples,sorted=[...intervals].sort((a,b)=>a-b),g=[...this.gestures].sort((a,b)=>a-b),budget=1000/this.refreshHz;const q=(values,p)=>values.length?values[Math.max(0,Math.ceil(p*values.length)-1)]:null;const mean=intervals.length?intervals.reduce((a,b)=>a+b,0)/intervals.length:null;const bins=[0,0,0,0,0];let missed=0;for(const v of intervals){const ratio=v/budget;bins[ratio<=1.25?0:ratio<=2.25?1:ratio<=3.25?2:ratio<=4.25?3:4]++;missed+=Math.max(0,Math.round(ratio)-1);}return{count:intervals.length,meanMs:mean,fps:mean?1000/mean:null,p50Ms:q(sorted,.5),p95Ms:q(sorted,.95),maxMs:sorted.at(-1)??null,estimatedMissed:missed,histogram:bins,gestureCount:g.length,gestureP95Ms:q(g,.95)};}
}

export { PackAnimator, integrateBody, Spring, Oscillator, FrameLoop, TearAudio, tearSoundParameters, EffectManager, HoverEffect, GlowEffect, TiltEffect, HolographicEffect, ParticleEffect, Timeline, Easing, CardPresentation, cardPositions, presentationLayouts, materialPresets, resolveMaterial, tearMaterial, FrameScheduler, getFrameScheduler, FrameDiagnostics, RipPack, registerRipPack };
