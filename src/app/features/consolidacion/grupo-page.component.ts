import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectButtonModule } from 'primeng/selectbutton';
import { CONSOLIDACION_UI } from '@core/constants/consolidacion.constants';
import { GrupoConsolidacion } from '@core/models/consolidacion.model';
import { ConsolidacionService } from '@core/services/consolidacion.service';
import { gestionError } from '@core/utils/gestion-error';
import { toPeriodo } from '@core/utils/periodo';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { ConsolidadoSectionComponent } from './consolidado-section.component';
import { EliminacionesSectionComponent } from './eliminaciones-section.component';
import { EnviosSectionComponent } from './envios-section.component';
import { MapeosSectionComponent } from './mapeos-section.component';
import { PerimetroSectionComponent } from './perimetro-section.component';
import { PublicacionesSectionComponent } from './publicaciones-section.component';
import { FechaInicialDirective } from '@shared/directives/fecha-inicial.directive';
import { businessNow } from '@core/utils/business-date';

type Seccion = (typeof CONSOLIDACION_UI.SECTIONS)[number]['value'];

const WITH_PERIOD: readonly Seccion[] = ['consolidado', 'eliminaciones', 'envios'];

@Component({
  selector: 'app-grupo-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, DatePickerModule, FechaInicialDirective, ProgressSpinnerModule, SelectButtonModule,
    LoadErrorComponent, ConsolidadoSectionComponent, EliminacionesSectionComponent, EnviosSectionComponent,
    MapeosSectionComponent, PerimetroSectionComponent, PublicacionesSectionComponent],
  template: `
    <div class="page-header">
      <h1>{{ group() ? group()!.codigo + ' · ' + group()!.nombre : ui.TITLE }}</h1>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/consolidacion" />
    </div>
    @if (loading()) {
      <div class="loading-center" role="status"><p-progressSpinner /></div>
    } @else if (error()) {
      <app-load-error [message]="error()!" (retry)="load()" />
    } @else if (group(); as g) {
      <div class="page-toolbar">
        <p-selectbutton [formControl]="section" [options]="sections" optionLabel="label" optionValue="value"
          [allowEmpty]="false" [ariaLabel]="ui.SECTION" />
        @if (needsPeriod()) {
          <p-datepicker appFechaInicial [formControl]="month" view="month" dateFormat="mm/yy" appendTo="body" [ariaLabel]="ui.PERIOD" />
        }
      </div>
      @switch (current()) {
        @case ('consolidado') { <app-consolidado-section [group]="g" [period]="period()" /> }
        @case ('eliminaciones') { <app-eliminaciones-section [group]="g" [period]="period()" /> }
        @case ('envios') { <app-envios-section [group]="g" [period]="period()" /> }
        @case ('perimetro') { <app-perimetro-section [group]="g" (changed)="group.set($event)" /> }
        @case ('mapeos') { <app-mapeos-section [group]="g" (changed)="group.set($event)" /> }
        @case ('publicaciones') { <app-publicaciones-section [group]="g" /> }
      }
    }
  `,
})
export class GrupoPageComponent {
  private readonly api = inject(ConsolidacionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly ui = CONSOLIDACION_UI;
  readonly sections = [...CONSOLIDACION_UI.SECTIONS];
  readonly section = new FormControl<Seccion>('consolidado', { nonNullable: true });
  readonly month = new FormControl(businessNow(), { nonNullable: true });
  readonly current = toSignal(this.section.valueChanges, { initialValue: this.section.value });
  readonly period = toSignal(this.month.valueChanges.pipe(map(toPeriodo)), { initialValue: toPeriodo(this.month.value) });
  readonly needsPeriod = computed(() => WITH_PERIOD.includes(this.current()));
  readonly group = signal<GrupoConsolidacion | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: group => { this.group.set(group); this.loading.set(false); },
      error: (e: unknown) => { this.error.set(gestionError(e, this.ui.LOAD_ERROR)); this.loading.set(false); },
    });
  }
}
