import * as T from 'three/webgpu';
import {pass} from 'three/tsl';
import {bloom} from 'three/addons/tsl/display/BloomNode.js';
import {createWorld,alien,weapon,vec,glow} from './world';
import {Effects} from './effects';
import {settings,targets} from './settings';
import {ambience,sfx} from './sound';
export type Saved={version:1,x:number,z:number,yaw:number,pitch:number,health:number,ammo:number,enemies:number[][],barrels:boolean[],panes:boolean[],time:number,saved:string};
export type End='pause'|'dead'|'win';
export async function play(host:HTMLElement,onMenu:(reason:End)=>void,saved?:Saved){
 const renderer=new T.WebGPURenderer({antialias:true,alpha:false});await renderer.init();
 const q=targets[settings.preset],canvas=renderer.domElement;renderer.toneMapping=T.ACESFilmicToneMapping;renderer.toneMappingExposure=1.35;
 let ratio=Math.min(devicePixelRatio,q.scale);renderer.setPixelRatio(ratio);renderer.setSize(innerWidth,innerHeight);
 renderer.shadowMap.enabled=q.shadow>0;renderer.shadowMap.type=T.PCFShadowMap;
 host.innerHTML='';host.append(canvas);host.classList.add('active');host.classList.toggle('classic',settings.classic);
 const scene=new T.Scene();scene.background=new T.Color(0x263039);if(settings.fog)scene.fog=new T.FogExp2(0x27323a,.019);
 const camera=new T.PerspectiveCamera(73,innerWidth/innerHeight,.04,180);camera.rotation.order='YXZ';scene.add(camera);
 const hemi=new T.HemisphereLight(0xcaddef,0x89776a,1.3);scene.add(hemi);
 const moon=new T.DirectionalLight(0xc2d8fa,2.25);moon.position.set(-20,42,18);moon.castShadow=q.shadow>0;moon.shadow.mapSize.set(q.shadow,q.shadow);Object.assign(moon.shadow.camera,{left:-36,right:36,top:50,bottom:-50,near:.1,far:120});moon.shadow.normalBias=.04;scene.add(moon);
 const world=createWorld(scene,settings.reflections);const gun=weapon();camera.add(gun.g);gun.g.position.set(.27,-.23,-.52);
 const fill=new T.PointLight(0xffbf79,0,15);camera.add(fill);fill.position.set(.27,-.12,-.9);
 const fx=new Effects(scene,renderer,q.sparks),fire=vec(3.9,.95,7.8),carLight=new T.PointLight(0xff682e,65,21);carLight.position.copy(fire);scene.add(carLight);
 const flameMaterial=glow(0xff832c,2.5),flames=Array.from({length:10},(_,i)=>{const a=new T.Mesh(new T.IcosahedronGeometry(.23,1),flameMaterial);a.position.copy(fire).add(vec(Math.sin(i*31)*.62,0,Math.cos(i*13)*.37));scene.add(a);return a});
 const enemies=[[-2,11],[7,-6],[-8,-18],[6,-29],[19,2]].map(([x,z],i)=>{const a=alien();a.g.position.set(x,0,z);scene.add(a.g);a.g.traverse(m=>{if(m instanceof T.Mesh)m.castShadow=true});return {...a,hp:3,cool:2+i*.4,death:0}});
 const pipe=new T.RenderPipeline(renderer);const output=pass(scene,camera).getTextureNode();pipe.outputNode=q.shadow?output.add(bloom(output,.23,.35,1.3)):output;
 const hud=document.createElement('div');hud.className='hud';hud.innerHTML='<div class="objective"></div><button class="pausebtn" aria-label="Pause encounter">Ⅱ</button><div class="diagnostics"></div><div class="aim">+</div><div class="vitals"><small>HEALTH</small> <b></b></div><div class="ammo"><small>PISTOL</small> <b></b> <small>/ ∞</small></div><div class="touch"><div class="stick">MOVE</div><div><button data-touch="use">USE</button><button data-touch="fire">FIRE</button></div></div>';host.append(hud);
 const el=(s:string)=>hud.querySelector<HTMLElement>(s)!;
 let health=saved?.health??100,ammo=saved?.ammo??12,yaw=saved?.yaw??0,pitch=saved?.pitch??0,elapsed=saved?.time??0,jump=0,height=0,shot=0,reload=0,step=0,held=false,paused=false,dead=false,aimX=0,aimY=0,last=performance.now(),avg=.016,samples=0,padUse=false,padPause=false;
 camera.position.set(saved?.x??-1,1.68,saved?.z??32);
 if(saved){enemies.forEach((e,i)=>{const a=saved.enemies[i];if(a){e.hp=a[0];e.g.position.set(a[1],0,a[2]);e.g.visible=e.hp>0}});world.barrels.forEach((b,i)=>b.visible=saved.barrels[i]??true);world.panes.forEach((b,i)=>b.visible=saved.panes[i]??true)}
 const keys=new Set<string>(),ray=new T.Raycaster(),direction=vec(),projectiles:{mesh:T.Mesh;v:T.Vector3;life:number}[]=[],marks:T.Mesh[]=[];
 const tracer=new T.MeshBasicMaterial({color:0xff9b58}),bolt=new T.SphereGeometry(.09,6,6),markMat=new T.MeshBasicMaterial({color:0x15120f,side:T.DoubleSide,polygonOffset:true,polygonOffsetFactor:-2}),markGeo=new T.CircleGeometry(.075,8);
 const kills=()=>enemies.filter(e=>e.hp<=0).length;
 function hudUpdate(){el('.vitals b').textContent=String(Math.max(0,Math.ceil(health)));el('.ammo b').textContent=reload>0?'…':String(ammo).padStart(2,'0');el('.objective').textContent=kills()<5?'CLEAR THE BOULEVARD  ·  '+kills()+' / 5':'ACTIVATE THE BOX OFFICE SWITCH  ·  E'}
 function collide(x:number,z:number,r=.35){return Math.abs(x)>24||Math.abs(z)>47||world.walls.some(b=>Math.abs(x-b.x)<b.w/2+r&&Math.abs(z-b.z)<b.d/2+r)||world.panes.some(b=>b.visible&&Math.abs(x-b.position.x)<r+.05&&Math.abs(z-b.position.z)<1.2+r)}
 function move(p:T.Vector3,dx:number,dz:number){if(!collide(p.x+dx,p.z))p.x+=dx;if(!collide(p.x,p.z+dz))p.z+=dz}
 function end(reason:End){if(paused)return;paused=true;dead=reason!=='pause';held=false;keys.clear();aimX=aimY=0;document.exitPointerLock?.();ambience(false);onMenu(reason)}
 function loading(){if(!reload&&ammo<12){reload=1.05;sfx('reload');hudUpdate()}}
 function interact(){if(kills()===5&&camera.position.distanceTo(world.exit.position)<3.3)end('win')}
 function damage(e:typeof enemies[number],v:number){if(e.hp<=0)return;e.hp-=v;e.g.scale.y=.91;if(e.hp<=0){e.death=.65;sfx('hit');fx.smoke(e.g.position.clone().add(vec(0,1.4,0)))}}
 function shoot(){if(paused||shot>0||reload>0)return;if(!ammo){loading();return}ammo--;shot=.24;sfx('shot');camera.updateMatrixWorld();ray.setFromCamera(new T.Vector2(),camera);
 const targets:T.Object3D[]=[...world.barrels,...world.panes,...enemies.filter(e=>e.hp>0).map(e=>e.g),...scene.children.filter(o=>o instanceof T.Mesh&&o.receiveShadow)];const hit=ray.intersectObjects(targets.filter(x=>x.visible),true)[0];
 if(hit){const e=enemies.find(e=>e.g.getObjectById(hit.object.id));if(e){damage(e,1);fx.burst(hit.point,false)}else if(world.barrels.some(b=>b===hit.object)){hit.object.visible=false;sfx('boom',0,camera.position.distanceTo(hit.point));fx.burst(hit.point,true);enemies.filter(e=>e.g.position.distanceTo(hit.point)<9).forEach(e=>damage(e,4))}else if(world.panes.some(b=>b===hit.object)){hit.object.visible=false;sfx('glass');fx.burst(hit.point,false)}else if(hit.face){const m=new T.Mesh(markGeo,markMat);m.position.copy(hit.point);m.lookAt(hit.point.clone().add(hit.face.normal.clone().transformDirection(hit.object.matrixWorld)));m.translateZ(.008);scene.add(m);marks.push(m);if(marks.length>60)scene.remove(marks.shift()!);fx.burst(hit.point,false)}}
 hudUpdate()}
 function look(dx:number,dy:number){yaw-=dx*.002*settings.sensitivity;pitch=Math.max(-1.3,Math.min(1.3,pitch-dy*.002*settings.sensitivity))}
 const abort=new AbortController(),opt={signal:abort.signal};function pointer(){if(matchMedia('(pointer:fine)').matches){try{canvas.requestPointerLock()?.catch(()=>{})}catch{}}}
 window.addEventListener('keydown',e=>{if(paused)return;if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','Tab'].includes(e.code))e.preventDefault();keys.add(e.code);if(e.code==='Escape')end('pause');if(e.code==='KeyR')loading();if(e.code==='KeyE')interact();if(e.code==='Space'&&height<=.001)jump=5.1},opt);
 window.addEventListener('keyup',e=>keys.delete(e.code),opt);window.addEventListener('blur',()=>end('pause'),opt);
 window.addEventListener('mousemove',e=>{if(!paused&&(document.pointerLockElement===canvas||e.buttons===1))look(e.movementX,e.movementY)},opt);
 canvas.addEventListener('mousedown',e=>{if(e.button===0&&!paused){pointer();held=true;shoot()}},opt);window.addEventListener('mouseup',()=>held=false,opt);
 document.addEventListener('pointerlockchange',()=>{if(!document.pointerLockElement&&!paused)end('pause')},opt);
 let touchX=0,touchY=0;canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='touch'){canvas.setPointerCapture(e.pointerId);touchX=e.clientX;touchY=e.clientY}},opt);
 canvas.addEventListener('pointermove',e=>{if(e.pointerType==='touch'&&canvas.hasPointerCapture(e.pointerId)){look((e.clientX-touchX)*2,(e.clientY-touchY)*2);touchX=e.clientX;touchY=e.clientY}},opt);
 const stick=el('.stick');function stickMove(e:PointerEvent){const r=stick.getBoundingClientRect();aimX=T.MathUtils.clamp((e.clientX-r.left-r.width/2)/32,-1,1);aimY=T.MathUtils.clamp((r.top+r.height/2-e.clientY)/32,-1,1)}
 stick.onpointerdown=e=>{stick.setPointerCapture(e.pointerId);stickMove(e)};stick.onpointermove=e=>{if(stick.hasPointerCapture(e.pointerId))stickMove(e)};stick.onlostpointercapture=()=>{aimX=aimY=0};el('[data-touch=fire]').onpointerdown=e=>{el('[data-touch=fire]').setPointerCapture(e.pointerId);held=true;shoot()};el('[data-touch=fire]').onlostpointercapture=()=>held=false;el('[data-touch=use]').onclick=interact;el('.pausebtn').onclick=()=>end('pause');
 function resize(){camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight)}window.addEventListener('resize',resize,opt);
 function tick(dt:number){elapsed+=dt;shot=Math.max(0,shot-dt);if(reload>0){reload=Math.max(0,reload-dt);if(!reload){ammo=12;hudUpdate()}}
 const pad=navigator.getGamepads?.()[0];const axis=(i:number)=>Math.abs(pad?.axes[i]??0)>.16?pad!.axes[i]:0;
 let forward=Number(keys.has('KeyW')||keys.has('ArrowUp'))-Number(keys.has('KeyS')||keys.has('ArrowDown'))+aimY-axis(1),side=Number(keys.has('KeyD'))-Number(keys.has('KeyA'))+aimX+axis(0);const len=Math.max(1,Math.hypot(forward,side));forward/=len;side/=len;
 yaw+=(Number(keys.has('ArrowLeft'))-Number(keys.has('ArrowRight')))*dt*1.9;look(axis(2)*dt*1250,axis(3)*dt*1050);
 if(pad?.buttons[9]?.pressed&&!padPause)end('pause');padPause=!!pad?.buttons[9]?.pressed;if(pad?.buttons[0]?.pressed&&!padUse)interact();padUse=!!pad?.buttons[0]?.pressed;
 camera.rotation.set(pitch,yaw,0,'YXZ');const speed=(keys.has('ShiftLeft')?10:6.7)*dt;move(camera.position,(-Math.sin(yaw)*forward+Math.cos(yaw)*side)*speed,(-Math.cos(yaw)*forward-Math.sin(yaw)*side)*speed);
 height=Math.max(0,height+jump*dt);jump=height>0?jump-12*dt:0;const moving=Math.hypot(forward,side);step+=moving*dt*9;if(step>Math.PI){sfx('step');step-=Math.PI}camera.position.y=1.68+height+Math.sin(step*2)*.025*moving;
 if(held||pad?.buttons[7]?.pressed)shoot();gun.flash.visible=shot>.18;fill.intensity=gun.flash.visible?45:0;gun.g.rotation.x=shot*.97-(reload>0?.6*Math.sin(reload/1.05*Math.PI):0);gun.g.position.z=-.52+shot*.3;gun.g.position.x=.27+Math.cos(step)*.013*moving;gun.g.position.y=-.23+Math.sin(step)*.011*moving;
 for(const [i,e]of enemies.entries()){if(e.hp<=0){if(e.death>0){e.death-=dt;e.g.rotation.z=Math.min(1.48,e.g.rotation.z+dt*2.8);e.g.position.y=Math.max(-.51,e.g.position.y-dt)}continue}
 e.g.scale.y=Math.min(1,e.g.scale.y+dt);const dx=camera.position.x-e.g.position.x,dz=camera.position.z-e.g.position.z,dist=Math.hypot(dx,dz);if(dist>31)continue;e.g.rotation.y=Math.atan2(dx,dz);if(dist>5)move(e.g.position,dx/dist*dt*1.25,dz/dist*dt*1.25);e.legs.forEach((l,j)=>l.rotation.x=Math.sin(elapsed*6+i+j*Math.PI)*.41);e.cool-=dt;
 if(e.cool<0&&dist<24){e.cool=2.1+i*.24;const p=e.g.position.clone().add(vec(0,1.4,0)),b=new T.Mesh(bolt,tracer);b.position.copy(p);scene.add(b);projectiles.push({mesh:b,v:camera.position.clone().sub(p).normalize().multiplyScalar(9),life:2.8});sfx('hit',Math.sin(e.g.rotation.y-yaw),dist)}}
 for(let i=projectiles.length-1;i>=0;i--){const b=projectiles[i];b.life-=dt;b.mesh.position.addScaledVector(b.v,dt);if(b.mesh.position.distanceTo(camera.position)<.6){health-=7;b.life=0;hudUpdate();if(health<=0)end('dead')}if(b.life<=0||collide(b.mesh.position.x,b.mesh.position.z,.03)){scene.remove(b.mesh);projectiles.splice(i,1)}}
 flames.forEach((a,i)=>{const t=elapsed*8+i*12;a.scale.set(.7+Math.sin(t)*.18,1.9+Math.sin(t*1.3)*.65,.7);a.position.y=1.21+Math.sin(t*.7)*.23;a.rotation.y=t*.27});carLight.intensity=72+Math.sin(elapsed*16)*15;if(Math.floor(elapsed*9)!==Math.floor((elapsed-dt)*9))fx.smoke(fire);
 fx.update(dt);direction.set(0,0,-1).applyQuaternion(camera.quaternion)
 }
 hudUpdate();ambience(true);await renderer.compileAsync(scene,camera);
 renderer.setAnimationLoop(()=>{const now=performance.now(),raw=(now-last)/1000;last=now;if(paused)return;avg+=.035*(Math.min(.3,raw)-avg);if(++samples%120===0){const next=Math.max(.55,Math.min(q.scale,devicePixelRatio,ratio+(avg>.023?-.12:avg<.015?.055:0)));if(Math.abs(next-ratio)>.01){ratio=next;renderer.setPixelRatio(ratio)}}tick(Math.min(.05,raw));if(settings.diagnostics)el('.diagnostics').textContent=(renderer.backend as unknown as {isWebGPUBackend?:boolean}).isWebGPUBackend?'WebGPU':'WebGL 2';if(settings.diagnostics)el('.diagnostics').textContent+=' · '+Math.round(1/avg)+' FPS · '+(avg*1000).toFixed(1)+' ms · '+ratio.toFixed(2)+'×';pipe.render()});
 pointer();return {resume(){if(dead)return;paused=false;last=performance.now();ambience(true);pointer()},save():Saved{return{version:1,x:camera.position.x,z:camera.position.z,yaw,pitch,health,ammo,time:elapsed,saved:new Date().toISOString(),enemies:enemies.map(e=>[e.hp,e.g.position.x,e.g.position.z]),barrels:world.barrels.map(b=>b.visible),panes:world.panes.map(b=>b.visible)}},dispose(){paused=true;abort.abort();renderer.setAnimationLoop(null);ambience(false);const geos=new Set<T.BufferGeometry>(),mats=new Set<T.Material>(),textures=new Set<T.Texture>();scene.traverse(o=>{if(o instanceof T.Mesh){geos.add(o.geometry);for(const mat of [o.material].flat()){mats.add(mat);for(const v of Object.values(mat))if(v instanceof T.Texture)textures.add(v)}}});geos.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());textures.forEach(t=>t.dispose());pipe.dispose();renderer.dispose();host.innerHTML='';host.classList.remove('active')}}
}
