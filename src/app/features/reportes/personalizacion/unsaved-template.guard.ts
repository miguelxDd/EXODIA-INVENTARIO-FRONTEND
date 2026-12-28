import type { CanDeactivateFn } from '@angular/router';

export interface LeaveAware {
  canLeave(): boolean | Promise<boolean>;
}

export const unsavedTemplateGuard: CanDeactivateFn<LeaveAware> = component => component.canLeave();
