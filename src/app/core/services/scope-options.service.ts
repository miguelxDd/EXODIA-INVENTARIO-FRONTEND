import { Injectable, inject } from '@angular/core';
import { Observable, catchError, map, of, switchMap } from 'rxjs';
import type { BodegaOpcion, BodegaResponse, Sucursal } from '@core/models';
import { allowedBranches, allowedWarehouses } from '@core/utils/scope-options';
import { BodegaService } from './bodega.service';
import { EstructuraEmpresaService } from './estructura-empresa.service';
import { SessionService } from './session.service';

/** What the selectors may offer: the scope of the session, narrowed by the active branch where asked. */
@Injectable({ providedIn: 'root' })
export class ScopeOptionsService {
  private readonly session = inject(SessionService);
  private readonly structure = inject(EstructuraEmpresaService);
  private readonly bodegas = inject(BodegaService);

  /** Every permitted branch, inactive ones included, to filter history and to name saved documents. */
  branches(): Observable<Sucursal[]> {
    return this.structure.list(true).pipe(map(list => allowedBranches(list, this.session.scope())));
  }

  /**
   * Permitted warehouses of a branch. Without argument, those of the active branch (all if none is chosen);
   * null asks for every permitted one.
   */
  warehouses(branchId?: number | null): Observable<BodegaResponse[]> {
    const branch = branchId === undefined ? this.session.branchId() : branchId;
    return this.bodegas.opciones().pipe(
      map(list => allowedWarehouses(list, this.session.scope(), branch)),
      switchMap(list => this.withBranchNames(list)),
    );
  }

  /** Any active warehouse can receive a transfer, even one the user does not operate. */
  transferDestinations(): Observable<BodegaResponse[]> {
    return this.bodegas.opciones(true).pipe(switchMap(list => this.withBranchNames(list)));
  }

  // Names are only read when the options span several branches, the one case where a selector shows them.
  private withBranchNames(list: readonly BodegaOpcion[]): Observable<BodegaResponse[]> {
    const several = new Set(list.map(w => w.sucursalId).filter(id => id !== null)).size > 1;
    const unnamed = new Map<number, string>();
    const names$ = several
      ? this.structure.list(true).pipe(
        map(branches => new Map(branches.map(b => [b.id, b.nombre]))), catchError(() => of(unnamed)))
      : of(unnamed);
    return names$.pipe(map(names => list.map(w => ({
      id: w.id, codigo: w.codigo, nombre: w.nombre,
      ...(w.sucursalId === null ? {}
        : { sucursal: { id: w.sucursalId, nombre: names.get(w.sucursalId), asignada: true } }),
    }))));
  }
}
