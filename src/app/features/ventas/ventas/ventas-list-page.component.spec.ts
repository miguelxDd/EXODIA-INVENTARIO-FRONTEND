import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { of } from 'rxjs';
import { SessionService } from '@core/services';
import { VentaService } from '@core/services/venta.service';
import { VentasListPageComponent } from './ventas-list-page.component';

describe('VentasListPageComponent', () => {
  it('replaces the scanned number entry when it opens the sale, so going back does not reopen it', () => {
    const router = jasmine.createSpyObj<Router>('Router', ['navigate']);
    TestBed.configureTestingModule({
      providers: [
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ numero: 'VE-000010' }) } } },
        { provide: VentaService, useValue: { listar: () => of({ contenido: [{ id: 10, numero: 'VE-000010' }], total: 1 }) } },
        { provide: SessionService, useValue: { can: () => true } },
      ],
    });
    TestBed.overrideComponent(VentasListPageComponent, { set: { template: '', imports: [] } });

    TestBed.createComponent(VentasListPageComponent).componentInstance.load();

    expect(router.navigate).toHaveBeenCalledOnceWith(['/ventas/ventas', 10], { replaceUrl: true });
  });
});
