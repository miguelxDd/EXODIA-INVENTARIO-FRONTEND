import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { ACCIONES, type AccionCodigo } from '@core/constants/acciones.generated';
import { AUTH_MESSAGES, HTTP_ERROR_MESSAGES } from '@core/constants/ui.constants';
import { ACCOUNT_PATH, type Permiso, SessionService } from '@core/services/session.service';

/** Any of the permissions opens the route. */
export const permissionGuard = (...permissions: readonly Permiso[]): CanMatchFn => () => {
  const session = inject(SessionService);
  if (permissions.some(permission => session.can(permission))) return true;
  // An account without permissions has nothing to be told: it stays in its own pages.
  if (session.accountOnly()) return inject(Router).createUrlTree([ACCOUNT_PATH]);
  session.deniedNotice.set(deniedText(permissions[0], session));
  return inject(Router).createUrlTree(['/inicio']);
};

function deniedText(permission: Permiso, session: SessionService): string {
  return permission.includes('.')
    ? HTTP_ERROR_MESSAGES.PERMISSION(ACCIONES[permission as AccionCodigo].nombre, session.companyName())
    : AUTH_MESSAGES.MODULE_DENIED;
}
