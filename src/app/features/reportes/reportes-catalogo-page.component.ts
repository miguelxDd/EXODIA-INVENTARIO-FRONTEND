import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import {
  REPORTES_UI, REPORTE_AREAS, REPORTE_AREA_POR_CODIGO, REPORTE_AYUDA_FISCAL, REPORTE_FORMATO_LABELS,
} from '@core/constants';
import { ReporteDefinicion } from '@core/models';
import { ReporteService, SessionService } from '@core/services';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { UiError, loadErrorMessage } from './reportes-utils';

@Component({
  selector: 'app-reportes-catalogo-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RequiereDirective, ButtonModule, MessageModule, ProgressSpinnerModule, TagModule],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ common.CATALOG }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="common.JOBS" icon="pi pi-download" severity="secondary" [outlined]="true"
        routerLink="/reportes/trabajos" />
    </div>

    @if (loading()) {
      <div class="loading-center" role="status" [attr.aria-label]="common.LOADING"><p-progressSpinner /></div>
    } @else if (loadError()) {
      <div class="note" role="alert">
        <p-message severity="error" [text]="loadError()!" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
      </div>
    } @else {
      @for (area of areas(); track area.id) {
        <section [attr.aria-labelledby]="'area-' + area.id">
          <h2 [id]="'area-' + area.id">{{ area.label }}</h2>
          <p class="muted">{{ area.description }}</p>
          <ul class="cards">
            @for (report of area.reports; track report.codigo) {
              <li class="card">
                <div class="card-title">
                  <h3>{{ report.nombre }}</h3>
                  @if (!report.permitido) { <p-tag [value]="ui.NO_ACCESS" severity="warn" /> }
                </div>
                <p>{{ report.descripcion }}</p>
                @if (report.help) { <p class="muted">{{ report.help }}</p> }
                <p class="muted">{{ ui.FORMATS }}: {{ report.formats }}</p>
                <div class="card-actions">
                  @if (report.permitido) {
                    <p-button *appRequiere="'reportes.trabajo.crear'" [label]="ui.OPEN" icon="pi pi-arrow-right"
                      iconPos="right" [ariaLabel]="report.openLabel" [routerLink]="['/reportes/catalogo', report.codigo]" />
                  } @else {
                    <p-message severity="warn" [text]="report.modulesMessage" />
                  }
                  @if (report.customizable) {
                    <p-button [label]="ui.CUSTOMIZE" icon="pi pi-sliders-h" severity="secondary" [text]="true"
                      [ariaLabel]="report.customizeLabel" routerLink="/reportes/personalizacion"
                      [queryParams]="{ reporte: report.codigo }" />
                  }
                </div>
              </li>
            }
          </ul>
        </section>
      } @empty {
        <p class="empty-msg">{{ ui.EMPTY }}</p>
      }
    }
  `,
  styles: `
    section { margin-bottom: var(--space-xl); }
    h2 { margin: 0; font-size: 1.2rem; }
    h3 { margin: 0; font-size: 1.05rem; }
    .muted { color: var(--p-text-muted-color); margin: var(--space-2xs) 0; }
    .cards { list-style: none; margin: var(--space-sm) 0 0; padding: 0; display: grid; gap: var(--space-md);
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 20rem), 1fr)); }
    .card { display: flex; flex-direction: column; align-items: flex-start; gap: var(--space-xs); padding: 1.25rem;
      border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius);
      background: var(--p-content-background); }
    .card p { margin: 0; }
    .card-actions { margin-top: auto; display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs); }
    .card-title { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs); }
    .note { display: flex; flex-wrap: wrap; align-items: center; gap: var(--space-xs); }
  `,
})
export class ReportesCatalogoPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly reportes = inject(ReporteService);
  private readonly session = inject(SessionService);

  readonly ui = REPORTES_UI.CATALOG;
  readonly common = REPORTES_UI.COMMON;

  private readonly reports = signal<ReporteDefinicion[]>([]);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);

  readonly areas = computed(() => REPORTE_AREAS
    .map(area => ({
      ...area,
      reports: this.reports()
        .filter(r => (REPORTE_AREA_POR_CODIGO[r.codigo] ?? 'otros') === area.id)
        .map(r => ({
          ...r,
          help: REPORTE_AYUDA_FISCAL[r.codigo] ?? null,
          formats: r.formatos.map(f => REPORTE_FORMATO_LABELS[f]).join(', '),
          openLabel: this.ui.OPEN_ARIA(r.nombre),
          modulesMessage: this.common.MODULES_REQUIRED(r.modulos),
          customizable: this.session.can('reportes.plantilla.gestionar') && r.personalizable,
          customizeLabel: this.ui.CUSTOMIZE_ARIA(r.nombre),
        })),
    }))
    .filter(area => area.reports.length > 0));

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.reportes.catalogo().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: reports => {
        this.reports.set(reports);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.loadError.set(loadErrorMessage(err, this.ui.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }
}
