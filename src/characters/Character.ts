import * as THREE from 'three';
import type {Piece} from '../core/GameEngine';
export type Mood='happy'|'curious'|'scared'|'laugh'|'sleep';
export function createCharacter(root:THREE.Group,p:Piece){
 const w=Math.max(...p.cells.map(c=>c[0]))+1,h=Math.max(...p.cells.map(c=>c[1]))+1;
 const anchor=[...p.cells].sort((a,b)=>Math.hypot(a[0]+.5-w/2,a[1]+.5-h/2)-Math.hypot(b[0]+.5-w/2,b[1]+.5-h/2))[0];
 const face=new THREE.Group();face.position.set(anchor[0]+.5-w/2,.36,anchor[1]+.5-h/2);root.add(face);
 const white=new THREE.MeshStandardMaterial({color:0xfff9ed,roughness:.3}),dark=new THREE.MeshStandardMaterial({color:0x30213e}),pink=new THREE.MeshStandardMaterial({color:0xff829f});
 const sphere=new THREE.SphereGeometry(1,20,12);
 function oval(mat:THREE.Material,x:number,z:number,sx:number,sy:number,sz:number){const m=new THREE.Mesh(sphere,mat);m.position.set(x,0,z);m.scale.set(sx,sy,sz);face.add(m);return m;}
 const eyes=[oval(white,-.18,-.12,.15,.075,.19),oval(white,.18,-.12,.15,.075,.19)];
 const pupils=[oval(dark,-.18,-.12,.068,.04,.09),oval(dark,.18,-.12,.068,.04,.09)];pupils.forEach(m=>m.position.y=.065);
 const mouth=oval(dark,0,.19,.12,.025,.055);
 oval(pink,-.31,.1,.07,.015,.04);oval(pink,.31,.1,.07,.015,.04);
 let mood:Mood='happy',last=performance.now(),until=0;
 const phase=Math.random()*6.28;
 return {
 setMood(next:Mood,duration=0){mood=next;last=performance.now();until=duration?last+duration:0;},
 update(now:number,look:THREE.Vector2|null){
 if(until&&now>=until){mood='happy';until=0;}
 if(now-last>60000)mood='sleep';
 const t=now/1000+phase,blink=mood==='sleep'||t%4.3>4.12;
 const open=blink?.09:mood==='scared'?1.15:1;
 eyes.forEach((m,i)=>{m.scale.z=.19*open; pupils[i].visible=!blink;pupils[i].position.x=(i===0?-.18:.18)+(look?THREE.MathUtils.clamp(look.x*.06,-.045,.045):0);pupils[i].position.z=-.12+(look?THREE.MathUtils.clamp(look.y*.06,-.05,.05):0);});
 mouth.scale.set(mood==='scared'?.07:.12,.025,mood==='laugh'?.12:mood==='scared'?.10:.045);
 face.position.y=.36+Math.sin(t*2)*.012;
 },
 dispose(){sphere.dispose();white.dispose();dark.dispose();pink.dispose();}
 };
}
