import { DestroyRef, Signal, computed, effect, inject, signal } from '@angular/core';
import { AUTH_MESSAGES } from '@core/constants';

/** Message and clock of a rate limit that ends at `until`; null once it is over. */
export function retryCountdown(until: Signal<number>, expired: () => void) {
  const now = signal(Date.now());
  let timer: ReturnType<typeof setInterval> | undefined;
  effect(() => {
    const end = until();
    clearInterval(timer);
    now.set(Date.now());
    if (end <= Date.now()) return;
    timer = setInterval(() => {
      now.set(Date.now());
      if (Date.now() < end) return;
      clearInterval(timer);
      expired();
    }, 1000);
  });
  inject(DestroyRef).onDestroy(() => clearInterval(timer));
  return computed(() => {
    const seconds = Math.ceil((until() - now()) / 1000);
    if (seconds <= 0) return null;
    return {
      message: AUTH_MESSAGES.RATE_LIMITED(Math.ceil(seconds / 60)),
      countdown: AUTH_MESSAGES.RETRY_IN(`${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`),
    };
  });
}
