// VS-00c: Calm lights + sound limiter rules (pure, no DOM, used by the client and tested in tests/shared/calm.test.ts).

/** U17: at most 3 general flashes in any 1 s window. */
export const MAX_FLASHES_PER_SEC = 3;
/** U17: the red hit flash at most once per 500 ms. */
export const RED_FLASH_GAP_MS = 500;
/** Spike heat cap in Calm lights (the white-hot HDR colour starts above ~0.3, so 0.55 stays soft). */
export const CALM_HEAT_CAP = 0.55;
/** U16: the master bus never goes above -12 dBFS. */
export const PEAK_CEILING_DB = -12;
export const PEAK_CEILING = Math.pow(10, PEAK_CEILING_DB / 20); // 0.2512

/** Allows an event only if enough time has passed since the last allowed one. No allocations per call. */
export class FlashLimiter {
  private last = -Infinity;
  private readonly gap: number;
  constructor(gapMs: number) { this.gap = gapMs; }
  /** true = show this flash. */
  try(nowMs: number): boolean {
    if (nowMs - this.last < this.gap) return false;
    this.last = nowMs;
    return true;
  }
  reset() { this.last = -Infinity; }
}

/** General flash cap: 3 per second means a gap of at least 1000/3 ms (334 ms rounds up, so 3 fit in 1 s at most). */
export const generalFlashLimiter = () => new FlashLimiter(Math.ceil(1000 / MAX_FLASHES_PER_SEC));
export const redFlashLimiter = () => new FlashLimiter(RED_FLASH_GAP_MS);

const CEIL = PEAK_CEILING * 0.999;
/** Soft-clip curve for a WaveShaper: smooth, monotonic, and |y| <= PEAK_CEILING for every input. */
export function limiterCurve(n = 1024): Float32Array {
  const c = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i / (n - 1)) * 2 - 1;
    c[i] = CEIL * Math.tanh(x / CEIL); // slope 1 at 0 (unity for small signals), never above CEIL
  }
  return c;
}

/** Calm lights is on when the player chose it, or (if they never chose) when the system asks for reduced motion. */
export function calmOn(stored: string | null, reducedMotion: boolean, little = false): boolean {
  if (reducedMotion) return true;
  if (stored === '1') return true;
  if (stored === '0') return false;
  return little;
}
