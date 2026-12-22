import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

export const BOARD_ORIGIN = new THREE.Vector2(-2, -3.8);
export function createScene(host: HTMLElement) {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe9ba83);
  const camera = new THREE.OrthographicCamera(-4, 4, 6, -6, .1, 80);
  camera.position.set(0, 15, 10.5); camera.lookAt(0, 0, .35);
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false, powerPreference: 'low-power' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = .85;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.setAttribute('aria-label', 'Игровой стол: чашка и объёмные фигурки');
  host.append(renderer.domElement);
  const pmrem = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  const environment = pmrem.fromScene(room, .04); scene.environment = environment.texture; scene.environmentIntensity = .55; room.dispose(); pmrem.dispose();
  scene.add(new THREE.HemisphereLight(0xfff6e5, 0x9b7a99, 1.2));
  const sun = new THREE.DirectionalLight(0xfff4df, 2); sun.position.set(-4, 9, -4); sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024); Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 8, bottom: -8 });
  sun.shadow.normalBias = .025; sun.shadow.bias = -.0002; sun.shadow.radius = 3; scene.add(sun);
  const fill = new THREE.DirectionalLight(0xffffff, .65); fill.position.set(5, 7, 5); scene.add(fill);
  const wood = document.createElement('canvas'); wood.width = 512; wood.height = 512;
  const ctx = wood.getContext('2d')!; ctx.fillStyle = '#cf955d'; ctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 180; i++) {
    ctx.strokeStyle = i % 4 === 0 ? 'rgba(255,235,194,.23)' : 'rgba(146,83,34,.075)';
    ctx.lineWidth = i % 3 + .5; ctx.beginPath();
    for (let x = 0; x <= 512; x += 8) { const y = i * 3 + Math.sin(x / 65 + i * .8) * 2; x ? ctx.lineTo(x, y) : ctx.moveTo(x, y); } ctx.stroke();
  }
  const texture = new THREE.CanvasTexture(wood); texture.wrapS = texture.wrapT = THREE.RepeatWrapping; texture.repeat.set(3, 3); texture.colorSpace = THREE.SRGBColorSpace;
  const table = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ map: texture, roughness: .66 }));
  table.rotation.x = -Math.PI / 2; table.position.y = -.035; table.receiveShadow = true; scene.add(table);
  function box(w: number, h: number, d: number, x: number, y: number, z: number, color: number, radius = .14) {
    const mesh = new THREE.Mesh(new RoundedBoxGeometry(w, h, d, 4, radius), new THREE.MeshPhysicalMaterial({ color, roughness: .31, clearcoat: .65 }));
    mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh); return mesh;
  }
  box(4.72, .24, 4.72, 0, .08, -1.8, 0xb5774a);
  const rim = box(4.62, .28, 4.62, 0, .22, -1.8, 0xfff1de);
  box(4.19, .08, 4.19, 0, .35, -1.8, 0xe7be96, .025);
  const tiles: THREE.Mesh[] = [], targets: THREE.Mesh[] = [];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) tiles.push(box(.968, .04, .968, x - 1.5, .407, y - 3.3, 0xd4a97b, .018));
  const tray = box(5.85, .09, 3.1, 0, .01, 2.75, 0xf3d4a9);
  function setTargets(cells: { cell: readonly [number, number]; color: number }[] = []) {
    targets.forEach(m => { scene.remove(m); m.geometry.dispose(); (m.material as THREE.Material).dispose(); }); targets.length = 0;
    for (const { cell: [x, y], color } of cells) {
      const dot = new THREE.Mesh(new THREE.CylinderGeometry(.13, .13, .015, 24), new THREE.MeshBasicMaterial({ color }));
      dot.position.set(x - 1.5, .44, y - 3.3); scene.add(dot); targets.push(dot);
    }
  }
  function setTheme(berry: boolean) {
    (rim.material as THREE.MeshPhysicalMaterial).color.setHex(berry ? 0xf9d1e5 : 0xfff1de);
    (tray.material as THREE.MeshPhysicalMaterial).color.setHex(berry ? 0xeec9da : 0xf3d4a9);
  }
  let resizeCallback = () => {};
  function resize() {
    const w = Math.max(1, host.clientWidth), h = Math.max(1, host.clientHeight), aspect = w / h;
    const half = Math.max(5.15, 3.2 / aspect);
    camera.left = -half * aspect; camera.right = half * aspect; camera.top = half; camera.bottom = -half;
    camera.updateProjectionMatrix(); renderer.setSize(w, h, false); resizeCallback();
  }
  const observer = new ResizeObserver(resize); observer.observe(host); resize();
  return { scene, camera, renderer, setTargets, setTheme, onResize(callback: () => void) { resizeCallback = callback; }, dispose() { observer.disconnect(); renderer.setAnimationLoop(null); environment.dispose(); texture.dispose(); disposeGroup(scene); renderer.dispose(); } };
}
export function disposeGroup(root: THREE.Object3D) {
  const geometries = new Set<THREE.BufferGeometry>(), materials = new Set<THREE.Material>();
  root.traverse(o => { if (o instanceof THREE.Mesh || o instanceof THREE.Line) { geometries.add(o.geometry); for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m); } });
  geometries.forEach(g => g.dispose()); materials.forEach(m => m.dispose()); root.removeFromParent();
}

