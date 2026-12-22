import { normalize, rotateCells, type Cell, type Goals, type Piece, type Rules } from './GameEngine.ts';
export const COLORS = [0xb653ef, 0x85d63b, 0xffc42f, 0xff68a4, 0x39b6f6, 0xff8945];
export const COLOR_NAMES = ['Лаванда', 'Лайм', 'Мёд', 'Клубника', 'Небо', 'Персик'];
export type Level = { id: string; title: string; description: string; size: number; pieces: Piece[]; cuts: number; rules: Rules; par: number };
const layouts = [
  ['AAAA', 'BBBB', 'CCCC', 'DDDD'],
  ['AABB', 'AABB', 'CCDD', 'CCDD'],
  ['AAAB', 'ACBB', 'CCBD', 'CDDD'],
  ['AAAB', 'ABBB', 'CCDD', 'CCDD'],
  ['AABB', 'ACCB', 'DCCD', 'DDDD'],
  ['AAAB', 'ACBB', 'CCDD', 'CDDD'],
  ['ABBB', 'AABB', 'ACDD', 'CCDD'],
  ['AAAB', 'ACBB', 'DCCD', 'DDDD'],
  ['AABB', 'ACBB', 'ACDD', 'CCDD'],
  ['AAAB', 'AABB', 'DCCB', 'DDCC'],
];
const titles = ['Добро пожаловать', 'Первый разрез', 'Характерные формы', 'Поворот событий', 'Капля цвета', 'Вместе теплее', 'Лёд тронулся', 'Тонкая работа', 'Сладкая мозаика', 'Мастер Cup-Fit'];
const descriptions = [
  'Заполни чашку. Перетаскивай фигурки или выбери фигурку и нажми Enter.',
  'У фиолетовой фигурки лишний край. Выбери её и проведи ножницами по линии.',
  'Все формы разные. Поверни фигурку кнопкой ↻ или клавишей R.',
  'Сначала отдели лишнее, затем подбери повороты. Обрезки можно оставить на столе.',
  'Цветные точки в чашке подсказывают оттенок. Перекрась фигурку кистью.',
  'Заполни чашку и склей две соседние фиолетовые фигурки: клей → вторая фигурка.',
  'Фигурка во льду! Выбери её и нажми снежинку, чтобы разморозить.',
  'Два лишних края и только два разреза. Ножницы работают только на столе.',
  'Разморозь, подбери цвет и отдели лишнее. Затем заполни всю чашку.',
  'Финальный рецепт: разрезы, цвет, разморозка и одна склейка в чашке.',
];
export function fromLayout(rows: string[], id: string, title: string): Level {
  const groups = new Map<string, Cell[]>();
  rows.forEach((row, y) => [...row].forEach((letter, x) => { const cells = groups.get(letter) ?? []; cells.push([x, y]); groups.set(letter, cells); }));
  return { id, title, size: rows.length, description: 'Уложи все фигурки в чашку.', pieces: [...groups.values()].map((cells, i) => ({ id: 'p' + i, cells: normalize(cells), color: COLORS[i % COLORS.length], position: null, cuttable: true })), cuts: 0, rules: {}, par: groups.size + 5 };
}
function addExcess(p: Piece) {
  const width = Math.max(...p.cells.map(c => c[0])) + 1, edge = p.cells.find(c => c[0] === width - 1)!;
  p.cells = [...p.cells, [width, edge[1]]];
}
export function level(index: number): Level {
  if (!Number.isInteger(index) || index < 0 || index >= 10) throw new Error('Unknown level');
  const l = fromLayout(layouts[index], 'campaign-' + (index + 1), titles[index]);
  l.description = descriptions[index];
  const goals: Goals = {};
  if ([1, 3, 7, 8, 9].includes(index)) { addExcess(l.pieces[0]); l.cuts = 1; goals.cut = 1; }
  if ([7, 9].includes(index)) { addExcess(l.pieces[3]); l.cuts++; goals.cut = 2; }
  if ([4, 8, 9].includes(index)) {
    const p = l.pieces[2], target = p.color;
    l.rules.targets = [];
    layouts[index].forEach((row, y) => [...row].forEach((letter, x) => { if (letter === 'C') l.rules.targets!.push({ cell: [x, y], color: target }); }));
    p.color = COLORS[4]; goals.paint = 1;
  }
  if ([5, 9].includes(index)) { l.pieces[1].color = l.pieces[0].color; goals.glue = 1; }
  if ([6, 8, 9].includes(index)) { l.pieces[1].frozen = true; goals.thaw = 1; }
  l.rules.goals = goals;
  if (index >= 2) l.pieces.forEach((p, i) => { for (let r = 0; r < (i + index) % 4; r++) p.cells = rotateCells(p.cells); });
  l.par = l.pieces.length * 3 + l.cuts + Object.values(goals).reduce((a, b) => a + b, 0) + 4;
  return l;
}
/** Seeded connected partition: reverse construction guarantees a tiling without a solver oracle. */
export function generateLevel(seed: number): Level {
  let state = seed >>> 0;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  const rows = Array.from({ length: 4 }, () => Array<string>(4).fill(''));
  const seeds: Cell[] = [[0, 0], [3, 0], [0, 3], [3, 3], [1, 1]];
  seeds.forEach(([x, y], i) => { rows[y][x] = String.fromCharCode(65 + i); });
  while (rows.some(row => row.includes(''))) {
    const options: { x: number; y: number; letter: string }[] = [];
    rows.forEach((row, y) => row.forEach((letter, x) => { if (!letter) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const next = rows[y + dy]?.[x + dx]; if (next) options.push({ x, y, letter: next }); } }));
    const choice = options[Math.floor(random() * options.length)]; rows[choice.y][choice.x] = choice.letter;
  }
  const l = fromLayout(rows.map(row => row.join('')), 'generated-' + (seed >>> 0), 'Свободная мозаика');
  l.pieces.forEach(p => { const rotations = Math.floor(random() * 4); for (let i = 0; i < rotations; i++) p.cells = rotateCells(p.cells); });
  l.description = 'Новая мозаика из пяти фигурок. У каждой есть своё место.';
  return l;
}

