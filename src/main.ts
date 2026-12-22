import {createScene} from './rendering/Scene';
import {makePiece,type Cell} from './rendering/PieceGeometry';
const host=document.querySelector<HTMLElement>('#game')!;
const {scene,camera,renderer}=createScene(host);
const shapes:{cells:Cell[],color:number,x:number,z:number}[]=[
 {cells:[[0,0],[1,0],[2,0],[0,1],[0,2],[1,2],[0,3]],color:0xb747ed,x:-1.35,z:1.9},
 {cells:[[0,0],[1,0],[1,1],[1,2]],color:0x76d91b,x:1.25,z:1.65},
 {cells:[[0,0],[1,0],[2,0]],color:0xffbd16,x:1.1,z:3.1}
];
for(const s of shapes){const p=makePiece(s.cells,s.color);p.scale.setScalar(.62);p.position.set(s.x,.02,s.z);scene.add(p);}
const title=document.createElement('div');title.textContent='Cup-Fit 2.0 · 3D preview';Object.assign(title.style,{position:'absolute',top:'16px',left:'0',right:'0',textAlign:'center',fontWeight:'bold',fontSize:'24px',color:'#542c16',pointerEvents:'none'});host.appendChild(title);
renderer.setAnimationLoop(()=>renderer.render(scene,camera));
