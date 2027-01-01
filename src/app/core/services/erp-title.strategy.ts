import { Injectable, inject } from '@angular/core';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { PageTitleService } from './page-title.service';

// Route titles were written as «Página | Exodia»; the company name takes the place of the product.
const PRODUCT_SUFFIX = /\s*\|\s*Exodia$/i;

@Injectable({ providedIn: 'root' })
export class ErpTitleStrategy extends TitleStrategy {
  private readonly title = inject(PageTitleService);

  updateTitle(snapshot: RouterStateSnapshot): void {
    const title = this.buildTitle(snapshot);
    if (title !== undefined) this.title.page.set(title.replace(PRODUCT_SUFFIX, ''));
  }
}
