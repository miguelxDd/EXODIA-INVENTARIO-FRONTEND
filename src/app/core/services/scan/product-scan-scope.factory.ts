import { Injectable, inject } from '@angular/core';
import { Observable, isObservable, map, of, switchMap } from 'rxjs';
import { SCAN_UI } from '@core/constants';
import { ProductoResponse, ScanFeedback, ScanScopeVerdict } from '@core/models';
import { Gs1Data } from '@core/utils/gs1';
import { ProductScanLookupService } from './product-scan-lookup.service';
import { ScanScope } from './scan-scope';
import { ScanScopeService } from './scan-scope.service';

// Reports what happened to the product; the factory shows it to the user.
export type ProductScanAction = (product: ProductoResponse, data?: Gs1Data) => ScanFeedback | null | Observable<ScanFeedback | null>;

// Builds scopes for documents with product lines: lookup and warnings live here, the line logic in the document.
@Injectable({ providedIn: 'root' })
export class ProductScanScopeFactory {
  private readonly lookup = inject(ProductScanLookupService);
  private readonly scopes = inject(ScanScopeService);

  create(onProduct: ProductScanAction): ScanScope {
    return {
      handle: code => this.lookup.find(code).pipe(switchMap(result => {
        switch (result.status) {
          case 'found': {
            const outcome = onProduct(result.product, result.data);
            return (isObservable(outcome) ? outcome : of(outcome)).pipe(map(feedback => this.report(feedback)));
          }
          case 'inactive':
            this.scopes.notify('warn', SCAN_UI.SCOPE.INACTIVE(result.product.sku));
            break;
          case 'not-found':
            this.scopes.notify('warn', SCAN_UI.SCOPE.NOT_FOUND(code));
            break;
          case 'failed':
            this.scopes.notify('error', SCAN_UI.SCOPE.FAILED(code));
            break;
        }
        return of<ScanScopeVerdict>('handled');
      })),
    };
  }

  private report(feedback: ScanFeedback | null): ScanScopeVerdict {
    if (feedback) this.scopes.notify(feedback.severity, feedback.text);
    return 'handled';
  }
}
