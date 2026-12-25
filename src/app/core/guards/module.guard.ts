import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { AUTH_MESSAGES, type AppModule } from '@core/constants';
import { SessionService } from '@core/services/session.service';

export const moduleGuard = (module: AppModule): CanMatchFn => () => {
  const session = inject(SessionService);
  if (session.can(module)) return true;
  session.deniedNotice.set(AUTH_MESSAGES.MODULE_DENIED);
  return inject(Router).createUrlTree(['/inicio']);
};
