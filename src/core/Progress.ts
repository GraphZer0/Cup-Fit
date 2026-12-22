export type StoragePort = { getItem(key: string): string | null; setItem(key: string, value: string): void };
export type Progress = { version: 2; current: number; unlocked: number; stars: number[]; coins: number; lastReward: number; theme: 'classic' | 'berry'; ownedThemes: string[]; sound: boolean };
const STORAGE_KEY = 'cup-fit-progress-v2';
const fresh = (): Progress => ({ version: 2, current: 0, unlocked: 0, stars: Array(10).fill(0), coins: 60, lastReward: 0, theme: 'classic', ownedThemes: ['classic'], sound: true });
const integer = (value: unknown, min: number, max: number): value is number => typeof value === 'number' && Number.isInteger(value) && value >= min && value <= max;
export class ProgressStore {
  data: Progress = fresh();
  persistent = true;
  private storage: StoragePort | null;
  constructor(storage: StoragePort | null) {
    this.storage = storage;
    if (!storage) { this.persistent = false; return; }
    try {
      const raw = storage.getItem(STORAGE_KEY); if (!raw) return;
      const p = JSON.parse(raw);
      if (p.version !== 2 || !integer(p.current, 0, 9) || !integer(p.unlocked, 0, 9) || !integer(p.coins, 0, 1000000) || !Array.isArray(p.stars) || p.stars.length !== 10 || !p.stars.every((n: unknown) => integer(n, 0, 3))) return;
      this.data = { ...fresh(), current: Math.min(p.current, p.unlocked), unlocked: p.unlocked, coins: p.coins, stars: [...p.stars], lastReward: typeof p.lastReward === 'number' && Number.isFinite(p.lastReward) ? p.lastReward : 0, sound: p.sound !== false, ownedThemes: ['classic', ...(Array.isArray(p.ownedThemes) && p.ownedThemes.includes('berry') ? ['berry'] : [])], theme: p.theme === 'berry' && p.ownedThemes?.includes('berry') ? 'berry' : 'classic' };
    } catch { this.persistent = false; }
  }
  save() { try { this.storage?.setItem(STORAGE_KEY, JSON.stringify(this.data)); } catch { this.persistent = false; } }
  select(index: number) { if (!integer(index, 0, this.data.unlocked)) return false; this.data.current = index; this.save(); return true; }
  complete(index: number, moves: number, par: number, hints: number): { stars: number; reward: number } {
    if (!integer(index, 0, this.data.unlocked)) return { stars: 0, reward: 0 };
    const stars = hints === 0 && moves <= par ? 3 : hints <= 2 ? 2 : 1;
    const old = this.data.stars[index], improvement = Math.max(0, stars - old);
    const reward = (old === 0 ? 40 : 0) + improvement * 10;
    this.data.coins += reward; this.data.stars[index] = Math.max(stars, old); this.data.unlocked = Math.max(this.data.unlocked, Math.min(9, index + 1)); this.save(); return { stars, reward };
  }
  spend(amount: number) { if (!integer(amount, 1, 1000000) || this.data.coins < amount) return false; this.data.coins -= amount; this.save(); return true; }
  demoReward(now: number): boolean {
    if (!Number.isFinite(now) || now < this.data.lastReward + 60000) return false;
    this.data.coins = Math.min(1000000, this.data.coins + 25); this.data.lastReward = now; this.save(); return true;
  }
  buyTheme(): boolean {
    if (this.data.ownedThemes.includes('berry')) { this.data.theme = this.data.theme === 'berry' ? 'classic' : 'berry'; this.save(); return true; }
    if (!this.spend(120)) return false;
    this.data.ownedThemes.push('berry'); this.data.theme = 'berry'; this.save(); return true;
  }
}
