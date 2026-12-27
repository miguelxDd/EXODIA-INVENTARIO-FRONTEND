import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionService } from '@core/services/session.service';

export const authGuard: CanActivateFn = (_route, state) => {
  if (inject(SessionService).active()) return true;
  const router = inject(Router);
  // A scanned link must survive the sign-in.
  return state.url.startsWith('/e/')
    ? router.createUrlTree(['/login'], { queryParams: { volver: state.url } })
    : router.createUrlTree(['/login']);
};

export const guestGuard: CanActivateFn = () =>
  inject(SessionService).active() ? inject(Router).createUrlTree(['/inicio']) : true;
