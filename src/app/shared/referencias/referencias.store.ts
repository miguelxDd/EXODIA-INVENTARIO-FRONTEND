import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable } from 'rxjs';
import { CuentaContable, DimensionContable, LibroContable, Opcion } from '@core/models/referencia-contable.model';
import { Sucursal } from '@core/models';
import { ReferenciaContableService } from '@core/services/referencia-contable.service';
import { ScopeOptionsService } from '@core/services/scope-options.service';

export type Referencia = 'cuentas' | 'libros' | 'centros' | 'proyectos' | 'sucursales';

const named = (item: { codigo: string; nombre: string }) => `${item.codigo} · ${item.nombre}`;

/** Provide it in the page: it loads only what the page asks for and keeps what failed for a retry. */
@Injectable()
export class ReferenciasStore {
  private readonly contabilidad = inject(ReferenciaContableService);
  private readonly scope = inject(ScopeOptionsService);
  private readonly destroyRef = inject(DestroyRef);
  private wanted: Referencia[] = [];

  readonly cuentas = signal<readonly CuentaContable[]>([]);
  readonly libros = signal<readonly LibroContable[]>([]);
  private readonly centros = signal<readonly DimensionContable[]>([]);
  private readonly proyectos = signal<readonly DimensionContable[]>([]);
  private readonly sucursales = signal<readonly Sucursal[]>([]);
  readonly failed = signal<readonly Referencia[]>([]);

  readonly cuentaOptions = computed<Opcion<string>[]>(() =>
    this.cuentas().filter(c => c.activa).map(c => ({ value: c.codigo, label: named(c) })));
  readonly libroOptions = computed<Opcion<number>[]>(() => this.libros().map(l => ({ value: l.id, label: named(l) })));
  readonly centroOptions = computed<Opcion<number>[]>(() => this.centros().map(c => ({ value: c.id, label: named(c) })));
  readonly proyectoOptions = computed<Opcion<number>[]>(() => this.proyectos().map(c => ({ value: c.id, label: named(c) })));
  readonly sucursalOptions = computed<Opcion<number>[]>(() => this.sucursales().map(s => ({ value: s.id, label: s.nombre })));

  load(...wanted: Referencia[]): void {
    this.wanted = wanted;
    this.failed.set([]);
    for (const kind of wanted) this.fetch(kind);
  }

  retry(): void {
    this.load(...this.wanted);
  }

  cuentaLabel(codigo: string | null | undefined): string {
    if (!codigo) return '';
    const found = this.cuentas().find(c => c.codigo === codigo);
    return found ? named(found) : codigo;
  }

  centroLabel(id: number | null | undefined): string | null {
    return id == null ? null : this.centroOptions().find(o => o.value === id)?.label ?? null;
  }

  proyectoLabel(id: number | null | undefined): string | null {
    return id == null ? null : this.proyectoOptions().find(o => o.value === id)?.label ?? null;
  }

  sucursalLabel(id: number | null | undefined): string | null {
    return id == null ? null : this.sucursalOptions().find(o => o.value === id)?.label ?? null;
  }

  private fetch(kind: Referencia): void {
    switch (kind) {
      case 'cuentas': return this.read(kind, this.contabilidad.cuentas(), v => this.cuentas.set(v));
      case 'libros': return this.read(kind, this.contabilidad.libros(), v => this.libros.set(v));
      case 'centros': return this.read(kind, this.contabilidad.centrosCosto(), v => this.centros.set(v));
      case 'proyectos': return this.read(kind, this.contabilidad.proyectos(), v => this.proyectos.set(v));
      case 'sucursales': return this.read(kind, this.scope.branches(), v => this.sucursales.set(v));
    }
  }

  private read<T>(kind: Referencia, source: Observable<T>, apply: (value: T) => void): void {
    source.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: apply,
      error: () => this.failed.update(list => [...list, kind]),
    });
  }
}
