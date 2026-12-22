import * as THREE from 'three';
import type { Cell } from '../core/GameEngine.ts';
export function pieceGeometry(cells: readonly Cell[]) {
  const occupied = new Set(cells.map(([x, y]) => x + ',' + y)), edges = new Map<string, Cell[]>();
  const add = (a: Cell, b: Cell) => { const k = a.join(','), list = edges.get(k) ?? []; list.push(b); edges.set(k, list); };
  for (const [x, y] of cells) {
    if (!occupied.has(x + ',' + (y - 1))) add([x, y], [x + 1, y]);
    if (!occupied.has((x + 1) + ',' + y)) add([x + 1, y], [x + 1, y + 1]);
    if (!occupied.has(x + ',' + (y + 1))) add([x + 1, y + 1], [x, y + 1]);
    if (!occupied.has((x - 1) + ',' + y)) add([x, y + 1], [x, y]);
  }
  const w = Math.max(...cells.map(c => c[0])) + 1, h = Math.max(...cells.map(c => c[1])) + 1, loops: THREE.Vector2[][] = [];
  while (edges.size) {
    const start = edges.keys().next().value!; let k = start; const points: THREE.Vector2[] = [];
    do { const [x, y] = k.split(',').map(Number); points.push(new THREE.Vector2(x - w / 2, h / 2 - y)); const list = edges.get(k)!; const next = list.pop()!; if (!list.length) edges.delete(k); k = next.join(','); } while (k !== start);
    loops.push(points);
  }
  loops.sort((a, b) => Math.abs(THREE.ShapeUtils.area(b)) - Math.abs(THREE.ShapeUtils.area(a)));
  const shape = new THREE.Shape(loops[0]); for (const loop of loops.slice(1)) shape.holes.push(new THREE.Path(loop));
  const geometry = new THREE.ExtrudeGeometry(shape, { depth: .3, bevelEnabled: true, bevelThickness: .085, bevelSize: .065, bevelOffset: -.08, bevelSegments: 5, curveSegments: 8 });
  geometry.rotateX(-Math.PI / 2); geometry.computeVertexNormals(); return geometry;
}
export function makePiece(cells: readonly Cell[], color: number, frozen = false) {
  const root = new THREE.Group();
  const material = new THREE.MeshPhysicalMaterial({ color, roughness: .19, metalness: 0, clearcoat: 1, clearcoatRoughness: .1, envMapIntensity: .85 });
  const body = new THREE.Mesh(pieceGeometry(cells), material); body.castShadow = body.receiveShadow = true; root.add(body); root.userData.body = body;
  if (frozen) {
    const ice = new THREE.Mesh(body.geometry.clone(), new THREE.MeshPhysicalMaterial({ color: 0xa2e9ff, transparent: true, opacity: .43, roughness: .1, clearcoat: 1, depthWrite: false }));
    ice.scale.set(1.035, 1.13, 1.035); ice.position.y = .025; root.add(ice);
  }
  return root;
}

