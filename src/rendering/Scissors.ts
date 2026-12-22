import * as THREE from 'three';
export function createScissors(scene: THREE.Scene) {
  const root = new THREE.Group(), blades: THREE.Group[] = [];
  const steel = new THREE.MeshStandardMaterial({ color: 0xf0f0f8, metalness: .7, roughness: .22 });
  const pink = new THREE.MeshPhysicalMaterial({ color: 0xf75d9a, roughness: .23, clearcoat: 1 });
  for (let i = 0; i < 2; i++) {
    const blade = new THREE.Group();
    const metal = new THREE.Mesh(new THREE.BoxGeometry(.11, .045, .85), steel); metal.position.z = -.27; blade.add(metal);
    const handle = new THREE.Mesh(new THREE.TorusGeometry(.18, .065, 10, 24), pink); handle.rotation.x = Math.PI / 2; handle.scale.z = 1.3; handle.position.z = .36; blade.add(handle);
    blade.rotation.y = i ? -.3 : .3; root.add(blade); blades.push(blade);
  }
  const pivot = new THREE.Mesh(new THREE.SphereGeometry(.085, 12, 8), steel); root.add(pivot);
  root.visible = false; root.position.y = 1; scene.add(root);
  let closing = 0;
  return { root, show(position: THREE.Vector3, angle: number) { root.visible = true; root.position.copy(position); root.position.y += .6; root.rotation.y = angle; }, hide() { root.visible = false; }, snip(now: number) { closing = now + 420; }, update(now: number, reduced: boolean) { const amount = now < closing && !reduced ? .04 + Math.abs(Math.sin(now * .025)) * .4 : .3; blades[0].rotation.y = amount; blades[1].rotation.y = -amount; } };
}
