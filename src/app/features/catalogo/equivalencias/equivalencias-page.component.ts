import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { ToastModule } from 'primeng/toast';
import { Observable, catchError, forkJoin, map, of, switchMap } from 'rxjs';
import { CATALOGO_UI } from '@core/constants';
import { ImportacionEquivalenciasResponse, ReglaInventario, UnidadResponse } from '@core/models';
import { EquivalenciaUnidadService, ProductoService, SessionService, UnidadService } from '@core/services';
import { forbiddenText, serverMessage } from '@core/utils/api-error';
import { unitName } from './equivalencia-rule';
import { EquivalenciasListaComponent } from './equivalencias-lista.component';

type ApiError = HttpErrorResponse & { userMessage?: string };

interface Conflict { key: number; rule: string; reason: string; }

@Component({
  selector: 'app-catalogo-equivalencias-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [RouterLink, ButtonModule, ConfirmDialogModule, MessageModule, ToastModule, EquivalenciasListaComponent],
  template: `
    <p-toast />
    <p-confirmDialog />

    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }} <a class="link" routerLink="/catalogo/unidades">{{ ui.UNITS_LINK }}</a></p>
      </div>
      @if (canWrite()) {
        <p-button [label]="ui.IMPORT" icon="pi pi-download" severity="secondary" [loading]="importing()" (onClick)="importRules()" />
      }
    </div>

    @if (!canWrite()) {
      <p-message class="note" severity="info" [text]="common.READ_ONLY_NOTE" />
    }

    <div role="status">
      @if (summary()) { <p-message class="note" severity="success" [text]="summary()!" /> }
    </div>
    @if (importError()) { <p-message class="note" severity="error" [text]="importError()!" /> }
    @if (conflicts().length) {
      <section class="surface-panel conflicts" aria-labelledby="conflicts-title">
        <h2 id="conflicts-title">{{ ui.CONFLICTS_TITLE }}</h2>
        <ul>
          @for (conflict of conflicts(); track conflict.key) {
            <li><strong>{{ conflict.rule }}</strong><span>{{ conflict.reason }}</span></li>
          }
        </ul>
      </section>
    }

    <section class="surface-panel">
      <app-equivalencias-lista [canWrite]="canWrite()" />
    </section>
  `,
  styles: `
    .note { display: block; margin-bottom: 1rem; }
    .link { color: var(--p-primary-color); }
    .conflicts { margin-bottom: 1rem; }
    .conflicts h2 { margin-top: 0; font-size: 1rem; }
    .conflicts ul { margin: 0; padding-left: 1.25rem; }
    .conflicts li { margin-bottom: 0.5rem; overflow-wrap: anywhere; }
    .conflicts span { display: block; }
  `,
})
export class EquivalenciasPageComponent {
  private readonly service = inject(EquivalenciaUnidadService);
  private readonly units = inject(UnidadService);
  private readonly products = inject(ProductoService);
  private readonly session = inject(SessionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly list = viewChild(EquivalenciasListaComponent);

  readonly ui = CATALOGO_UI.EQUIVALENCES;
  readonly common = CATALOGO_UI.COMMON;
  readonly canWrite = computed(() => this.session.can('catalogo.unidad.gestionar'));
  readonly importing = signal(false);
  readonly summary = signal<string | null>(null);
  readonly importError = signal<string | null>(null);
  readonly conflicts = signal<Conflict[]>([]);

  importRules(): void {
    this.importing.set(true);
    this.summary.set(null);
    this.importError.set(null);
    this.conflicts.set([]);
    this.service.importarDeInventario().pipe(
      switchMap(result => this.describeConflicts(result).pipe(map(conflicts => ({ result, conflicts })))),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: ({ result, conflicts }) => {
        this.importing.set(false);
        const imported = result.importadas.length;
        this.summary.set(imported ? this.ui.IMPORT_DONE(imported, result.conservadas)
          : conflicts.length ? null : this.ui.IMPORT_NONE(result.conservadas));
        this.conflicts.set(conflicts);
        this.list()?.load();
      },
      error: (err: ApiError) => {
        this.importing.set(false);
        this.importError.set(err.status === 403 ? forbiddenText(err, this.common.FORBIDDEN_HINT)
          : serverMessage(err) ?? err.userMessage ?? this.ui.IMPORT_ERROR);
      },
    });
  }

  // Conflicts only carry the rule id: the product and units are looked up to name them.
  private describeConflicts({ conflictos }: ImportacionEquivalenciasResponse): Observable<Conflict[]> {
    if (!conflictos.length) return of([]);
    return forkJoin({
      rules: this.service.reglasDeInventario().pipe(catchError(() => of([] as ReglaInventario[]))),
      units: forkJoin([this.units.listar(), this.units.listar({ activo: false })]).pipe(
        map(([active, inactive]) => [...active, ...inactive]), catchError(() => of([] as UnidadResponse[]))),
    }).pipe(switchMap(({ rules, units }) => {
      const byId = new Map(rules.map(r => [r.id, r]));
      const unitsById = new Map(units.map(u => [u.id, u]));
      const unit = (id: number, code: string | null) => {
        const found = unitsById.get(id);
        return found ? unitName(found) : code ?? this.ui.UNIT_UNAVAILABLE;
      };
      return forkJoin(conflictos.map(conflict => {
        const rule = byId.get(conflict.id);
        const name = (scope: string) => ({
          key: conflict.id,
          reason: conflict.motivo,
          rule: rule ? this.ui.CONFLICT(scope, unit(rule.unidadOrigenId, rule.unidadOrigenCodigo),
            unit(rule.unidadDestinoId, rule.unidadDestinoCodigo)) : this.ui.CONFLICT_UNNAMED,
        });
        if (rule?.productoId == null) return of(name(this.ui.COMPANY));
        return this.products.obtenerPorId(rule.productoId).pipe(
          map(p => name(`${p.sku} · ${p.nombre}`)),
          catchError(() => of(name(this.ui.CONFLICT_PRODUCT_UNKNOWN))),
        );
      }));
    }));
  }
}
