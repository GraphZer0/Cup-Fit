import * as THREE from 'three';
import type { Piece } from '../core/GameEngine.ts';
export type Mood = 'happy' | 'curious' | 'scared' | 'laugh' | 'sleep';
export function createCharacter(root: THREE.Group, p: Piece, reducedMotion = false) {
  const w = Math.max(...p.cells.map(c => c[0])) + 1, h = Math.max(...p.cells.map(c => c[1])) + 1;
  const anchor = [...p.cells].sort((a, b) => Math.hypot(a[0] + .5 - w / 2, a[1] + .5 - h / 2) - Math.hypot(b[0] + .5 - w / 2, b[1] + .5 - h / 2))[0];
  const face = new THREE.Group(); face.position.set(anchor[0] + .5 - w / 2, .455, anchor[1] + .5 - h / 2); root.add(face);
  const white = new THREE.MeshStandardMaterial({ color: 0xfffcf6, roughness: .22 }), dark = new THREE.MeshStandardMaterial({ color: 0x30213e, roughness: .21 }), pink = new THREE.MeshStandardMaterial({ color: 0xff8ba9, roughness: .45 });
  const sphere = new THREE.SphereGeometry(1, 20, 12);
  function oval(mat: THREE.Material, x: number, z: number, sx: number, sy: number, sz: number) {
    const mesh = new THREE.Mesh(sphere, mat); mesh.position.set(x, 0, z); mesh.scale.set(sx, sy, sz); face.add(mesh); return mesh;
  }
  const eyes = [oval(white, -.18, -.12, .15, .075, .19), oval(white, .18, -.12, .15, .075, .19)];
  const pupils = [oval(dark, -.18, -.1, .073, .045, .1), oval(dark, .18, -.1, .073, .045, .1)]; pupils.forEach(m => { m.position.y = .065; });
  const shine = [oval(white, -.2, -.15, .027, .015, .034), oval(white, .16, -.15, .027, .015, .034)]; shine.forEach(m => { m.position.y = .107; });
  const mouth = oval(dark, 0, .2, .115, .022, .07), teeth = oval(white, 0, .18, .074, .013, .022); teeth.position.y = .026;
  oval(pink, -.32, .09, .075, .012, .043); oval(pink, .32, .09, .075, .012, .043);
  const brows = [oval(dark, -.18, -.35, .1, .012, .018), oval(dark, .18, -.35, .1, .012, .018)];
  let mood: Mood = p.frozen ? 'scared' : 'happy', last = performance.now(), until = 0;
  const phase = p.id.split('').reduce((n, c) => n + c.charCodeAt(0), 0) % 17;
  return {
    setMood(next: Mood, duration = 0) { mood = next; last = performance.now(); until = duration ? last + duration : 0; },
    update(now: number, look: THREE.Vector2 | null) {
      if (until && now >= until) { mood = p.frozen ? 'scared' : 'happy'; until = 0; }
      if (!p.frozen && now - last > 45000) mood = 'sleep';
      const t = now / 1000 + phase, blink = mood === 'sleep' || (!reducedMotion && t % 4.3 > 4.12), open = blink ? .08 : mood === 'scared' ? 1.18 : mood === 'laugh' ? .75 : 1;
      eyes.forEach((m, i) => {
        m.scale.z = .19 * open; pupils[i].visible = shine[i].visible = !blink;
        const dx = look ? THREE.MathUtils.clamp(look.x * .06, -.045, .045) : 0, dz = look ? THREE.MathUtils.clamp(look.y * .06, -.05, .05) : 0;
        pupils[i].position.x = (i === 0 ? -.18 : .18) + dx; pupils[i].position.z = -.1 + dz;
        shine[i].position.x = pupils[i].position.x - .02; shine[i].position.z = pupils[i].position.z - .05;
        brows[i].rotation.y = mood === 'scared' ? (i ? -.35 : .35) : mood === 'curious' ? .3 : 0;
      });
      mouth.scale.set(mood === 'scared' ? .065 : .115, .022, mood === 'laugh' ? .12 : mood === 'scared' ? .09 : .06); teeth.visible = mood !== 'scared' && mood !== 'sleep';
      face.position.y = .455 + (reducedMotion ? 0 : Math.sin(t * 2) * .012);
    },
  };
}

