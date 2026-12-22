import { test } from 'node:test';
import assert from 'node:assert/strict';
import { GameEngine, split, normalize, components, type Piece } from '../src/core/GameEngine.ts';
import { level, generateLevel } from '../src/core/Levels.ts';
import { solve, applyAction } from '../src/core/Solver.ts';
import { ProgressStore } from '../src/core/Progress.ts';
const piece = (id: string, cells = [[0, 0]]): Piece => ({ id, cells: cells as [number, number][], color: 0xabcdef, position: null, cuttable: true });
test('all ten authored levels are solved by legal actions without embedded answers', () => {
  for (let i = 0; i < 10; i++) {
    const l = level(i), game = new GameEngine(l.size, l.pieces, l.cuts, l.rules);
    const before = JSON.stringify(game.state), result = solve(game, { maxMs: 10000, maxNodes: 500000 });
    assert.equal(JSON.stringify(game.state), before, 'solver must not mutate input');
    assert.equal(result.status, 'solved', 'level ' + (i + 1));
    for (const action of result.actions) assert.equal(applyAction(game, action), true, JSON.stringify(action));
    assert.equal(game.won, true); assert.equal(game.filled, 16);
    console.log('Level ' + (i + 1) + ': ' + result.actions.length + ' actions, ' + result.nodes + ' nodes, ' + result.elapsed.toFixed(1) + ' ms');
  }
});
test('100 generated levels are deterministic, connected, and solvable', () => {
  const distinct = new Set<string>();
  for (let seed = 0; seed < 100; seed++) {
    const l = generateLevel(seed); assert.deepEqual(l, generateLevel(seed));
    distinct.add(JSON.stringify(l.pieces.map(p => p.cells)));
    assert.equal(l.pieces.reduce((n, p) => n + p.cells.length, 0), 16);
    l.pieces.forEach(p => assert.equal(components(p.cells).length, 1));
    const game = new GameEngine(4, l.pieces, 0), result = solve(game, { maxMs: 5000 });
    assert.equal(result.status, 'solved', 'seed ' + seed);
    result.actions.forEach(a => assert.ok(applyAction(game, a))); assert.ok(game.won);
  }
  assert.ok(distinct.size > 90);
});
test('bounds, collisions, integer coordinates and snap hysteresis', () => {
  const g = new GameEngine(2, [piece('a'), piece('b')], 1);
  assert.ok(g.place('a', [0, 0])); assert.equal(g.place('b', [0, 0]), false);
  assert.equal(g.place('b', [-1, 0]), false); assert.equal(g.place('b', [2, 0]), false); assert.equal(g.place('b', [.5, 0]), false);
  assert.deepEqual(g.snap('b', .95, .05), [1, 0]); assert.equal(g.snap('b', 10, 10), null);
  assert.equal(g.snap('b', Infinity, 0), null); assert.equal(g.snap('b', 0, -Infinity), null); assert.equal(g.snap('b', NaN, 0), null);
  assert.ok(g.undo()); assert.equal(g.filled, 0);
});
test('cut conserves cells, yields connected components, consumes one cut and undoes exactly', () => {
  const g = new GameEngine(4, [piece('a', [[0, 0], [1, 0], [2, 0], [0, 1], [2, 1]])], 1);
  const before = structuredClone(g.state);
  assert.ok(g.cut('a', 'y', 1)); assert.equal(g.state.pieces.length, 3);
  assert.equal(g.state.pieces.reduce((n, p) => n + p.cells.length, 0), 5); assert.equal(g.state.cuts, 0);
  assert.equal(g.cut(g.state.pieces[0].id, 'x', 1), false); assert.ok(g.undo()); assert.deepEqual(g.state, before);
  assert.equal(g.cut('a', 'x', 0), false); assert.equal(g.state.moves, 0);
  assert.equal(split([[0, 0], [1, 0]], 'x', 1).length, 2);
});
test('freeze blocks edits and thaw restores them, including undo', () => {
  const g = new GameEngine(2, [piece('a', [[0, 0], [1, 0]])], 1);
  assert.ok(g.freeze('a')); assert.equal(g.place('a', [0, 0]), false); assert.equal(g.rotate('a'), false); assert.equal(g.paint('a', 1), false); assert.equal(g.cut('a', 'x', 1), false);
  assert.ok(g.freeze('a')); assert.ok(g.place('a', [0, 0])); assert.ok(g.undo()); assert.equal(g.piece('a')!.position, null);
});
test('glue uses actual touching cells, rejects overlap and color mismatch, preserves board coverage', () => {
  const g = new GameEngine(2, [piece('a'), piece('b'), piece('c')], 0);
  g.place('a', [0, 0]); g.place('b', [1, 0]); g.place('c', [1, 1]);
  const id = g.glue('a', 'b'); assert.ok(id); assert.equal(g.filled, 3); assert.equal(g.piece(id)!.cells.length, 2);
  assert.ok(g.undo()); assert.ok(g.piece('a')); g.paint('b', 5); assert.equal(g.glue('a', 'b'), null);
  const tray = new GameEngine(2, [piece('a'), piece('b')], 0); assert.equal(tray.glue('a', 'b', [0, 0]), null); assert.equal(tray.glue('a', 'b', [2, 0]), null); assert.ok(tray.glue('a', 'b'));
});
test('color targets and tutorial goals participate in victory', () => {
  const g = new GameEngine(1, [piece('a')], 0, { targets: [{ cell: [0, 0], color: 10 }], goals: { paint: 1 } });
  assert.equal(g.place('a', [0, 0]), false); assert.ok(g.paint('a', 10)); assert.ok(g.place('a', [0, 0])); assert.ok(g.won);
});
test('solver reports impossible/budget and solves partially filled boards', () => {
  const g = new GameEngine(2, [piece('a')], 0); assert.equal(solve(g).status, 'impossible'); assert.equal(solve(g, { maxNodes: 0 }).status, 'budget');
  const l = level(0), full = new GameEngine(4, l.pieces, 0); full.place('p0', [0, 0]); const s = solve(full); assert.equal(s.status, 'solved'); s.actions.forEach(a => assert.ok(applyAction(full, a))); assert.ok(full.won);
});
test('progress survives reload, unlocks sequentially and rewards improvements only', () => {
  const memory = new Map<string, string>(), storage = { getItem: (k: string) => memory.get(k) ?? null, setItem: (k: string, v: string) => { memory.set(k, v); } };
  const p = new ProgressStore(storage); assert.equal(p.select(1), false);
  assert.deepEqual(p.complete(0, 4, 10, 0), { stars: 3, reward: 70 }); assert.equal(p.data.unlocked, 1); assert.equal(p.complete(0, 4, 10, 0).reward, 0);
  assert.ok(p.select(1)); assert.ok(p.spend(15)); assert.equal(p.spend(-1), false); assert.ok(p.demoReward(100000)); assert.equal(p.demoReward(100001), false);
  const restored = new ProgressStore(storage); assert.deepEqual(restored.data, p.data);
  assert.equal(restored.complete(9, 1, 10, 0).reward, 0);
});
test('bad/blocked storage falls back to memory and never crashes gameplay', () => {
  const p = new ProgressStore({ getItem() { throw new Error('blocked'); }, setItem() { throw new Error('quota'); } }); assert.equal(p.persistent, false); assert.ok(p.spend(10)); p.complete(0, 1, 10, 0);
  const invalid = new ProgressStore({ getItem: () => '{"version":2,"coins":-99}', setItem() {} }); assert.equal(invalid.data.coins, 60);
});
test('input validation and shape normalization', () => {
  assert.deepEqual(normalize([[3, 5], [2, 5]]), [[0, 0], [1, 0]]);
  assert.throws(() => new GameEngine(0, [], 0)); assert.throws(() => new GameEngine(4, [piece('x', [[0, 0], [2, 0]])], 0)); assert.throws(() => level(10));
});
