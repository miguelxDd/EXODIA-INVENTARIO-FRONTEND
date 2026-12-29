import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { ACCOUNT_PATH, isAccountUrl, RESTRICTED_PATH, SessionService } from '@core/services/session.service';

export const authGuard: CanActivateFn = (_route, state) => {
  const session = inject(SessionService);
  const router = inject(Router);
  if (session.active()) {
    if (session.restricted()) return router.createUrlTree([RESTRICTED_PATH]);
    return !session.accountOnly() || isAccountUrl(state.url) || router.createUrlTree([ACCOUNT_PATH]);
  }
  // A scanned link must survive the sign-in.
  return state.url.startsWith('/e/')
    ? router.createUrlTree(['/login'], { queryParams: { volver: state.url } })
    : router.createUrlTree(['/login']);
};

export const restrictedGuard: CanActivateFn = () => {
  const session = inject(SessionService);
  if (session.active() && session.restricted()) return true;
  return inject(Router).createUrlTree([session.active() ? '/inicio' : '/login']);
};

export const guestGuard: CanActivateFn = () =>
  inject(SessionService).active() ? inject(Router).createUrlTree(['/inicio']) : true;
