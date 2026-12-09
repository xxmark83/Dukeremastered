import * as T from 'three/webgpu';
import {reflector,texture,mix,vec2} from 'three/tsl';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
export const vec=(x=0,y=0,z=0)=>new T.Vector3(x,y,z);
export function seeded(seed:number){return ()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296}}
export type Bounds={x:number,z:number,w:number,d:number};
export function material(c:T.ColorRepresentation,metalness=.1,roughness=.65){return new T.MeshStandardMaterial({color:c,metalness,roughness})}
export function glow(c:T.ColorRepresentation,intensity=1){return new T.MeshStandardMaterial({color:c,emissive:c,emissiveIntensity:intensity,roughness:.36})}
const cube=new T.BoxGeometry(),ball=new T.SphereGeometry(1,12,10);
export function box(parent:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material){const m=new T.Mesh(cube,mat);m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m}
export function oval(parent:T.Object3D,x:number,y:number,z:number,w:number,h:number,d:number,mat:T.Material){const m=new T.Mesh(ball,mat);m.position.set(x,y,z);m.scale.set(w,h,d);parent.add(m);return m}
function surface(type:'street'|'brick'|'pavement'){
 const cv=document.createElement('canvas');cv.width=cv.height=256;const c=cv.getContext('2d')!,r=seeded(88);
 const img=c.createImageData(256,256);for(let i=0;i<img.data.length;i+=4){const x=(i/4)%256,y=Math.floor(i/1024);let n=type==='street'?35:type==='brick'?81:96;n+=(r()-.5)*(type==='street'?40:23)+Math.sin(y*.2+Math.cos(x*.17))*2;
 if(type==='brick'&&(y%16<2||(x+(Math.floor(y/16)%2)*23)%48<2))n*=.46;
 img.data.set([n*(type==='brick'?1.15:1),n,n*.93,255],i)}c.putImageData(img,0,0);
 for(let i=0;i<45;i++){let x=r()*256,y=r()*256;c.strokeStyle='#00000039';c.beginPath();c.moveTo(x,y);for(let j=0;j<4;j++){x+=r()*5-1;y+=r()*7;c.lineTo(x,y)}c.stroke()}
 const t=new T.CanvasTexture(cv);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=T.SRGBColorSpace;t.anisotropy=4;return t
}
function sign(text:string,bg:string,fg:string,w:number,h:number,vertical=false){
 const cv=document.createElement('canvas');cv.width=vertical?160:768;cv.height=vertical?900:160;const c=cv.getContext('2d')!;
 c.fillStyle=bg;c.fillRect(0,0,cv.width,cv.height);c.lineWidth=7;c.strokeStyle=fg;c.shadowColor=fg;c.shadowBlur=9;c.strokeRect(7,7,cv.width-14,cv.height-14);c.textAlign='center';c.textBaseline='middle';c.fillStyle=fg;
 c.font='900 '+(vertical?115:100)+'px "Barlow Condensed",sans-serif';
 if(vertical)[...text].forEach((a,i)=>c.fillText(a,cv.width/2,(i+.5)*cv.height/text.length));else c.fillText(text,cv.width/2,cv.height*.49,cv.width-36);
 const t=new T.CanvasTexture(cv);t.colorSpace=T.SRGBColorSpace;return new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshStandardMaterial({map:t,emissiveMap:t,emissive:0xffffff,emissiveIntensity:1.55,roughness:.4,side:T.DoubleSide}))
}
export function createWorld(scene:T.Scene,reflections:boolean){
 const staticRoot=new T.Group();scene.add(staticRoot);const r=seeded(349);
 const walls:Bounds[]=[], pavement=material(0x9ca5a5),metal=material(0x454954,.76,.35),black=material(0x141820),cream=material(0xb19479),gold=glow(0xffbb60,2.4),red=glow(0xf82e22,3),blue=glow(0x50cbd6,1.8);
 const point=(x:number,y:number,z:number,c:number,power:number,dist:number)=>{const a=new T.PointLight(c,power,dist,2);a.position.set(x,y,z);scene.add(a);return a};
 const solid=(x:number,y:number,z:number,w:number,h:number,d:number,m:T.Material)=>{walls.push({x,z,w,d});return box(staticRoot,x,y,z,w,h,d,m)};
 const lamp=(s:string,bg:string,fg:string,x:number,y:number,z:number,w:number,h:number,rot=0,v=false)=>{const a=sign(s,bg,fg,w,h,v);a.position.set(x,y,z);a.rotation.y=rot;staticRoot.add(a);return a};
 const asphalt=surface('street');asphalt.repeat.set(10,30);const ground=new T.MeshStandardNodeMaterial({map:asphalt,roughness:.27,metalness:.29});const plane=new T.Mesh(new T.PlaneGeometry(33,100),ground);plane.rotation.x=-Math.PI/2;plane.receiveShadow=true;scene.add(plane);
 if(reflections){const mirror=reflector({resolutionScale:.4,bounces:false});plane.add(mirror.target);mirror.uvNode=mirror.uvNode!.add(texture(asphalt).rg.mul(.009).sub(vec2(.001)));ground.colorNode=mix(texture(asphalt),mirror,.32)}
 pavement.map=surface('pavement');const brick=material(0xc3b4aa);brick.map=surface('brick');brick.map.repeat.set(3,3);
 box(staticRoot,0,-.35,0,100,.5,140,black);
 for(const side of [-1,1]){
 box(staticRoot,side*13,.08,0,5,.24,98,pavement);
 for(let i=0;i<9;i++){
 const z=42-i*10,h=8+r()*13,x=side*20;
 if(!(i===4&&side===1))solid(x,h/2,z,12,h,9.85,brick);
 if(i===4&&side===1)continue;
 for(let f=1;f<h/2.7;f++){
 box(staticRoot,side*13.9,f*2.7-1.25,z,.3,.2,9.9,cream);
 for(let j=0;j<4;j++){const wz=z-3.7+j*2.4;box(staticRoot,side*13.84,f*2.7,wz,.21,1.65,1.22,metal);box(staticRoot,side*13.69,f*2.7,wz,.06,1.38,1.03,r()>.7?gold:black);box(staticRoot,side*13.63,f*2.7,wz,.07,.07,1.02,metal)}}
 box(staticRoot,side*13.2,3.8,z,1.7,.3,9.9,metal);box(staticRoot,side*13.55,1.9,z,.65,3,7,black);
 if(i%3===0)lamp(side>0?'LIQUOR':'VACANCY','#251e25',side>0?'#ff7651':'#5ee1ed',side*13.1,4.7,z,6,1.25,-side*Math.PI/2);
 }
 for(let z=-36;z<=36;z+=18){box(staticRoot,side*10.4,3,z,.14,6,.14,metal);box(staticRoot,side*9.7,6,z,1.5,.15,.15,metal);box(staticRoot,side*9,5.93,z,.62,.12,.43,gold)}
 }
 for(let z=-46;z<47;z+=5){box(staticRoot,-.18,.012,z,.10,.01,2.6,cream);box(staticRoot,.18,.012,z,.10,.01,2.6,cream)}
 // Walk-in picture palace on the east sidewalk.
 solid(24,5,2,.6,10,10,brick);solid(19,5,-3,10,10,.5,brick);solid(19,5,7,10,10,.5,brick);
 box(staticRoot,19,4.5,2,11,.4,10,metal);box(staticRoot,19,.08,2,10,.2,10,pavement);box(staticRoot,17,9,2,6,8,10,brick);
 for(let z=-2;z<8;z+=3){box(staticRoot,14.2,1.7,z,.45,3.4,.4,cream);box(staticRoot,22.7,2.2,z,.2,1.9,1.4,red)}
 box(staticRoot,13.2,4.3,2,4,1.35,11,cream);lamp('MIDNIGHT SHOW','#e4ac68','#31241c',11.16,4.29,2,10.5,1.1,-Math.PI/2);
 lamp('HOLLYWOOD','#36261b','#ffca73',13.2,4.32,7.53,3.95,1.12);
 for(const y of [3.58,5.02,5.18]){box(staticRoot,13.1,y,2,4.4,.08,11.3,red);for(let i=0;i<26;i++)oval(staticRoot,10.94,y-.09,-3.3+i*.42,.068,.07,.07,gold)}
 box(staticRoot,13.2,9,5,1.9,8,.6,black);lamp('CINEMA','#430e15','#ff573f',13.2,9,5.33,1.83,7.9,0,true);
 point(11,4.5,6,0xff6136,125,24);point(20,2,2,0x24dbe8,75,15);point(-11,4,-18,0x00b2ea,120,23);point(-9,5,22,0xff9a54,100,24);
 lamp('BOX OFFICE','#143b40','#67f6ec',22.92,2.6,2,4,1,-Math.PI/2);
 const glass=new T.MeshPhysicalMaterial({color:0x9ccfce,transparent:true,opacity:.32,roughness:.16,metalness:.3,transmission:.36,thickness:.12,ior:1.45});const panes=[-1.3,4.9].map(z=>box(scene,14,1.69,z,.1,3.05,2.4,glass));
 const door=solid(17,1.8,-2.62,2.7,3.5,.3,metal);
 // Police cruiser with wheel hubs, roof beacons, and a fractured windshield.
 const car=new T.Group();car.position.set(3.2,0,6);car.rotation.y=-.37;staticRoot.add(car);box(car,0,.68,0,2.18,.7,4.8,black);box(car,0,1.23,-.2,1.96,.6,2.25,metal);box(car,0,1.58,-.2,1.8,.14,2,black);
 for(const x of [-1.04,1.04]){box(car,x,.85,-.22,.11,.44,2.15,cream);for(const z of [-1.48,1.48]){oval(car,x,.43,z,.21,.45,.45,black);oval(car,x*1.12,.43,z,.1,.24,.24,metal)}}
 for(const s of [-1,1]){box(car,s*.39,1.73,-.22,.67,.2,.35,s>0?blue:red);box(car,s*.73,.76,2.42,.51,.21,.05,gold)}walls.push({x:3.2,z:6,w:3,d:4.7});
 for(let i=0;i<40;i++){const x=(r()-.5)*140,z=r()>.5?-54-r()*16:53+r()*16,h=5+r()*33;box(staticRoot,x,h/2,z,3+r()*8,h,6,black);for(let k=0;k<12;k++)box(staticRoot,x+(r()-.5)*3,2+r()*(h-2),z+(z<0?3.02:-3.02),.3,.44,.03,r()>.5?gold:blue)}
 for(const z of [-48,48])solid(0,2,z,32,4,.8,brick);
 for(let i=0;i<32;i++){const x=(r()-.5)*23,z=(r()-.5)*84;const scrap=box(staticRoot,x,.03,z,.06+r()*.4,.045,.15+r()*.35,metal);scrap.rotation.y=r()*6}
 // Batch fixed geometry by material, preserving transforms and UVs.
 staticRoot.updateMatrixWorld(true);const batches=new Map<T.Material,T.BufferGeometry[]>();staticRoot.traverse(o=>{if(o instanceof T.Mesh){const g=o.geometry.clone().applyMatrix4(o.matrixWorld);const list=batches.get(o.material)||[];list.push(g);batches.set(o.material,list)}});
 scene.remove(staticRoot);for(const [m,gs] of batches){const g=mergeGeometries(gs);const obj=new T.Mesh(g,m);obj.receiveShadow=true;obj.castShadow=true;scene.add(obj);gs.forEach(v=>v.dispose())}
 const explosive=glow(0xb34124,.22);const barrels=[[-4,13],[7,-12],[-9,-24]].map(([x,z])=>{const b=new T.Mesh(new T.CylinderGeometry(.61,.63,1.62,20),explosive);b.position.set(x,.82,z);scene.add(b);for(const h of [-.49,.47])box(b,0,h,0,1.15,.095,1.15,metal);return b});
 const exit=box(scene,23,1.45,2,.18,1,1,glow(0x20ffab,2));return {walls,panes,barrels,exit,door}
}
export function alien(){
 const g=new T.Group(),hide=material(0x606a4b,.08,.56),armor=material(0x4c5661,.78,.35),undersuit=material(0x25272a),fang=material(0xc8b48e),eyes=glow(0xff401e,3.5);
 oval(g,0,1.49,0,.53,.6,.35,undersuit);oval(g,0,1.68,.04,.57,.37,.38,armor);oval(g,0,2.18,.09,.38,.38,.35,hide);oval(g,0,2.03,.37,.27,.15,.23,hide);
 for(const s of [-1,1]){oval(g,s*.15,2.24,.39,.09,.045,.05,eyes);oval(g,s*.23,2.06,.5,.04,.12,.04,fang);oval(g,s*.34,2.41,0,.12,.16,.08,hide).rotation.z=s*-.6;
 oval(g,s*.56,1.75,0,.27,.25,.28,armor);oval(g,s*.62,1.42,.12,.21,.32,.2,hide);oval(g,s*.59,1.23,.33,.15,.16,.28,undersuit);box(g,s*.59,1.28,.6,.2,.23,.64,armor);
 }
 const legs=[-1,1].map(s=>{const l=new T.Group();g.add(l);l.position.set(s*.28,1.13,0);oval(l,0,-.25,0,.21,.35,.23,armor);oval(l,0,-.65,0,.18,.28,.18,hide);oval(l,0,-.96,.1,.2,.18,.29,undersuit);return l});return {g,legs}
}
export function weapon(){const g=new T.Group(),body=material(0x393e43,.8,.33),slide=material(0x777e81,.82,.29),rubber=material(0x262a24,.2,.8),trim=material(0xb69859,.7,.34);box(g,0,-.08,.04,.15,.27,.14,rubber).rotation.x=-.25;box(g,0,.06,-.13,.17,.13,.52,body);box(g,0,.124,-.13,.15,.064,.53,slide);for(let i=0;i<8;i++)box(g,0,.12,.089-i*.017,.158,.057,.007,body);box(g,0,.17,-.37,.024,.044,.027,trim);for(const s of [-1,1])box(g,s*.046,.17,.085,.027,.035,.043,trim);oval(g,0,-.12,.14,.12,.15,.1,rubber);oval(g,.013,-.15,.36,.1,.105,.23,rubber);const flash=new T.Mesh(new T.OctahedronGeometry(.15),glow(0xffbd49,5));flash.position.set(0,.1,-.48);flash.scale.set(.55,.55,2.1);flash.visible=false;g.add(flash);return {g,flash}}
