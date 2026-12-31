import { Router, UrlTree } from '@angular/router';

/** The sign-in, keeping the address that was asked for so it opens afterwards. */
export const signInTree = (router: Router, url: string | undefined): UrlTree =>
  !url || url === '/' || url === '/inicio'
    ? router.createUrlTree(['/login'])
    : router.createUrlTree(['/login'], { queryParams: { volver: url } });
