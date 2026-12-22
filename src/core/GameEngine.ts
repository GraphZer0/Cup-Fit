export type Cell = readonly [number, number];
export type Piece = { id: string; cells: Cell[]; color: number; position: Cell | null; cuttable: boolean; frozen?: boolean };
export type Goals = Partial<Record<'cut' | 'paint' | 'glue' | 'thaw' | 'freeze', number>>;
export type Counters = Record<keyof Required<Goals>, number>;
export type State = { pieces: Piece[]; cuts: number; moves: number; serial: number; actions: Counters };
export type Rules = { targets?: { cell: Cell; color: number }[]; goals?: Goals };
export const key = ([x, y]: Cell) => x + ',' + y;
export const dimensions = (cells: readonly Cell[]): Cell => [Math.max(...cells.map(c => c[0])) + 1, Math.max(...cells.map(c => c[1])) + 1];
export function normalize(cells: readonly Cell[]): Cell[] {
  if (!cells.length) return [];
  const x = Math.min(...cells.map(c => c[0])), y = Math.min(...cells.map(c => c[1]));
  return cells.map(c => [c[0] - x, c[1] - y] as Cell).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}
export function rotateCells(cells: readonly Cell[]): Cell[] { return normalize(cells.map(([x, y]) => [-y, x])); }
export function components(cells: readonly Cell[]): Cell[][] {
  const remaining = new Map(cells.map(c => [key(c), c])), result: Cell[][] = [];
  while (remaining.size) {
    const first = remaining.values().next().value!; remaining.delete(key(first));
    const queue = [first];
    for (let i = 0; i < queue.length; i++) {
      const [x, y] = queue[i];
      for (const n of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]] as Cell[]) {
        if (remaining.has(key(n))) { queue.push(n); remaining.delete(key(n)); }
      }
    }
    result.push(queue);
  }
  return result;
}
export function split(cells: readonly Cell[], axis: 'x' | 'y', line: number): Cell[][] {
  const a = axis === 'x' ? 0 : 1;
  return [cells.filter(c => c[a] < line), cells.filter(c => c[a] >= line)].flatMap(components).map(normalize);
}
const validCells = (cells: readonly Cell[]) => cells.length > 0 && cells.every(c => c.length === 2 && c.every(Number.isInteger) && c.every(n => n >= 0)) && new Set(cells.map(key)).size === cells.length && components(cells).length === 1;
export class GameEngine {
  readonly size: number;
  private history: State[] = [];
  readonly targets: Map<string, number>;
  readonly goals: Goals;
  state: State;
  constructor(size: number, pieces: Piece[], cuts: number, rules: Rules = {}) {
    this.size = size;
    if (!Number.isInteger(size) || size < 1 || size > 6 || !Number.isInteger(cuts) || cuts < 0) throw new Error('Invalid board');
    if (new Set(pieces.map(p => p.id)).size !== pieces.length || pieces.some(p => !p.id || !validCells(p.cells) || !Number.isInteger(p.color) || p.color < 0 || p.color > 0xffffff)) throw new Error('Invalid pieces');
    this.targets = new Map((rules.targets ?? []).map(t => [key(t.cell), t.color]));
    this.goals = { ...rules.goals };
    this.state = structuredClone({ pieces, cuts, moves: 0, serial: 0, actions: { cut: 0, paint: 0, glue: 0, thaw: 0, freeze: 0 } });
    if (this.state.pieces.some(p => p.position && !this.fits(p.id, p.position))) throw new Error('Invalid placement');
  }
  private save() { this.history.push(structuredClone(this.state)); this.state.moves++; }
  piece(id: string) { return this.state.pieces.find(p => p.id === id); }
  fits(id: string, pos: Cell, cells = this.piece(id)?.cells, color = this.piece(id)?.color): boolean {
    if (!cells || !pos.every(Number.isInteger)) return false;
    const occupied = new Set<string>();
    for (const q of this.state.pieces) if (q.id !== id && q.position) for (const c of q.cells) occupied.add(key([c[0] + q.position[0], c[1] + q.position[1]]));
    return cells.every(c => {
      const x = c[0] + pos[0], y = c[1] + pos[1], k = key([x, y]);
      return x >= 0 && y >= 0 && x < this.size && y < this.size && !occupied.has(k) && (!this.targets.has(k) || this.targets.get(k) === color);
    });
  }
  snap(id: string, x: number, y: number, previous: Cell | null = null): Cell | null {
    if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
    let best: Cell | null = null, distance = .78;
    for (let j = Math.round(y) - 1; j <= Math.round(y) + 1; j++) for (let i = Math.round(x) - 1; i <= Math.round(x) + 1; i++) {
      const d = Math.hypot(i - x, j - y);
      if (d <= distance && this.fits(id, [i, j])) { best = [i, j]; distance = d; }
    }
    if (best && previous && this.fits(id, previous) && Math.hypot(previous[0] - x, previous[1] - y) <= Math.min(.78, distance + .1)) return previous;
    return best;
  }
  place(id: string, pos: Cell | null): boolean {
    const p = this.piece(id);
    if (!p || p.frozen || (pos && !this.fits(id, pos))) return false;
    if (key(p.position ?? [-99, -99]) === key(pos ?? [-99, -99])) return false;
    this.save(); p.position = pos ? [...pos] as Cell : null; return true;
  }
  cut(id: string, axis: 'x' | 'y', line: number): boolean {
    const p = this.piece(id), a = axis === 'x' ? 0 : 1;
    if (!p || p.position || p.frozen || !p.cuttable || this.state.cuts <= 0 || !Number.isInteger(line) || !p.cells.some(c => c[a] < line) || !p.cells.some(c => c[a] >= line)) return false;
    const parts = split(p.cells, axis, line);
    if (parts.length < 2) return false;
    this.save(); this.state.cuts--; this.state.actions.cut++;
    this.state.pieces.splice(this.state.pieces.indexOf(p), 1, ...parts.map(cells => ({ ...p, id: p.id + '.' + (++this.state.serial), cells, position: null })));
    return true;
  }
  rotate(id: string): boolean {
    const p = this.piece(id); if (!p || p.position || p.frozen) return false;
    const cells = rotateCells(p.cells); if (JSON.stringify(cells) === JSON.stringify(p.cells)) return false;
    this.save(); p.cells = cells; return true;
  }
  paint(id: string, color: number): boolean {
    const p = this.piece(id);
    if (!p || p.frozen || !Number.isInteger(color) || color < 0 || color > 0xffffff || p.color === color || (p.position && !this.fits(id, p.position, p.cells, color))) return false;
    this.save(); p.color = color; this.state.actions.paint++; return true;
  }
  freeze(id: string): boolean {
    const p = this.piece(id); if (!p) return false;
    this.save(); p.frozen = !p.frozen; this.state.actions[p.frozen ? 'freeze' : 'thaw']++; return true;
  }
  glue(first: string, second: string, offset?: Cell): string | null {
    const a = this.piece(first), b = this.piece(second);
    if (!a || !b || a === b || a.frozen || b.frozen || a.color !== b.color || Boolean(a.position) !== Boolean(b.position)) return null;
    const delta: Cell = a.position && b.position ? [b.position[0] - a.position[0], b.position[1] - a.position[1]] : offset ?? [dimensions(a.cells)[0], 0];
    const combined: Cell[] = [...a.cells, ...b.cells.map(([x, y]) => [x + delta[0], y + delta[1]] as Cell)];
    if (new Set(combined.map(key)).size !== combined.length || components(combined).length !== 1) return null;
    const min: Cell = [Math.min(...combined.map(c => c[0])), Math.min(...combined.map(c => c[1]))];
    this.save();
    const id = 'glue.' + (++this.state.serial);
    this.state.pieces = this.state.pieces.filter(p => p !== a && p !== b);
    this.state.pieces.push({ id, cells: normalize(combined), color: a.color, position: a.position ? [a.position[0] + min[0], a.position[1] + min[1]] : null, cuttable: a.cuttable && b.cuttable });
    this.state.actions.glue++; return id;
  }
  undo(): boolean { const old = this.history.pop(); if (!old) return false; this.state = old; return true; }
  get canUndo() { return this.history.length > 0; }
  get filled() { return this.state.pieces.reduce((n, p) => n + (p.position ? p.cells.length : 0), 0); }
  get won() { return this.filled === this.size ** 2 && Object.entries(this.goals).every(([goal, count]) => this.state.actions[goal as keyof Counters] >= count!); }
}

