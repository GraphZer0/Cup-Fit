/** Platform boundary: inject a VK Bridge adapter here; the engine knows nothing about VK. */
export interface PlatformAdapter {
  init(): Promise<void>;
  feedback(kind: 'select' | 'success' | 'error'): void;
  rewardDemo(): Promise<boolean>;
}
export class BrowserPlatform implements PlatformAdapter {
  async init() {}
  feedback(kind: 'select' | 'success' | 'error') { if (kind === 'success') { try { navigator.vibrate?.(18); } catch { /* Optional capability. */ } } }
  async rewardDemo() { return true; }
}
