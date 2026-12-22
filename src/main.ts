import {createCharacter,type Mood} from './characters/Character';
import * as THREE from 'three';
import {createScene} from './rendering/Scene';
import {makePiece} from './rendering/PieceGeometry';
import {GameEngine,type Cell,type Piece} from './core/GameEngine';
const host=document.querySelector<HTMLElement>('#game')!;
const {scene,camera,renderer}=createScene(host);
const initial:Piece[]=[
 {id:'a',cells:[[0,0],[1,0],[2,0],[3,0]],color:0xb747ed,position:null,cuttable:true},
 {id:'b',cells:[[0,0],[1,0],[2,0],[3,0]],color:0x76d91b,position:null,cuttable:true},
 {id:'c',cells:[[0,0],[1,0],[2,0],[3,0],[0,1],[1,1],[2,1],[3,1]],color:0xffbd16,position:null,cuttable:true}
];
let game=new GameEngine(4,initial,1),selected:string|null=null;
const characters=new Map<string,ReturnType<typeof createCharacter>>();
const moods=new Map<string,{mood:Mood;until:number}>();
let gaze:THREE.Vector2|null=null;
function react(id:string,mood:Mood,duration=900){moods.set(id,{mood,until:performance.now()+duration});characters.get(id)?.setMood(mood,duration);}
const views=new Map<string,THREE.Group>(),ray=new THREE.Raycaster(),plane=new THREE.Plane(new THREE.Vector3(0,1,0),-.4);
const canvas=renderer.domElement;
const ui=document.createElement('div');Object.assign(ui.style,{position:'absolute',top:'8px',left:'0',right:'0',textAlign:'center',color:'#542c16',pointerEvents:'none'});
const status=document.createElement('div');ui.append(status);host.append(ui);
const toolbar=document.createElement('div');Object.assign(toolbar.style,{position:'absolute',bottom:'12px',left:'0',right:'0',display:'flex',justifyContent:'center',gap:'6px',flexWrap:'wrap'});host.append(toolbar);
function button(label:string,fn:()=>void){const b=document.createElement('button');b.textContent=label;b.onclick=fn;toolbar.append(b);}
const dims=(p:Piece)=>[Math.max(...p.cells.map(c=>c[0]))+1,Math.max(...p.cells.map(c=>c[1]))+1];
function updateStatus(){status.textContent=game.won?'Победа!': 'Cup-Fit · '+game.filled+'/16 · Ножницы: '+game.state.cuts+(selected?' · Фигура выбрана':'');}
function redraw(){
 for(const v of views.values()){scene.remove(v);v.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();(o.material as THREE.Material).dispose();}});}
 characters.forEach(c=>c.dispose());characters.clear();views.clear();let i=0;
 for(const p of game.state.pieces){const v=makePiece(p.cells,p.color),[w,h]=dims(p);v.userData.id=p.id;
 if(p.position){v.position.set(p.position[0]+w/2-2,.42,p.position[1]+h/2-3.7);}
 else{v.scale.setScalar(.52);v.position.set(i%2===0?-1.35:1.35,.03,1.35+Math.floor(i/2)*1.25);i++;}
 scene.add(v);views.set(p.id,v);const c=createCharacter(v,p);characters.set(p.id,c);const m=moods.get(p.id);if(m&&m.until>performance.now())c.setMood(m.mood,m.until-performance.now());}
 updateStatus();
}
function pointer(e:PointerEvent){const r=canvas.getBoundingClientRect();ray.setFromCamera(new THREE.Vector2((e.clientX-r.left)/r.width*2-1,-(e.clientY-r.top)/r.height*2+1),camera);return ray.ray.intersectPlane(plane,new THREE.Vector3());}
let drag:{id:string;pid:number;dx:number;dz:number;candidate:Cell|null;startX:number;startY:number;moved:boolean}|null=null;
canvas.addEventListener('pointerdown',e=>{if(drag||game.won)return;const hit=pointer(e);const hits=ray.intersectObjects([...views.values()],true);if(!hit||!hits.length)return;let o:THREE.Object3D|null=hits[0].object;while(o&&!o.userData.id)o=o.parent;if(!o)return;const id=o.userData.id as string;selected=id;react(id,'curious',1500);drag={id,pid:e.pointerId,dx:(o.position.x-hit.x)/o.scale.x,dz:(o.position.z-hit.z)/o.scale.x,candidate:null,startX:e.clientX,startY:e.clientY,moved:false};canvas.setPointerCapture(e.pointerId);updateStatus();});
canvas.addEventListener('pointermove',e=>{if(!drag||drag.pid!==e.pointerId)return;if(!drag.moved&&Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<5)return;drag.moved=true;react(drag.id,'curious',1500);const hit=pointer(e),v=views.get(drag.id)!,p=game.state.pieces.find(p=>p.id===drag!.id)!;if(!hit)return;const [w,h]=dims(p);v.scale.setScalar(1);v.position.set(hit.x+drag.dx,.65,hit.z+drag.dz);drag.candidate=game.snap(p.id,v.position.x-w/2+2,v.position.z-h/2+3.7,drag.candidate);});
function finish(e:PointerEvent,cancel:boolean){if(!drag||drag.pid!==e.pointerId)return;const d=drag;drag=null;if(!cancel&&d.moved){if(d.candidate){game.place(d.id,d.candidate);react(d.id,'laugh',1400);}else{const v=views.get(d.id)!;if(v.position.z>.8)game.place(d.id,null);}}redraw();}
canvas.addEventListener('pointerup',e=>finish(e,false));canvas.addEventListener('pointercancel',e=>finish(e,true));canvas.addEventListener('lostpointercapture',e=>finish(e,true));
button('✂ Вертикально',()=>{if(selected&&game.cut(selected,'x',2)){selected=null;redraw();}});
button('✂ Горизонтально',()=>{if(selected&&game.cut(selected,'y',1)){selected=null;redraw();}});
button('↶ Отмена',()=>{selected=null;game.undo();redraw();});
button('Сброс',()=>{selected=null;game=new GameEngine(4,initial,1);redraw();});
canvas.addEventListener('pointermove',e=>{const hit=pointer(e);if(hit)gaze=new THREE.Vector2(hit.x,hit.z);});
redraw();renderer.setAnimationLoop(()=>{const now=performance.now();for(const [id,c] of characters){const v=views.get(id)!;c.update(now,gaze?new THREE.Vector2(gaze.x-v.position.x,gaze.y-v.position.z):null);}renderer.render(scene,camera);});
