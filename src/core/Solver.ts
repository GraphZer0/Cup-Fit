import { GameEngine, dimensions, key, rotateCells, type Cell } from './GameEngine.ts';

export type Action =
  | { type: 'place'; id: string; position: Cell }
  | { type: 'rotate' | 'freeze'; id: string }
  | { type: 'paint'; id: string; color: number }
  | { type: 'cut'; id: string; axis: 'x' | 'y'; line: number }
  | { type: 'glue'; id: string; second: string };
export type Solution = { actions: Action[]; nodes: number; status: 'solved' | 'impossible' | 'budget'; elapsed: number };
export function applyAction(game: GameEngine, action: Action): boolean {
  switch (action.type) {
    case 'place': return game.place(action.id, action.position);
    case 'rotate': return game.rotate(action.id);
    case 'freeze': return game.freeze(action.id);
    case 'paint': return game.paint(action.id, action.color);
    case 'cut': return game.cut(action.id, action.axis, action.line);
    case 'glue': return game.glue(action.id, action.second) !== null;
  }
}
function clone(game: GameEngine): GameEngine {
  const copy = new GameEngine(game.size, game.state.pieces, game.state.cuts, { targets: [...game.targets].map(([k, color]) => ({ cell: k.split(',').map(Number) as unknown as Cell, color })), goals: game.goals });
  copy.state = structuredClone(game.state); return copy;
}
type Placement = { id: string; rotation: number; position: Cell; mask: bigint; color: number };
/** Bounded exact-cover search (MRV), preceded by legal cut enumeration. No authored solutions. */
export function solve(input: GameEngine, options: { maxNodes?: number; maxMs?: number } = {}): Solution {
  const started = performance.now(), maxNodes = options.maxNodes ?? 160000, maxMs = options.maxMs ?? 1200;
  let nodes = 0, exhausted = false;
  const budget = () => { nodes++; if (nodes > maxNodes || (nodes % 128 === 0 && performance.now() - started > maxMs)) exhausted = true; return !exhausted; };
  const initial = clone(input), thaw: Action[] = [];
  for (const p of initial.state.pieces) if (p.frozen && !p.position) { const action: Action = { type: 'freeze', id: p.id }; applyAction(initial, action); thaw.push(action); }
  const full = (1n << BigInt(input.size ** 2)) - 1n;
  function tile(game: GameEngine): Action[] | null {
    let occupied = 0n;
    const bit = (x: number, y: number) => 1n << BigInt(y * game.size + x);
    for (const p of game.state.pieces) if (p.position) for (const [x, y] of p.cells) occupied |= bit(x + p.position[0], y + p.position[1]);
    const placements: Placement[] = [];
    for (const p of game.state.pieces) {
      if (p.position) continue;
      let cells = p.cells;
      const seen = new Set<string>();
      for (let rotation = 0; rotation < 4; rotation++, cells = rotateCells(cells)) {
        const signature = JSON.stringify(cells); if (seen.has(signature)) continue; seen.add(signature);
        const [width, height] = dimensions(cells);
        for (let y = 0; y <= game.size - height; y++) for (let x = 0; x <= game.size - width; x++) {
          let mask = 0n; const colors = new Set<number>();
          for (const [cx, cy] of cells) { mask |= bit(x + cx, y + cy); const color = game.targets.get(key([x + cx, y + cy])); if (color !== undefined) colors.add(color); }
          if (mask & occupied || colors.size > 1) continue;
          placements.push({ id: p.id, rotation, position: [x, y], mask, color: colors.size ? [...colors][0] : p.color });
        }
      }
    }
    const byCell = Array.from({ length: game.size ** 2 }, (_, index) => placements.filter(p => p.mask & (1n << BigInt(index))));
    const used = new Set<string>(), chosen: Placement[] = [];
    function finish(): Action[] | null {
      const copy = clone(game), actions: Action[] = [];
      for (const placement of chosen) {
        for (let r = 0; r < placement.rotation; r++) { const a: Action = { type: 'rotate', id: placement.id }; if (!applyAction(copy, a)) return null; actions.push(a); }
        if (copy.piece(placement.id)!.color !== placement.color) { const a: Action = { type: 'paint', id: placement.id, color: placement.color }; if (!applyAction(copy, a)) return null; actions.push(a); }
        const a: Action = { type: 'place', id: placement.id, position: placement.position }; if (!applyAction(copy, a)) return null; actions.push(a);
      }
      while (copy.state.actions.glue < (copy.goals.glue ?? 0)) {
        let glued = false;
        const pieces = [...copy.state.pieces.filter(p => p.position)];
        outer: for (let i = 0; i < pieces.length; i++) for (let j = i + 1; j < pieces.length; j++) {
          const a: Action = { type: 'glue', id: pieces[i].id, second: pieces[j].id };
          if (applyAction(copy, a)) { actions.push(a); glued = true; break outer; }
        }
        if (!glued) return null;
      }
      return copy.won ? actions : null;
    }
    function search(mask: bigint): Action[] | null {
      if (!budget()) return null;
      if (mask === full) return finish();
      let best: Placement[] | null = null;
      for (let i = 0; i < byCell.length; i++) if (!(mask & (1n << BigInt(i)))) {
        const candidates = byCell[i].filter(p => !used.has(p.id) && !(mask & p.mask));
        if (!candidates.length) return null;
        if (!best || candidates.length < best.length) best = candidates;
        if (best.length === 1) break;
      }
      for (const p of best ?? []) {
        used.add(p.id); chosen.push(p);
        const result = search(mask | p.mask); if (result) return result;
        chosen.pop(); used.delete(p.id); if (exhausted) break;
      }
      return null;
    }
    return search(occupied);
  }
  const cutSeen = new Set<string>();
  function cutting(game: GameEngine, prefix: Action[]): Action[] | null {
    if (!budget()) return null;
    const signature = JSON.stringify([game.state.pieces.map(p => [p.cells, p.color, p.position]), game.state.cuts]);
    if (cutSeen.has(signature)) return null; cutSeen.add(signature);
    if (game.state.actions.cut >= (game.goals.cut ?? 0)) { const result = tile(game); if (result) return [...prefix, ...result]; }
    if (!game.state.cuts || exhausted) return null;
    for (const p of game.state.pieces) if (!p.position && p.cuttable && !p.frozen) {
      const [width, height] = dimensions(p.cells);
      for (const axis of ['x', 'y'] as const) for (let line = 1; line < (axis === 'x' ? width : height); line++) {
        const next = clone(game), action: Action = { type: 'cut', id: p.id, axis, line };
        if (applyAction(next, action)) { const result = cutting(next, [...prefix, action]); if (result) return result; }
        if (exhausted) return null;
      }
    }
    return null;
  }
  const actions = cutting(initial, thaw);
  return { actions: actions ?? [], nodes, status: actions ? 'solved' : exhausted ? 'budget' : 'impossible', elapsed: performance.now() - started };
}
