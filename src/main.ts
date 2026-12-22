import './style.css';
import * as THREE from 'three';
import { GameEngine, dimensions, type Cell } from './core/GameEngine.ts';
import { level, generateLevel, COLORS, COLOR_NAMES, type Level } from './core/Levels.ts';
import { solve, applyAction, type Action } from './core/Solver.ts';
import { ProgressStore } from './core/Progress.ts';
import { createScene, disposeGroup, BOARD_ORIGIN } from './rendering/Scene.ts';
import { makePiece } from './rendering/PieceGeometry.ts';
import { createScissors } from './rendering/Scissors.ts';
import { createCharacter, type Mood } from './characters/Character.ts';
import { BrowserPlatform } from './platform/Platform.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const canvasHost = $('game'), modal = $<HTMLDialogElement>('modal');
let storage: Storage | null = null; try { storage = window.localStorage; } catch { /* Private mode. */ }
const progress = new ProgressStore(storage), platform = new BrowserPlatform();
void platform.init();
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
let world: ReturnType<typeof createScene>;
try { world = createScene(canvasHost); } catch {
  canvasHost.innerHTML = '<div class="error-box"><h2>Чашке нужен WebGL 2</h2>Включи аппаратное ускорение в браузере и обнови страницу.</div>';
  throw new Error('WebGL 2 is unavailable');
}
const { scene, camera, renderer } = world, canvas = renderer.domElement;
canvas.tabIndex = 0;
const scissors = createScissors(scene), ray = new THREE.Raycaster();
const views = new Map<string, THREE.Group>(), characters = new Map<string, ReturnType<typeof createCharacter>>();
const homes = new Map<string, { position: THREE.Vector3; scale: number }>();
let current = progress.data.current, spec: Level = level(current), game = new GameEngine(4, spec.pieces, spec.cuts, spec.rules);
let selected: string | null = null, mode: 'move' | 'cut' | 'paint' | 'glue' = 'move', hints = 0, wonHandled = false, busy = false, generation = 0;
let needsRender = true;
world.onResize(() => { needsRender = true; });
let keyboardCell: Cell = [0, 0], gaze: THREE.Vector2 | null = null, ghost: THREE.Group | null = null, guide: THREE.Line | null = null;
let toastTimer: ReturnType<typeof setTimeout>, cutTimer: ReturnType<typeof setTimeout> | null = null;
let audio: AudioContext | null = null;
type Drag = { id: string; pid: number; anchor: THREE.Vector3; start: Cell; moved: boolean; candidate: Cell | null };
type CutDrag = { id: string; pid: number; start: THREE.Vector3; startScreen: Cell; axis: 'x' | 'y'; line: number };
let drag: Drag | null = null, cutDrag: CutDrag | null = null;
function toast(message: string) {
  $('toast').textContent = message; $('toast').classList.add('show');
  clearTimeout(toastTimer); toastTimer = setTimeout(() => $('toast').classList.remove('show'), 3200);
}
function sound(success = false) {
  if (!progress.data.sound) return;
  try {
    audio ??= new AudioContext(); if (audio.state === 'suspended') void audio.resume();
    const oscillator = audio.createOscillator(), gain = audio.createGain(), now = audio.currentTime;
    oscillator.type = 'sine'; oscillator.frequency.setValueAtTime(success ? 660 : 430, now);
    oscillator.frequency.exponentialRampToValueAtTime(success ? 990 : 540, now + .09);
    gain.gain.setValueAtTime(.035, now); gain.gain.exponentialRampToValueAtTime(.0001, now + .15);
    oscillator.connect(gain); gain.connect(audio.destination); oscillator.start(); oscillator.stop(now + .16);
  } catch { /* Audio is optional. */ }
}
function react(id: string, mood: Mood, duration = 1100) { characters.get(id)?.setMood(mood, duration); }
function clearPreview() { needsRender = true; if (ghost) { disposeGroup(ghost); ghost = null; } if (guide) { disposeGroup(guide); guide = null; } scissors.hide(); }
function pointer(e: PointerEvent, height: number) {
  const rect = canvas.getBoundingClientRect();
  ray.setFromCamera(new THREE.Vector2((e.clientX - rect.left) / rect.width * 2 - 1, -(e.clientY - rect.top) / rect.height * 2 + 1), camera);
  return ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -height), new THREE.Vector3());
}
function preview(position: Cell, valid: boolean) {
  needsRender = true;
  if (ghost) disposeGroup(ghost); ghost = new THREE.Group();
  const p = selected && game.piece(selected); if (!p) return;
  const material = new THREE.MeshBasicMaterial({ color: valid ? 0x7dc667 : 0xf37880, transparent: true, opacity: .58, depthWrite: false });
  const geometry = new THREE.PlaneGeometry(.91, .91); geometry.rotateX(-Math.PI / 2);
  for (const [x, y] of p.cells) {
    const mesh = new THREE.Mesh(geometry, material); mesh.position.set(BOARD_ORIGIN.x + position[0] + x + .5, .451, BOARD_ORIGIN.y + position[1] + y + .5); ghost.add(mesh);
  }
  scene.add(ghost);
}
function showCut(axis: 'x' | 'y', line: number) {
  needsRender = true;
  if (guide) { disposeGroup(guide); guide = null; }
  const p = selected && game.piece(selected), view = selected && views.get(selected); if (!p || !view || p.position) return;
  const [w, h] = dimensions(p.cells), s = view.scale.x, elevation = view.position.y + .5 * s;
  const start = new THREE.Vector3(view.position.x + (axis === 'x' ? line - w / 2 : -w / 2 - .25) * s, elevation, view.position.z + (axis === 'y' ? line - h / 2 : -h / 2 - .25) * s);
  const end = start.clone(); if (axis === 'x') end.z += (h + .5) * s; else end.x += (w + .5) * s;
  guide = new THREE.Line(new THREE.BufferGeometry().setFromPoints([start, end]), new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: .09, gapSize: .06, depthTest: false }));
  guide.computeLineDistances(); guide.renderOrder = 5; scene.add(guide); scissors.show(end, axis === 'x' ? 0 : -Math.PI / 2);
}
function cutSettings() {
  const axis = $<HTMLSelectElement>('cut-axis').value as 'x' | 'y';
  const p = selected && game.piece(selected), count = p ? dimensions(p.cells)[axis === 'x' ? 0 : 1] : 0;
  const lines = $<HTMLSelectElement>('cut-line'), before = Number(lines.value) || 1;
  lines.replaceChildren();
  for (let i = 1; i < count; i++) { const option = new Option(String(i), String(i)); lines.add(option); }
  lines.value = String(Math.max(1, Math.min(count - 1, before)));
  $<HTMLButtonElement>('cut-apply').disabled = count <= 1 || busy;
  if (count > 1) showCut(axis, Number(lines.value)); else clearPreview();
}
function updateUI() {
  needsRender = true;
  const p = selected && game.piece(selected);
  $('level-title').textContent = spec.title;
  $('level-menu').textContent = current < 0 ? 'СВОБОДНАЯ ИГРА ▾' : 'УРОВЕНЬ ' + String(current + 1).padStart(2, '0') + ' / 10 ▾';
  $('coins').textContent = String(progress.data.coins);
  $('fill-label').textContent = game.filled + ' / 16'; $('fill-bar').style.width = game.filled / 16 * 100 + '%';
  $('cut-count').textContent = String(game.state.cuts);
  $('selection-label').textContent = p ? (p.frozen ? 'Во льду · нажми ❄' : mode === 'glue' ? 'Выбери соседа того же цвета' : 'Фигурка ' + (game.state.pieces.indexOf(p) + 1) + ' · ' + p.cells.length + ' кл.') : 'Выбери фигурку';
  $('instruction').textContent = mode === 'cut' ? 'Проведи поперёк фигурки или выбери линию внизу' : mode === 'glue' ? 'Выбери соседнюю фигурку такого же цвета' : mode === 'paint' ? 'Выбери оттенок в палитре' : spec.description;
  for (const id of ['rotate', 'scissors', 'glue', 'paint', 'freeze', 'return']) {
    const button = $<HTMLButtonElement>(id);
    button.disabled = !p || busy || (id !== 'freeze' && Boolean(p.frozen)) || ((id === 'rotate' || id === 'scissors') && Boolean(p.position)) || (id === 'scissors' && (!game.state.cuts || !p.cuttable)) || (id === 'return' && !p.position);
  }
  $<HTMLButtonElement>('undo').disabled = !game.canUndo || busy; $<HTMLButtonElement>('hint').disabled = busy || game.won;
  $('cut-options').hidden = mode !== 'cut'; $('paint-options').hidden = mode !== 'paint';
  for (const [id, value] of [['scissors', 'cut'], ['paint', 'paint'], ['glue', 'glue']]) { $(id).classList.toggle('active', mode === value); $(id).setAttribute('aria-pressed', String(mode === value)); }
  $('sound').textContent = progress.data.sound ? '♪' : '♩'; $('sound').setAttribute('aria-label', progress.data.sound ? 'Выключить звук' : 'Включить звук');
  const list = $('piece-list'); list.replaceChildren();
  game.state.pieces.forEach((piece, i) => {
    const button = document.createElement('button'); button.className = 'piece-chip' + (piece.id === selected ? ' selected' : '') + (piece.position ? ' placed' : '');
    button.style.backgroundColor = '#' + piece.color.toString(16).padStart(6, '0'); button.textContent = piece.frozen ? '❄' : String(i + 1);
    button.dataset.pieceId = piece.id; button.setAttribute('aria-label', 'Фигурка ' + (i + 1) + ', ' + piece.cells.length + ' клеток' + (piece.frozen ? ', заморожена' : '')); button.setAttribute('aria-pressed', String(piece.id === selected));
    button.onclick = () => select(piece.id); list.append(button);
  });
  for (const [id, view] of views) { const mat = (view.userData.body as THREE.Mesh).material as THREE.MeshPhysicalMaterial; mat.emissive.setHex(id === selected ? 0x4c285f : 0); mat.emissiveIntensity = id === selected ? .18 : 0; }
  world.setTheme(progress.data.theme === 'berry');
  canvas.dataset.filled = String(game.filled); canvas.dataset.won = String(game.won); canvas.dataset.level = spec.id; canvas.dataset.selected = selected ?? '';
  if (!progress.persistent) $('bottom-note').textContent = 'Прогресс хранится только до закрытия страницы: хранилище браузера недоступно.';
}
function redraw() {
  clearPreview(); views.forEach(disposeGroup); views.clear(); characters.clear(); homes.clear();
  const loose = game.state.pieces.filter(p => !p.position), cols = loose.length <= 4 ? 2 : 3, rows = Math.ceil(loose.length / cols), cellWidth = 5.3 / cols, rowDepth = Math.min(1.45, 2.8 / Math.max(1, rows));
  let i = 0;
  for (const p of game.state.pieces) {
    const view = makePiece(p.cells, p.color, p.frozen), [w, h] = dimensions(p.cells); view.userData.id = p.id;
    if (p.position) { view.position.set(BOARD_ORIGIN.x + p.position[0] + w / 2, .465, BOARD_ORIGIN.y + p.position[1] + h / 2); }
    else {
      const scale = Math.min(.61, (cellWidth - .2) / w, (rowDepth - .2) / h);
      view.scale.setScalar(scale); view.position.set((i % cols - (cols - 1) / 2) * cellWidth, .09, 1.65 + Math.floor(i / cols) * rowDepth); i++;
    }
    homes.set(p.id, { position: view.position.clone(), scale: view.scale.x }); scene.add(view); views.set(p.id, view); characters.set(p.id, createCharacter(view, p, reducedMotion));
  }
  if (selected && !game.piece(selected)) selected = null;
  updateUI(); if (mode === 'cut') cutSettings(); checkWin();
}
function select(id: string) {
  if (busy) return;
  if (mode === 'glue' && selected && selected !== id) {
    const combined = game.glue(selected, id);
    if (!combined) { toast('Нужны соседние фигурки одного цвета, обе на столе или обе в чашке.'); react(id, 'scared'); return; }
    selected = combined; mode = 'move'; sound(true); redraw(); react(combined, 'laugh'); return;
  }
  selected = id; keyboardCell = [0, 0]; clearPreview(); react(id, mode === 'cut' ? 'scared' : 'curious', 3000); sound(); updateUI(); if (mode === 'cut') cutSettings();
}
function setMode(next: typeof mode) { if (!selected || busy) return; mode = mode === next ? 'move' : next; clearPreview(); updateUI(); if (mode === 'cut') { react(selected, 'scared'); cutSettings(); } }
function cancelInteraction() {
  const pid = drag?.pid ?? cutDrag?.pid; drag = null; cutDrag = null;
  if (pid !== undefined && canvas.hasPointerCapture(pid)) canvas.releasePointerCapture(pid);
  clearPreview();
  for (const [id, home] of homes) { const view = views.get(id); if (view) { view.position.copy(home.position); view.scale.setScalar(home.scale); } }
}
function performCut(id: string, axis: 'x' | 'y', line: number) {
  const p = game.piece(id), a = axis === 'x' ? 0 : 1;
  if (busy || !p || p.position || p.frozen || !game.state.cuts || !Number.isInteger(line) || !p.cells.some(c => c[a] < line) || !p.cells.some(c => c[a] >= line)) { toast('Выбери линию между клетками фигурки на столе.'); return; }
  busy = true; const version = generation; react(id, 'scared', 600); showCut(axis, line); scissors.snip(performance.now()); updateUI();
  cutTimer = setTimeout(() => {
    cutTimer = null; if (version !== generation) return; busy = false;
    if (game.cut(id, axis, line)) { selected = null; mode = 'move'; sound(true); redraw(); toast('Хрум! Обрезки можно оставить на столе.'); } else { clearPreview(); updateUI(); }
  }, reducedMotion ? 20 : 430);
}
canvas.addEventListener('pointerdown', e => {
  if (busy || modal.open || drag || cutDrag || game.won || e.button !== 0) return;
  pointer(e, .5);
  const hit = ray.intersectObjects([...views.values()], true)[0];
  let root: THREE.Object3D | null = hit?.object ?? null; while (root && !root.userData.id) root = root.parent;
  if (!root && mode !== 'cut') return;
  const id = (root?.userData.id as string | undefined) ?? selected; if (!id) return;
  const gluing = mode === 'glue' && selected && selected !== id;
  select(id); if (gluing) return;
  const p = game.piece(id)!, view = views.get(id)!;
  if (p.frozen) { toast('Сначала разморозь фигурку кнопкой ❄.'); return; }
  if (mode === 'paint' || mode === 'glue') return;
  if (mode === 'cut') {
    if (p.position) { toast('Верни фигурку на стол перед разрезом.'); return; }
    const start = pointer(e, view.position.y + .38 * view.scale.x); if (!start) return;
    cutDrag = { id, pid: e.pointerId, start, startScreen: [e.clientX, e.clientY], axis: $<HTMLSelectElement>('cut-axis').value as 'x' | 'y', line: Number($<HTMLSelectElement>('cut-line').value) || 1 };
  } else {
    if (!hit) return; const local = view.worldToLocal(hit.point.clone());
    drag = { id, pid: e.pointerId, anchor: local, start: [e.clientX, e.clientY], moved: false, candidate: null };
  }
  canvas.setPointerCapture(e.pointerId); e.preventDefault();
});
canvas.addEventListener('pointermove', e => {
  const hit = pointer(e, 1.32); if (hit) { gaze = new THREE.Vector2(hit.x, hit.z); needsRender = true; }
  if (drag && drag.pid === e.pointerId) {
    if (!hit) return;
    if (!drag.moved && Math.hypot(e.clientX - drag.start[0], e.clientY - drag.start[1]) < 5) return;
    drag.moved = true;
    const view = views.get(drag.id)!, p = game.piece(drag.id)!, [w, h] = dimensions(p.cells);
    view.scale.setScalar(1); view.position.set(hit.x - drag.anchor.x, .9, hit.z - drag.anchor.z);
    const x = view.position.x - w / 2 - BOARD_ORIGIN.x, y = view.position.z - h / 2 - BOARD_ORIGIN.y;
    drag.candidate = game.snap(drag.id, x, y, drag.candidate);
    const rounded: Cell = [Math.round(x), Math.round(y)];
    if (x > -1.5 && x < 4.5 && y > -1.5 && y < 4.5) preview(drag.candidate ?? rounded, Boolean(drag.candidate)); else if (ghost) { disposeGroup(ghost); ghost = null; }
  } else if (cutDrag && cutDrag.pid === e.pointerId) {
    const view = views.get(cutDrag.id)!, p = game.piece(cutDrag.id)!, point = pointer(e, view.position.y + .38 * view.scale.x); if (!point) return;
    const dx = point.x - cutDrag.start.x, dz = point.z - cutDrag.start.z, axis = Math.abs(dz) > Math.abs(dx) ? 'x' : 'y', [w, h] = dimensions(p.cells);
    const raw = axis === 'x' ? ((point.x + cutDrag.start.x) / 2 - view.position.x) / view.scale.x + w / 2 : ((point.z + cutDrag.start.z) / 2 - view.position.z) / view.scale.x + h / 2;
    cutDrag.axis = axis; cutDrag.line = Math.max(1, Math.min((axis === 'x' ? w : h) - 1, Math.round(raw))); showCut(axis, cutDrag.line);
  }
});
function finishPointer(e: PointerEvent, cancelled: boolean) {
  if (cutDrag?.pid === e.pointerId) {
    const cut = cutDrag; cutDrag = null;
    if (!cancelled && Math.hypot(e.clientX - cut.startScreen[0], e.clientY - cut.startScreen[1]) > 18) performCut(cut.id, cut.axis, cut.line);
    else { clearPreview(); if (mode === 'cut') cutSettings(); }
  }
  if (drag?.pid === e.pointerId) {
    const d = drag; drag = null;
    if (!cancelled && d.moved) {
      if (d.candidate && game.place(d.id, d.candidate)) { sound(true); platform.feedback('success'); redraw(); react(d.id, 'laugh'); }
      else if (!d.candidate && views.get(d.id)!.position.z > .8 && game.piece(d.id)!.position) { game.place(d.id, null); redraw(); }
      else { redraw(); react(d.id, 'scared'); toast(d.candidate ? 'Фигурка уже здесь.' : 'Здесь не помещается. Попробуй повернуть фигурку.'); }
    } else { redraw(); }
  }
  if (canvas.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
}
canvas.addEventListener('pointerup', e => finishPointer(e, false));
canvas.addEventListener('pointercancel', e => finishPointer(e, true));
canvas.addEventListener('lostpointercapture', e => { if (drag?.pid === e.pointerId || cutDrag?.pid === e.pointerId) finishPointer(e, true); });
document.addEventListener('visibilitychange', () => { if (document.hidden) cancelInteraction(); });
window.addEventListener('blur', cancelInteraction);
function mutate(action: () => boolean, message = '') { if (busy) return; cancelInteraction(); if (action()) { sound(true); redraw(); if (selected) react(selected, 'laugh'); } else if (message) toast(message); }
$('rotate').onclick = () => mutate(() => Boolean(selected && game.rotate(selected)), 'Поворачивать можно размороженную фигурку на столе.');
$('return').onclick = () => mutate(() => Boolean(selected && game.place(selected, null)));
$('freeze').onclick = () => mutate(() => Boolean(selected && game.freeze(selected)));
$('scissors').onclick = () => setMode('cut'); $('paint').onclick = () => setMode('paint'); $('glue').onclick = () => setMode('glue');
$('undo').onclick = () => { if (busy) return; cancelInteraction(); mode = 'move'; selected = null; if (game.undo()) { wonHandled = false; redraw(); } };
$('reset').onclick = () => load(spec, current);
$('cut-axis').onchange = cutSettings; $('cut-line').onchange = () => showCut($<HTMLSelectElement>('cut-axis').value as 'x' | 'y', Number($<HTMLSelectElement>('cut-line').value));
$('cut-apply').onclick = () => { if (selected) performCut(selected, $<HTMLSelectElement>('cut-axis').value as 'x' | 'y', Number($<HTMLSelectElement>('cut-line').value)); };
COLORS.forEach((color, i) => {
  const button = document.createElement('button'); button.style.background = '#' + color.toString(16); button.setAttribute('aria-label', 'Цвет: ' + COLOR_NAMES[i]); button.dataset.color = String(color);
  button.onclick = () => mutate(() => Boolean(selected && game.paint(selected, color)), 'Этот цвет уже выбран или не подходит цветным клеткам чашки.'); $('paint-options').append(button);
});
$('sound').onclick = () => { progress.data.sound = !progress.data.sound; progress.save(); sound(); updateUI(); };
document.addEventListener('keydown', e => {
  if (modal.open || busy || /INPUT|SELECT|TEXTAREA/.test((e.target as HTMLElement).tagName)) return;
  const k = e.key.toLowerCase();
  if (k === 'escape') { cancelInteraction(); mode = 'move'; selected = null; updateUI(); return; }
  if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); $('undo').click(); return; }
  if (!selected || drag || cutDrag) return;
  if (k === 'r') { e.preventDefault(); $('rotate').click(); }
  else if (k === 'c') $('scissors').click();
  else if (k === 'g') $('glue').click();
  else if (k === 'p') $('paint').click();
  else if (k === 'f') $('freeze').click();
  else if (k === 'backspace') { e.preventDefault(); $('return').click(); }
  else if (e.key.startsWith('Arrow')) {
    e.preventDefault(); const [x, y] = keyboardCell;
    keyboardCell = [THREE.MathUtils.clamp(x + (k === 'arrowright' ? 1 : k === 'arrowleft' ? -1 : 0), 0, 3), THREE.MathUtils.clamp(y + (k === 'arrowdown' ? 1 : k === 'arrowup' ? -1 : 0), 0, 3)];
    preview(keyboardCell, game.fits(selected, keyboardCell));
  } else if (k === 'enter' && mode === 'move') {
    e.preventDefault(); mutate(() => Boolean(selected && game.place(selected, keyboardCell)), 'Эта клетка занята, цвет не совпадает или фигурка выходит за край.');
  }
});
function openModal(html: string) { cancelInteraction(); $('modal-content').innerHTML = html; if (!modal.open) modal.showModal(); }
$('modal-close').onclick = () => modal.close();
modal.addEventListener('click', e => { if (e.target === modal) { const rect = modal.getBoundingClientRect(); if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom) modal.close(); } });
function menu() {
  const tiles = Array.from({ length: 10 }, (_, i) => '<button class="level-tile' + (i === current ? ' current' : '') + '" data-level="' + i + '" ' + (i > progress.data.unlocked ? 'disabled' : '') + ' aria-label="Уровень ' + (i + 1) + '">' + (i > progress.data.unlocked ? '·' : i + 1) + '<small>' + (progress.data.stars[i] ? '★'.repeat(progress.data.stars[i]) : '☆') + '</small></button>').join('');
  openModal('<div class="modal-kicker">ТВОЯ МАЛЕНЬКАЯ КОЛЛЕКЦИЯ</div><h2 id="modal-title">Десять чашек счастья</h2><div class="level-grid">' + tiles + '</div><button class="secondary" id="free-play">✦ Свободная мозаика</button><p>Новые уровни открываются после победы. Прогресс сохраняется в этом браузере.</p>');
  document.querySelectorAll<HTMLButtonElement>('[data-level]').forEach(button => { button.onclick = () => { const index = Number(button.dataset.level); if (progress.select(index)) { modal.close(); load(level(index), index); } }; });
  $('free-play').onclick = () => { modal.close(); load(generateLevel(randomSeed()), -1); };
}
function randomSeed() { const values = new Uint32Array(1); crypto.getRandomValues(values); return values[0]; }
$('levels').onclick = menu; $('level-menu').onclick = menu;
$('help').onclick = () => openModal('<div class="modal-kicker">ОЧЕНЬ ПРИЯТНО ПОЗНАКОМИТЬСЯ</div><h2 id="modal-title">Дай каждому место</h2><p>Заполни все 16 клеток чашки. Перетаскивай фигурки мышью или пальцем. Зелёная подсветка — можно отпустить, розовая — здесь тесно.</p><p><b>✂ Ножницы.</b> Выбери фигурку на столе, включи ножницы и проведи поперёк неё. Можно выбрать направление и линию кнопками. Обрезки разрешено оставить.</p><p><b>♧ Клей.</b> Выбери фигурку, включи клей, затем выбери соседнюю фигурку того же цвета. В чашке они должны соприкасаться; на столе вторая приклеится справа.</p><p><b>◐ Краска.</b> Цветные точки на дне требуют такого же цвета фигурки.<br><b>❄ Лёд.</b> Фиксирует фигурку. Повторное нажатие размораживает.</p><p>Клавиатура: выбери фигурку кнопкой с номером. <span class="keycap">R</span> поворачивает, стрелки выбирают клетку от верхнего левого угла, <span class="keycap">Enter</span> ставит, <span class="keycap">Backspace</span> возвращает на стол. <span class="keycap">Ctrl/⌘ Z</span> отменяет. Всё можно отменить.</p><button class="primary" id="help-done">Давай играть</button>');
modal.addEventListener('click', e => { if ((e.target as HTMLElement).id === 'help-done') modal.close(); });
$('shop').onclick = showShop;
function showShop() {
  const owned = progress.data.ownedThemes.includes('berry');
  openModal('<div class="modal-kicker">ТОЛЬКО ИГРОВЫЕ МОНЕТЫ</div><h2 id="modal-title">Лавка настроения</h2><p>У тебя <b>' + progress.data.coins + ' монет</b>. Это демонстрация: реальных платежей и настоящей рекламы здесь нет.</p><div class="shop-card"><h3>Ягодная чашка</h3><p>Нежный розовый оттенок чашки и подноса.</p><button id="buy-theme">' + (owned ? 'Сменить оформление' : 'Выбрать · 120 монет') + '</button></div><div class="shop-card"><h3>Демонстрационная награда</h3><p>25 монет за имитацию рекламной награды. Доступна раз в минуту.</p><button id="demo-reward">Получить 25 монет · демо</button></div>');
  $('buy-theme').onclick = () => { if (progress.buyTheme()) { updateUI(); showShop(); } else toast('Нужно 120 монет. Проходи уровни или получи демонаграду.'); };
  $('demo-reward').onclick = async () => { const button = $<HTMLButtonElement>('demo-reward'); button.disabled = true; const accepted = await platform.rewardDemo(); if (accepted && progress.demoReward(Date.now())) { updateUI(); showShop(); toast('Демонаграда: +25 монет.'); } else { button.disabled = false; toast('Следующая награда будет доступна через минуту.'); } };
}
$('hint').onclick = () => {
  if (busy || game.won) return;
  cancelInteraction(); const result = solve(game);
  if (result.status !== 'solved' || !result.actions.length) { toast(result.status === 'budget' ? 'Поиск слишком сложный. Отмени последнее действие или начни заново.' : 'Из этой позиции решения нет. Отмени действие или начни заново.'); return; }
  if (!progress.spend(15)) { toast('Подсказка стоит 15 монет. В лавке есть бесплатная демонаграда.'); return; }
  hints++; const action = result.actions[0]; mode = 'move'; selected = action.id; keyboardCell = [0, 0];
  if (applyAction(game, action)) { sound(); redraw(); toast(actionLabel(action)); } else { progress.data.coins += 15; progress.save(); hints--; updateUI(); }
};
function actionLabel(a: Action) {
  switch (a.type) { case 'place': return 'Место найдено: строка ' + (a.position[1] + 1) + ', столбец ' + (a.position[0] + 1) + '.'; case 'cut': return 'Отделили лишнее по линии ' + a.line + '.'; case 'rotate': return 'Такой поворот поможет.'; case 'paint': return 'Подобрали цвет для точек на дне.'; case 'freeze': return 'Лёд растаял.'; case 'glue': return 'Теперь они вместе!'; }
}
function load(next: Level, index: number) {
  generation++; if (cutTimer) clearTimeout(cutTimer); cutTimer = null; busy = false; cancelInteraction();
  current = index; spec = next; selected = null; mode = 'move'; hints = 0; wonHandled = false; keyboardCell = [0, 0];
  game = new GameEngine(spec.size, spec.pieces, spec.cuts, spec.rules); world.setTargets(spec.rules.targets); redraw();
}
function checkWin() {
  if (!game.won || wonHandled) return;
  wonHandled = true; mode = 'move'; sound(true); characters.forEach(c => c.setMood('laugh', 8000));
  const result = current >= 0 ? progress.complete(current, game.state.moves, spec.par, hints) : { stars: hints ? 2 : 3, reward: 0 };
  updateUI();
  openModal('<div class="win-badge">✦</div><div class="modal-kicker">КАЖДЫЙ НА СВОЁМ МЕСТЕ</div><h2 id="modal-title">' + (current === 9 ? 'Ты мастер Cup-Fit!' : 'Идеально поместились!') + '</h2><div class="stars">' + '★'.repeat(result.stars) + '☆'.repeat(3 - result.stars) + '</div><div class="win-stats"><span>' + game.state.moves + ' ходов</span><span>+' + result.reward + ' монет</span><span>Подсказок: ' + hints + '</span></div><button class="primary" id="next-level">' + (current >= 0 && current < 9 ? 'Следующая чашка →' : 'Новая свободная мозаика →') + '</button><button class="secondary" id="win-menu">Все уровни</button>');
  $('next-level').onclick = () => { modal.close(); if (current >= 0 && current < 9) { const next = current + 1; progress.select(next); load(level(next), next); } else load(generateLevel(randomSeed()), -1); };
  $('win-menu').onclick = menu;
}
renderer.setAnimationLoop(() => {
  if (document.hidden || (reducedMotion && !needsRender)) return;
  needsRender = false;
  const now = performance.now();
  for (const [id, character] of characters) {
    const view = views.get(id)!; character.update(now, gaze ? new THREE.Vector2(gaze.x - view.position.x, gaze.y - view.position.z) : null);
  }
  scissors.update(now, reducedMotion); renderer.render(scene, camera);
});
load(spec, current);
// Read-only geometry probes for browser regression tests. No state mutation or unlock API.
if (new URLSearchParams(location.search).get('qa') === '1') {
  const project = (point: THREE.Vector3) => { const rect = canvas.getBoundingClientRect(), ndc = point.project(camera); return { x: rect.left + (ndc.x + 1) / 2 * rect.width, y: rect.top + (1 - ndc.y) / 2 * rect.height }; };
  (window as unknown as { cupFitQA: unknown }).cupFitQA = {
    snapshot: () => structuredClone(game.state),
    piecePoint: (id: string) => { const p = game.piece(id)!, view = views.get(id)!, [w, h] = dimensions(p.cells), [x, y] = p.cells[0]; return project(view.localToWorld(new THREE.Vector3(x + .5 - w / 2, .43, y + .5 - h / 2))); },
    dropPoint: (id: string, pos: Cell) => { const p = game.piece(id)!, [x, y] = p.cells[0]; return project(new THREE.Vector3(BOARD_ORIGIN.x + pos[0] + x + .5, 1.32, BOARD_ORIGIN.y + pos[1] + y + .5)); },
    cutPoint: (id: string, axis: 'x' | 'y', line: number, end: boolean) => { const p = game.piece(id)!, view = views.get(id)!, [w, h] = dimensions(p.cells); return project(view.localToWorld(new THREE.Vector3(axis === 'x' ? line - w / 2 : (end ? w / 2 + .25 : -w / 2 - .25), .38, axis === 'y' ? line - h / 2 : (end ? h / 2 + .25 : -h / 2 - .25)))); },
  };
}
window.addEventListener('pagehide', () => { if (cutTimer) clearTimeout(cutTimer); cancelInteraction(); progress.save(); });

