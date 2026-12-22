import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { pieceGeometry } from '../src/rendering/PieceGeometry.ts';
import { dimensions, type Cell } from '../src/core/GameEngine.ts';
import { level, generateLevel } from '../src/core/Levels.ts';

test('extruded silhouettes preserve occupied cells, concavities and holes without invalid vertices', () => {
  const ring: Cell[] = [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1], [0, 2], [1, 2], [2, 2]];
  const shapes = [ring, ...Array.from({ length: 10 }, (_, i) => level(i).pieces.map(p => p.cells)).flat(), ...Array.from({ length: 100 }, (_, i) => generateLevel(i).pieces.map(p => p.cells)).flat()];
  for (const cells of shapes) {
    const geometry = pieceGeometry(cells), positions = geometry.getAttribute('position');
    assert.ok(positions.count > 0);
    for (const n of positions.array) assert.ok(Number.isFinite(n));
    const mesh = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide })); mesh.updateMatrixWorld();
    const [w, h] = dimensions(cells), occupied = new Set(cells.map(c => c.join(',')));
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const ray = new THREE.Raycaster(new THREE.Vector3(x + .5 - w / 2, 4, y + .5 - h / 2), new THREE.Vector3(0, -1, 0));
      assert.equal(ray.intersectObject(mesh).length > 0, occupied.has(x + ',' + y), JSON.stringify({ cells, x, y }));
    }
    geometry.dispose(); mesh.material.dispose();
  }
});
