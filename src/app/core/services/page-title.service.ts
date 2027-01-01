import { Injectable, signal } from '@angular/core';

/** Label of the open page. Kept apart because the router builds its title strategy while it is being created. */
@Injectable({ providedIn: 'root' })
export class PageTitleService {
  readonly page = signal('');
}
