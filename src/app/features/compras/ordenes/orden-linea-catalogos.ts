import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { CategoriaActivo, CuentaContable } from '@core/models';
import { ActivosService, ContabilidadService, SessionService } from '@core/services';
import { DimensionOpcion, DimensionesCompraService } from '../dimensiones-compra.service';

export interface Lista<T> {
  readonly estado: 'idle' | 'loading' | 'ready' | 'error' | 'forbidden';
  readonly items: readonly T[];
}

/** What the lines without product are classified with; each list is asked for once, when a line needs it. */
@Injectable()
export class OrdenLineaCatalogos {
  private readonly contabilidad = inject(ContabilidadService);
  private readonly activos = inject(ActivosService);
  private readonly session = inject(SessionService);
  private readonly dimensiones = inject(DimensionesCompraService);
  private readonly destroyRef = inject(DestroyRef);

  readonly accounts = signal<Lista<CuentaContable>>({ estado: 'idle', items: [] });
  readonly centers = signal<Lista<DimensionOpcion>>({ estado: 'idle', items: [] });
  readonly categories = signal<Lista<CategoriaActivo>>({ estado: 'idle', items: [] });

  loadAccounting(): void {
    const allowed = this.session.can('contabilidad.plan.consultar');
    this.load(this.accounts, allowed, () => this.contabilidad.cuentas());
    this.load(this.centers, this.dimensiones.allowed(), () => this.dimensiones.opciones('CENTRO_COSTO'));
  }

  loadCategories(): void {
    this.load(this.categories, this.session.can('activos.activo.consultar'), () => this.activos.categorias());
  }

  private load<T>(target: ReturnType<typeof signal<Lista<T>>>, allowed: boolean, request: () => Observable<T[]>): void {
    const current = target().estado;
    if (current === 'loading' || current === 'ready') return;
    if (!allowed) {
      target.set({ estado: 'forbidden', items: [] });
      return;
    }
    target.set({ estado: 'loading', items: [] });
    request().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => target.set({ estado: 'ready', items }),
      error: () => target.set({ estado: 'error', items: [] }),
    });
  }
}
