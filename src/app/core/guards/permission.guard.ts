import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { ACCIONES, type AccionCodigo } from '@core/constants/acciones.generated';
import { HTTP_ERROR_MESSAGES } from '@core/constants/ui.constants';
import { ACCOUNT_PATH, SessionService } from '@core/services/session.service';
import { signInTree } from './sign-in-tree';

/** Any of the actions opens the route. */
export const permissionGuard = (...actions: readonly AccionCodigo[]): CanMatchFn => () => {
  const session = inject(SessionService);
  // Matching runs before authGuard: without a session the address has to reach the sign-in.
  if (!session.active()) {
    const router = inject(Router);
    return signInTree(router, router.getCurrentNavigation()?.extractedUrl.toString());
  }
  if (session.canAny(...actions)) return true;
  // An account without permissions has nothing to be told: it stays in its own pages.
  if (session.accountOnly()) return inject(Router).createUrlTree([ACCOUNT_PATH]);
  session.deniedNotice.set(HTTP_ERROR_MESSAGES.PERMISSION(ACCIONES[actions[0]].nombre, session.companyName()));
  return inject(Router).createUrlTree(['/inicio']);
};
