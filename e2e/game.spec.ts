import { test, expect, type Page } from '@playwright/test';
import { GameEngine } from '../src/core/GameEngine.ts';
import { level } from '../src/core/Levels.ts';
import { solve, type Action } from '../src/core/Solver.ts';
const url = '/Cup-Fit/?qa=1';
async function ready(page: Page) {
  await page.goto(url); await expect(page.locator('canvas')).toHaveAttribute('data-level', 'campaign-1');
  await page.waitForFunction(() => Boolean((window as any).cupFitQA));
}
async function select(page: Page, id: string) { await page.keyboard.press('Escape'); await page.locator('[data-piece-id="' + id + '"]').click(); }
async function uiAction(page: Page, action: Action) {
  await select(page, action.id);
  if (action.type === 'rotate') await page.locator('#rotate').click();
  if (action.type === 'freeze') await page.locator('#freeze').click();
  if (action.type === 'paint') { await page.locator('#paint').click(); await page.locator('[data-color="' + action.color + '"]').click(); }
  if (action.type === 'cut') {
    await page.locator('#scissors').click(); await page.locator('#cut-axis').selectOption(action.axis); await page.locator('#cut-line').selectOption(String(action.line)); await page.locator('#cut-apply').click();
    await expect(page.locator('[data-piece-id="' + action.id + '"]')).toHaveCount(0);
  }
  if (action.type === 'place') {
    for (let x = 0; x < action.position[0]; x++) await page.keyboard.press('ArrowRight');
    for (let y = 0; y < action.position[1]; y++) await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
  }
  if (action.type === 'glue') { await page.locator('#glue').click(); await page.locator('[data-piece-id="' + action.second + '"]').click(); }
}
test('real pointer/touch drag, undo, invalid drop and responsive 3D rendering', async ({ page, context }, info) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message)); await page.emulateMedia({ reducedMotion: 'no-preference' }); await ready(page);
  const a = await page.evaluate(() => (window as any).cupFitQA.piecePoint('p0'));
  const b = await page.evaluate(() => (window as any).cupFitQA.dropPoint('p0', [0, 0]));
  if (info.project.name === 'mobile') {
    const cdp = await context.newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: a.x, y: a.y, id: 1 }] });
    for (let i = 1; i <= 14; i++) await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: a.x + (b.x - a.x) * i / 14, y: a.y + (b.y - a.y) * i / 14, id: 1 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  } else { await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 14 }); await page.mouse.up(); }
  await expect(page.locator('canvas')).toHaveAttribute('data-filled', '4');
  await page.locator('#undo').click(); await expect(page.locator('canvas')).toHaveAttribute('data-filled', '0');
  await page.screenshot({ path: info.outputPath('game.png'), fullPage: true });
  const point = await page.evaluate(() => (window as any).cupFitQA.piecePoint('p0'));
  await page.mouse.move(point.x, point.y); await page.mouse.down(); await page.mouse.move(10, 10, { steps: 8 }); await page.mouse.up();
  await expect(page.locator('canvas')).toHaveAttribute('data-filled', '0');
  const metrics = await page.evaluate(() => ({ width: document.documentElement.scrollWidth, viewport: innerWidth, height: document.querySelector('canvas')!.getBoundingClientRect().height }));
  expect(metrics.width).toBeLessThanOrEqual(metrics.viewport); expect(metrics.height).toBeGreaterThan(280); expect(errors).toEqual([]);
});
for (let index = 0; index < 10; index++) test('campaign level ' + (index + 1) + ': visible tools, victory, unlock and saved reward', async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', e => errors.push(e.message));
  await page.addInitScript(({ index }) => {
    if (!sessionStorage.getItem('cup-fit-test-initialized')) { sessionStorage.setItem('cup-fit-test-initialized', '1'); localStorage.setItem('cup-fit-progress-v2', JSON.stringify({ version: 2, current: index, unlocked: index, stars: Array.from({ length: 10 }, (_, i) => i < index ? 3 : 0), coins: 60, lastReward: 0, sound: false, ownedThemes: ['classic'], theme: 'classic' })); }
  }, { index });
  await page.goto(url); await expect(page.locator('canvas')).toHaveAttribute('data-level', 'campaign-' + (index + 1));
  const l = level(index), answer = solve(new GameEngine(4, l.pieces, l.cuts, l.rules), { maxMs: 10000 });
  expect(answer.status).toBe('solved');
  for (const action of answer.actions) await uiAction(page, action);
  await expect(page.locator('canvas')).toHaveAttribute('data-won', 'true');
  await expect(page.locator('#modal')).toBeVisible(); await expect(page.locator('#coins')).toHaveText('130');
  await page.locator('#win-menu').click();
  await expect(page.locator('[data-level]:disabled')).toHaveCount(Math.max(0, 8 - index));
  await expect(page.locator('[data-level="' + index + '"] small')).toHaveText('★★★');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('cup-fit-progress-v2')!));
  expect(saved.stars[index]).toBe(3); expect(saved.coins).toBe(130); expect(saved.unlocked).toBe(Math.min(9, index + 1));
  await page.reload(); await expect(page.locator('#coins')).toHaveText('130'); await expect(page.locator('canvas')).toHaveAttribute('data-level', 'campaign-' + (index + 1));
  expect(errors).toEqual([]);
});
test('animated scissors support an actual cutting gesture and undo', async ({ page }) => {
  await ready(page); const l = level(0), answer = solve(new GameEngine(4, l.pieces, 0));
  for (const a of answer.actions) await uiAction(page, a); await page.locator('#next-level').click();
  await select(page, 'p0'); await page.locator('#scissors').click();
  const a = await page.evaluate(() => (window as any).cupFitQA.cutPoint('p0', 'x', 2, false));
  const b = await page.evaluate(() => (window as any).cupFitQA.cutPoint('p0', 'x', 2, true));
  await page.mouse.move(a.x, a.y); await page.mouse.down(); await page.mouse.move(b.x, b.y, { steps: 15 }); await page.mouse.up();
  await expect(page.locator('[data-piece-id="p0"]')).toHaveCount(0);
  expect(await page.evaluate(() => (window as any).cupFitQA.snapshot().cuts)).toBe(0);
  await page.locator('#undo').click(); await expect(page.locator('[data-piece-id="p0"]')).toBeVisible();
  expect(await page.evaluate(() => (window as any).cupFitQA.snapshot().cuts)).toBe(1);
});
test('demo rewards have cooldown, hints spend coins, and generated mode is playable', async ({ page }) => {
  await ready(page); await page.locator('#hint').click(); await expect(page.locator('#coins')).toHaveText('45');
  await page.locator('#shop').click(); await page.locator('#demo-reward').click(); await expect(page.locator('#coins')).toHaveText('70');
  await page.locator('#demo-reward').click(); await expect(page.locator('#coins')).toHaveText('70');
  await expect(page.locator('#modal-content')).toContainText('реальных платежей'); await page.locator('#modal-close').click();
  await page.locator('#levels').click(); await page.locator('#free-play').click(); await expect(page.locator('canvas')).toHaveAttribute('data-level', /generated-/);
  await page.locator('#reset').click(); await expect(page.locator('canvas')).toHaveAttribute('data-filled', '0');
});
test('level locking, keyboard help, and cancellation do not corrupt the state', async ({ page }) => {
  await ready(page); await page.locator('#levels').click(); await expect(page.locator('[data-level]:disabled')).toHaveCount(9); await page.locator('#modal-close').click();
  await page.locator('#help').click(); await expect(page.locator('#modal-content')).toContainText('Клавиатура'); await page.locator('#help-done').click();
  await select(page, 'p0'); await page.keyboard.press('Escape'); await expect(page.locator('canvas')).toHaveAttribute('data-selected', '');
  const point = await page.evaluate(() => (window as any).cupFitQA.piecePoint('p0'));
  await page.mouse.move(point.x, point.y); await page.mouse.down(); await page.mouse.move(point.x + 25, point.y - 20);
  await page.locator('canvas').dispatchEvent('pointercancel', { pointerId: 1 });
  await page.mouse.up(); await expect(page.locator('canvas')).toHaveAttribute('data-filled', '0');
});
