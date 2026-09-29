// ログインの総当たり対策: 連続で失敗したら一定時間ロックする
export const MAX_FAILURES = 5;
export const LOCK_MS = 15 * 60 * 1000;

export type GuardState = { failures: number; lockedUntil: number | null };

export const INITIAL_GUARD: GuardState = { failures: 0, lockedUntil: null };

/** ロック中なら残りミリ秒、そうでなければ 0 */
export function lockRemaining(state: GuardState, now: number): number {
  return state.lockedUntil && state.lockedUntil > now ? state.lockedUntil - now : 0;
}

export function recordFailure(state: GuardState, now: number): GuardState {
  const failures = (lockRemaining(state, now) ? 0 : state.failures) + 1;
  return failures >= MAX_FAILURES ? { failures: 0, lockedUntil: now + LOCK_MS } : { failures, lockedUntil: null };
}

export function recordSuccess(): GuardState {
  return INITIAL_GUARD;
}
