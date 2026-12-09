import {settings} from './settings';
let ctx:AudioContext|undefined,bus:GainNode|undefined,wind:AudioBufferSourceNode|undefined;
export function unlock(){if(!ctx){ctx=new AudioContext();bus=ctx.createGain();bus.connect(ctx.destination)}void ctx.resume();volume()}
export function volume(){if(ctx&&bus)bus.gain.setTargetAtTime(settings.audio?settings.volume:0,ctx.currentTime,.025)}
function noise(seconds:number){const a=ctx!,b=a.createBuffer(1,Math.ceil(a.sampleRate*seconds),a.sampleRate);const data=b.getChannelData(0);for(let i=0;i<data.length;i++)data[i]=Math.random()*2-1;const n=a.createBufferSource();n.buffer=b;return n}
export function ambience(on:boolean){if(wind){wind.stop();wind=undefined}if(!on||!ctx||!bus)return;wind=noise(2);wind.loop=true;const f=ctx.createBiquadFilter();f.type='lowpass';f.frequency.value=290;const g=ctx.createGain();g.gain.value=.055;wind.connect(f).connect(g).connect(bus);wind.start()}
export function sfx(kind:'shot'|'boom'|'step'|'ui'|'hit'|'glass'|'reload',pan=0,dist=0){if(!ctx||!bus||!settings.audio)return;const t=ctx.currentTime;
 const p=ctx.createStereoPanner();p.pan.value=Math.max(-1,Math.min(1,pan));p.connect(bus);const spec={shot:[.14,1550,.8],boom:[.88,880,1],step:[.07,310,.21],ui:[.045,750,.09],hit:[.13,400,.35],glass:[.44,4900,.39],reload:[.1,2400,.2]}[kind], [d,f,v]=spec;
 const n=noise(d),filter=ctx.createBiquadFilter(),g=ctx.createGain();filter.type=kind==='glass'?'highpass':'lowpass';filter.frequency.setValueAtTime(f,t);filter.frequency.exponentialRampToValueAtTime(Math.max(80,f*.18),t+d);g.gain.setValueAtTime(v/(1+.08*dist),t);g.gain.exponentialRampToValueAtTime(.0001,t+d);n.connect(filter).connect(g).connect(p);n.start();n.onended=()=>{n.disconnect();filter.disconnect();g.disconnect()};
 if(kind==='boom'||kind==='shot'||kind==='ui'){const o=ctx.createOscillator(),e=ctx.createGain();o.frequency.setValueAtTime(kind==='ui'?400:kind==='boom'?101:185,t);o.frequency.exponentialRampToValueAtTime(kind==='ui'?570:31,t+d);e.gain.setValueAtTime(v*.6/(1+.08*dist),t);e.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(e).connect(p);o.start();o.stop(t+d);o.onended=()=>{o.disconnect();e.disconnect()}}
}
