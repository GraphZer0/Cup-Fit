import * as THREE from 'three';
export type Cell = readonly [number,number];
export function pieceGeometry(cells: readonly Cell[]){
  const occupied=new Set(cells.map(([x,y])=>x+','+y));
  const edges=new Map<string,Cell[]>();
  const add=(a:Cell,b:Cell)=>{const k=a.join(',');const list=edges.get(k)||[];list.push(b);edges.set(k,list);};
  for(const [x,y] of cells){
    if(!occupied.has(x+','+(y-1)))add([x,y],[x+1,y]);
    if(!occupied.has((x+1)+','+y))add([x+1,y],[x+1,y+1]);
    if(!occupied.has(x+','+(y+1)))add([x+1,y+1],[x,y+1]);
    if(!occupied.has((x-1)+','+y))add([x,y+1],[x,y]);
  }
  const w=Math.max(...cells.map(c=>c[0]))+1,h=Math.max(...cells.map(c=>c[1]))+1;
  const loops:THREE.Vector2[][]=[];
  while(edges.size){
    const start=edges.keys().next().value!;let k=start;const points:THREE.Vector2[]=[];
    do{const [x,y]=k.split(',').map(Number);points.push(new THREE.Vector2(x-w/2,h/2-y));const list=edges.get(k)!;const next=list.pop()!;if(!list.length)edges.delete(k);k=next.join(',');}while(k!==start);
    loops.push(points);
  }
  loops.sort((a,b)=>Math.abs(THREE.ShapeUtils.area(b))-Math.abs(THREE.ShapeUtils.area(a)));
  const shape=new THREE.Shape(loops[0]);for(const loop of loops.slice(1))shape.holes.push(new THREE.Path(loop));
  const geo=new THREE.ExtrudeGeometry(shape,{depth:.28,bevelEnabled:true,bevelThickness:.065,bevelSize:.045,bevelSegments:4,curveSegments:8});
  geo.rotateX(-Math.PI/2);geo.computeVertexNormals();return geo;
}
export function makePiece(cells:readonly Cell[],color:number){
  const root=new THREE.Group();
  const body=new THREE.Mesh(pieceGeometry(cells),new THREE.MeshPhysicalMaterial({color,roughness:.24,metalness:0,clearcoat:1,clearcoatRoughness:.16}));
  body.castShadow=true;body.receiveShadow=true;root.add(body);return root;
}
