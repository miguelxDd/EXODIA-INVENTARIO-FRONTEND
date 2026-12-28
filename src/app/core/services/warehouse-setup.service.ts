import { Injectable, computed, inject, signal } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { API } from '@core/constants';
import { DefaultLocations, DefaultLocationsChange, WarehouseSetup, WarehouseSetupChange, WarehouseType } from '@core/models';
import { BaseApiService } from './base-api.service';
import { SessionService } from './session.service';

export interface TypeOption {
  value: string;
  label: string;
  effect: string;
}

@Injectable({ providedIn: 'root' })
export class WarehouseSetupService extends BaseApiService {
  private readonly session = inject(SessionService);
  private readonly loaded = signal<{ company: number | undefined; setup: WarehouseSetup } | null>(null);
  private requested: number | undefined | null = null;

  /** Setup of the active company, or null until `ensure()` answers. */
  readonly setup = computed(() => {
    const loaded = this.loaded();
    return loaded && loaded.company === this.session.companyId() ? loaded.setup : null;
  });
  readonly failed = signal(false);

  read(): Observable<WarehouseSetup> {
    const company = this.session.companyId();
    return this.get<WarehouseSetup>(API.CONFIG_ALMACEN).pipe(tap(setup => this.loaded.set({ company, setup })));
  }

  save(change: WarehouseSetupChange): Observable<WarehouseSetup> {
    const company = this.session.companyId();
    return this.put<WarehouseSetup>(API.CONFIG_ALMACEN, change).pipe(tap(setup => this.loaded.set({ company, setup })));
  }

  defaultLocations(bodegaId: number): Observable<DefaultLocations> {
    return this.get<DefaultLocations>(this.defaultsPath(bodegaId));
  }

  saveDefaultLocations(bodegaId: number, change: DefaultLocationsChange): Observable<DefaultLocations> {
    return this.put<DefaultLocations>(this.defaultsPath(bodegaId), change);
  }

  // Screens that only show names tolerate a failure: the system codes stay readable and the next visit retries.
  ensure(): void {
    const company = this.session.companyId();
    if (this.requested === company && !this.failed()) return;
    this.requested = company;
    this.failed.set(false);
    this.read().subscribe({ error: () => this.failed.set(true) });
  }

  zoneName(code: string | null | undefined): string {
    return nameOf(this.setup()?.tiposZona, code);
  }

  typeName(code: string | null | undefined): string {
    return nameOf(this.setup()?.tiposUbicacion, code);
  }

  private defaultsPath(bodegaId: number): string {
    return `${API.CONFIG_ALMACEN}/bodegas/${bodegaId}/ubicaciones-defecto`;
  }
}

function nameOf(types: readonly WarehouseType[] | undefined, code: string | null | undefined): string {
  if (!code) return '';
  return types?.find(t => t.codigo === code)?.nombre ?? code.charAt(0) + code.slice(1).toLowerCase();
}

/** Active types in the company's order; a current value that was switched off stays listed and marked. */
export function typeOptions(
  types: readonly WarehouseType[] | undefined,
  current: string | null | undefined,
  inactive: (name: string) => string,
): TypeOption[] {
  return (types ?? [])
    .filter(t => (t.activo && !t.retirado) || t.codigo === current)
    .sort((a, b) => a.orden - b.orden || a.nombre.localeCompare(b.nombre))
    .map(t => ({ value: t.codigo, label: t.activo && !t.retirado ? t.nombre : inactive(t.nombre), effect: t.efecto }));
}
