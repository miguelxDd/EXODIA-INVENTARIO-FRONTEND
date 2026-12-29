import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { EquivalenciaCacheService, OrdenCompraService, ScopeOptionsService, SessionService } from '@core/services';
import { OrdenSaldoCacheService } from './orden-saldo-cache.service';
import { OrdenesListPageComponent } from './ordenes-list-page.component';

describe('OrdenesListPageComponent', () => {
  it('replaces the scanned number entry when it opens the order, so going back does not reopen it', () => {
    const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    const page = { contenido: [{ id: 3, numero: 'OC-000003', saldoPendiente: 0 }], pagina: 0, tamano: 100, total: 1 };
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ numero: 'OC-000003' }) } } },
        { provide: OrdenCompraService, useValue: { listar: () => of(page) } },
        { provide: SessionService, useValue: { can: () => true, canAny: () => true, branchId: () => null } },
        { provide: ScopeOptionsService, useValue: { branches: () => of([]) } },
      ],
    });
    TestBed.overrideComponent(OrdenesListPageComponent, {
      set: {
        template: '', imports: [],
        providers: [
          { provide: OrdenSaldoCacheService, useValue: { ensure: () => undefined, entries: () => new Map() } },
          { provide: EquivalenciaCacheService, useValue: { ensure: () => undefined } },
        ],
      },
    });

    TestBed.createComponent(OrdenesListPageComponent).componentInstance.load();

    expect(router.navigate).toHaveBeenCalledOnceWith(['/compras/ordenes', 3], { replaceUrl: true });
  });
});
