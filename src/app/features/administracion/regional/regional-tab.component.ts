import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, computed, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { forkJoin } from 'rxjs';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { ADMINISTRACION_UI } from '@core/constants';
import type { ConfiguracionRegional, OpcionesRegionales } from '@core/models';
import { RegionalService, SessionService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { adminErrorMessage } from '../admin-errors';

const UI = ADMINISTRACION_UI.REGIONAL;
const SAMPLE_AMOUNT = 1234.5;
const nonNull = { nonNullable: true } as const;

type Field = 'pais' | 'moneda' | 'zonaHoraria' | 'idioma' | 'formato';

@Component({
  selector: 'app-regional-tab',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, ButtonModule, MessageModule, ProgressSpinnerModule, SelectModule, FormFieldComponent, FormSectionComponent, RequiereDeshabilitarDirective],
  template: `
    @if (loading()) {
      <div class="loading-center" role="status" aria-live="polite"><p-progressSpinner strokeWidth="3" /></div>
    } @else if (loadError()) {
      <p-message severity="error" [text]="loadError()" />
      <p-button class="retry" [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
    } @else {
      <form class="form form-page" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (saveError()) {
          <p-message class="form-alert" severity="error" [text]="saveError()" />
          <p-button class="retry" type="button" [label]="ui.RELOAD" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
        }
        @if (!editable()) { <p-message severity="info" [text]="ui.READ_ONLY" /> }
        <app-form-section [panel]="true" [level]="2" [heading]="ui.HEADING" [description]="ui.INTRO">
          <p class="note">{{ ui.FISCAL_NOTE }} {{ ui.ADOPTION_NOTE }}</p>
          <div class="form-grid">
            @for (field of fields(); track field.name) {
              <app-form-field [label]="field.label" [for]="'reg-' + field.name" [control]="form.controls[field.name]">
                <p-select [inputId]="'reg-' + field.name" [formControlName]="field.name" [options]="field.options"
                  optionLabel="label" optionValue="value" [filter]="field.options.length > 10" filterBy="label" appendTo="body" />
              </app-form-field>
            }
          </div>
          <dl class="example" aria-live="polite">
            <dt>{{ ui.EXAMPLE }}</dt>
            <dd>{{ ui.EXAMPLE_DATE }}: <strong>{{ example().date }}</strong></dd>
            <dd>{{ ui.EXAMPLE_AMOUNT }}: <strong>{{ example().amount }}</strong></dd>
          </dl>
        </app-form-section>
        <div class="form-actions form-actions--sticky">
          <p-button type="button" [label]="common.DISCARD" severity="secondary" [outlined]="true"
            [disabled]="form.pristine || saving()" (onClick)="reset()" />
          <p-button type="submit" appRequiereDeshabilitar="configuracion.regional.editar" [label]="common.SAVE" icon="pi pi-check"
            [loading]="saving()" [disabled]="editable() && form.pristine" />
        </div>
      </form>
    }
  `,
  styles: `
    .retry { display: inline-block; margin-top: 0.75rem; }
    .note { margin: 0 0 1rem; color: var(--p-text-muted-color); }
    .example { margin: 1rem 0 0; overflow-wrap: anywhere; }
    .example dt { font-size: 0.8125rem; color: var(--p-text-muted-color); }
    .example dd { margin: 0.25rem 0 0; }
  `,
})
export class RegionalTabComponent implements OnInit {
  private readonly service = inject(RegionalService);
  private readonly session = inject(SessionService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = UI;
  readonly common = ADMINISTRACION_UI.COMMON;
  readonly editable = computed(() => this.session.can('configuracion.regional.editar'));
  readonly loading = signal(true);
  readonly saving = signal(false);
  readonly loadError = signal('');
  readonly saveError = signal('');
  private readonly current = signal<ConfiguracionRegional | null>(null);
  private readonly options = signal<OpcionesRegionales | null>(null);

  readonly form = new FormGroup({
    pais: new FormControl('', nonNull),
    moneda: new FormControl('', nonNull),
    zonaHoraria: new FormControl('', nonNull),
    idioma: new FormControl('', nonNull),
    formato: new FormControl('', nonNull),
  });
  private readonly values = toSignal(this.form.valueChanges, { initialValue: this.form.value });

  readonly fields = computed(() => {
    const options = this.options();
    const currencies = new Intl.DisplayNames(['es'], { type: 'currency' });
    const languages = new Intl.DisplayNames(['es'], { type: 'language' });
    const regions = new Intl.DisplayNames(['es'], { type: 'region' });
    const list = (values: string[] | undefined, label: (value: string) => string) =>
      (values ?? []).map(value => ({ value, label: label(value) }));
    const field = (name: Field, options: { value: string; label: string }[]) => ({ name, label: UI.FIELDS[name], options });
    return [
      field('pais', list(options?.paises, code => regions.of(code) ?? code)
        .sort((a, b) => a.label.localeCompare(b.label, 'es'))),
      field('moneda', list(options?.monedas, code => `${code} · ${currencies.of(code) ?? code}`)),
      field('zonaHoraria', list(options?.zonasHorarias, zone => zone.replaceAll('_', ' '))),
      field('idioma', list(options?.idiomas, code => languages.of(code) ?? code)),
      field('formato', list(options?.formatos, code => languages.of(code) ?? code)),
    ];
  });

  readonly example = computed(() => {
    const { moneda, zonaHoraria, formato } = this.values();
    if (!moneda || !zonaHoraria || !formato) return { date: '', amount: '' };
    return {
      date: new Intl.DateTimeFormat(formato, { dateStyle: 'long', timeStyle: 'short', timeZone: zonaHoraria }).format(new Date()),
      amount: new Intl.NumberFormat(formato, { style: 'currency', currency: moneda }).format(SAMPLE_AMOUNT),
    };
  });

  constructor() {
    effect(() => {
      const editable = this.editable();
      untracked(() => (editable ? this.form.enable() : this.form.disable()));
    });
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.saveError.set('');
    forkJoin({ settings: this.service.current(), options: this.service.options() })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: ({ settings, options }) => {
          this.options.set(options);
          this.apply(settings);
          this.loading.set(false);
        },
        error: error => {
          this.loadError.set(adminErrorMessage(error, UI.LOAD_ERROR));
          this.loading.set(false);
        },
      });
  }

  reset(): void {
    const settings = this.current();
    if (settings) this.apply(settings);
    this.saveError.set('');
  }

  save(): void {
    const settings = this.current();
    if (!settings || !this.editable() || this.saving()) return;
    this.saving.set(true);
    this.saveError.set('');
    this.service.update({ ...this.form.getRawValue(), version: settings.version })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: saved => {
          this.apply(saved);
          this.saving.set(false);
          this.messages.add({ severity: 'success', summary: UI.SAVE_SUCCESS, life: 4000 });
        },
        error: error => {
          this.saveError.set(adminErrorMessage(error, UI.SAVE_ERROR));
          this.saving.set(false);
        },
      });
  }

  private apply(settings: ConfiguracionRegional): void {
    this.current.set(settings);
    this.form.reset({
      pais: settings.pais ?? 'SV', moneda: settings.moneda, zonaHoraria: settings.zonaHoraria, idioma: settings.idioma, formato: settings.formato,
    });
    if (!this.editable()) this.form.disable();
  }
}
