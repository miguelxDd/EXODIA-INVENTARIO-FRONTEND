import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { MultiSelectModule } from 'primeng/multiselect';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { catchError, forkJoin, of } from 'rxjs';
import { ADMIN_MODULES, CANAL_LABELS, NOTIFICACIONES_UI } from '@core/constants';
import { ACCIONES } from '@core/constants/acciones.generated';
import type { CanalAviso, Regla, ReglaDestinatarios, ServicioAcciones, TipoEvento } from '@core/models';
import { NotificacionService, RolService, SessionService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { errorStatus, notificacionError } from '../notificaciones-errors';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const UI = NOTIFICACIONES_UI.RULES;
const COMMON = NOTIFICACIONES_UI.COMMON;
const EMAIL = /^[^\s@]+@[^\s@]+$/;

export function parseAddresses(text: string): string[] {
  return [...new Set(text.split(/[\n,;]+/).map(value => value.trim()).filter(Boolean))];
}

function addresses({ value }: AbstractControl<string>): ValidationErrors | null {
  const list = parseAddresses(value);
  return list.length > 10 || list.some(address => address.length > 150 || !EMAIL.test(address)) ? { addresses: true } : null;
}

const MAX_ACTIONS = 10;

const moduleName = (code: string) => ADMIN_MODULES.find(module => module.value === code)?.label ?? code;

function tooManyActions({ value }: AbstractControl<string[]>): ValidationErrors | null {
  return value.length > MAX_ACTIONS ? { tooMany: true } : null;
}

interface ActionGroup {
  label: string;
  items: { label: string; value: string }[];
}

/** Names come from the live catalog of Accesos; the generated list covers an action the catalog no longer lists. */
export function actionNames(catalog: readonly ServicioAcciones[] | null): (code: string) => string {
  const names = new Map((catalog ?? []).flatMap(s => s.recursos.flatMap(r => r.acciones.map(a => [a.codigo, a.nombre] as const))));
  return code => names.get(code) ?? (ACCIONES as Record<string, { nombre: string } | undefined>)[code]?.nombre ?? UI.UNKNOWN_ACTION;
}

export function actionGroups(catalog: readonly ServicioAcciones[] | null, selected: readonly string[]): ActionGroup[] {
  const groups = (catalog ?? []).filter(s => s.porAccion).map(s => ({
    label: s.nombre ?? moduleName(s.servicio),
    items: s.recursos.flatMap(r => r.acciones.map(a => ({ label: a.nombre, value: a.codigo })))
      .sort((a, b) => a.label.localeCompare(b.label, 'es')),
  })).filter(group => group.items.length);
  const listed = new Set(groups.flatMap(group => group.items.map(item => item.value)));
  const name = actionNames(catalog);
  const others = selected.filter(code => !listed.has(code)).map(code => ({ label: name(code), value: code }));
  return others.length ? [...groups, { label: UI.ACTIONS_OTHERS, items: others }] : groups;
}

function recipients(rule: Regla, actionName: (code: string) => string): string {
  const actions = rule.acciones ?? [];
  const parts = [
    rule.alReceptor ? UI.TO_RECEIVER : '',
    rule.modulos.length ? UI.MODULES_SUMMARY(rule.modulos.map(moduleName).join(', ')) : '',
    actions.length ? UI.ACTIONS_SUMMARY(actions.map(actionName).join(', ')) : '',
    ...rule.correos,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : UI.REQUESTER;
}

@Component({
  selector: 'app-reglas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    ReactiveFormsModule, ButtonModule, CheckboxModule, ConfirmDialogModule, DialogModule, MessageModule, MultiSelectModule,
    ProgressSpinnerModule, TagModule, TextareaModule, FormFieldComponent,
  ],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
      <p-button [label]="common.REFRESH" icon="pi pi-refresh" severity="secondary" [outlined]="true" [disabled]="loading()" (onClick)="load()" />
    </div>

    @if (!canWrite()) { <p class="muted">{{ common.READ_ONLY }}</p> }
    @if (notice()) { <p-message severity="success" role="status" [text]="notice()" /> }
    @if (actionError()) { <p-message severity="error" role="alert" [text]="actionError()" /> }

    @if (loading()) {
      <div class="loading-center" role="status"><p-progressSpinner strokeWidth="3" [ariaLabel]="ui.TITLE" /></div>
    } @else if (loadError()) {
      <div class="note" role="alert">
        <p-message severity="error" [text]="loadError()" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
      </div>
    } @else {
      <ul class="rules">
        @for (row of rows(); track row.rule.tipoEvento) {
          <li class="card">
            <div class="card-head">
              <h2>{{ row.name }}</h2>
              <p-tag [value]="row.rule.personalizada ? ui.CUSTOM : ui.BASE" [severity]="row.rule.personalizada ? 'success' : 'secondary'" />
            </div>
            <dl>
              <dt>{{ ui.CHANNELS }}</dt><dd>{{ row.channels }}</dd>
              <dt>{{ ui.RECIPIENTS }}</dt><dd>{{ row.recipients }}</dd>
            </dl>
            @if (row.rule.privado) { <p class="muted sensitive">{{ row.rule.sensible ? ui.SENSITIVE : ui.PRIVATE }}</p> }
            @if (canWrite()) {
              <div class="card-actions">
                @if (row.rule.personalizada) {
                  <p-button size="small" [label]="ui.RESET" icon="pi pi-undo" severity="secondary" [text]="true"
                    [ariaLabel]="ui.RESET_ARIA(row.name)" (onClick)="confirmReset(row.rule, row.name)" />
                }
                <p-button size="small" [label]="ui.EDIT" icon="pi pi-pencil" [text]="true" [ariaLabel]="ui.EDIT_ARIA(row.name)"
                  (onClick)="edit(row.rule)" />
              </div>
            }
          </li>
        } @empty {
          <li class="empty-msg">{{ ui.EMPTY }}</li>
        }
      </ul>
    }

    <p-dialog [header]="editingName()" [visible]="!!editing()" (visibleChange)="editing.set(null)" [modal]="true" [draggable]="false" styleClass="dialog-md">
      <form class="form" [formGroup]="form" (ngSubmit)="save()">
        @if (conflict()) {
          <div class="note" role="alert">
            <p-message severity="warn" [text]="common.CONFLICT" />
            <p-button type="button" [label]="common.LOAD_CURRENT" icon="pi pi-refresh" severity="secondary" (onClick)="loadCurrent()" />
          </div>
        } @else if (saveError()) {
          <p-message severity="error" role="alert" [text]="saveError()" />
        }
        @if (editing(); as rule) {
          @if (rule.privado) {
            <p-message severity="info" [text]="(rule.sensible ? ui.SENSITIVE : ui.PRIVATE) + ' ' + ui.SENSITIVE_LOCKED" />
          }
        }
        <fieldset>
          <legend>{{ ui.CHANNELS }}</legend>
          <div class="form-check"><p-checkbox inputId="rule-inbox" formControlName="bandeja" [binary]="true" /><label for="rule-inbox">{{ channelLabels['bandeja'] }}</label></div>
          <div class="form-check"><p-checkbox inputId="rule-mail" formControlName="correo" [binary]="true" /><label for="rule-mail">{{ channelLabels['correo'] }}</label></div>
        </fieldset>
        <div class="form-check"><p-checkbox inputId="rule-receiver" formControlName="alReceptor" [binary]="true" /><label for="rule-receiver">{{ ui.TO_RECEIVER }}</label></div>
        <app-form-field [error]="fieldErrors.of('modulos')" [label]="ui.MODULES" for="rule-modules">
          <p-multiselect inputId="rule-modules" formControlName="modulos" [options]="modules" optionLabel="label" optionValue="value"
            [filter]="false" display="chip" appendTo="body" />
        </app-form-field>
        <app-form-field [error]="fieldErrors.of('acciones')" [label]="ui.ACTIONS" for="rule-actions" [hint]="ui.ACTIONS_HINT" [control]="form.controls.acciones"
          [messages]="{ tooMany: ui.ACTIONS_TOO_MANY }">
          <p-multiselect inputId="rule-actions" formControlName="acciones" [options]="actionGroups()" [group]="true"
            optionGroupLabel="label" optionGroupChildren="items" optionLabel="label" optionValue="value"
            [filter]="true" [filterPlaceHolder]="ui.ACTIONS_FILTER" [ariaFilterLabel]="ui.ACTIONS_FILTER" [placeholder]="ui.ACTIONS_PLACEHOLDER"
            display="chip" appendTo="body" />
        </app-form-field>
        @if (catalogFailed() && !editing()?.privado) { <p-message severity="warn" [text]="ui.ACTIONS_UNAVAILABLE" /> }
        <div class="form-check"><p-checkbox inputId="rule-users-mail" formControlName="correoAUsuarios" [binary]="true" /><label for="rule-users-mail">{{ ui.USERS_BY_EMAIL }}</label></div>
        @if (!editing()?.privado) { <p class="muted">{{ ui.USERS_BY_EMAIL_HINT }}</p> }
        <app-form-field [error]="fieldErrors.of('correos')" [label]="ui.ADDRESSES" for="rule-addresses" [hint]="ui.ADDRESSES_HINT" [control]="form.controls.correos"
          [messages]="{ addresses: ui.ADDRESSES_INVALID }">
          <textarea pTextarea id="rule-addresses" rows="3" formControlName="correos"></textarea>
        </app-form-field>
        <div class="form-check"><p-checkbox inputId="rule-resend" formControlName="reenviarInciertos" [binary]="true" /><label for="rule-resend">{{ ui.RESEND }}</label></div>
        <p class="muted">{{ ui.RESEND_HINT }}</p>
        <button type="submit" class="sr-only">{{ common.SAVE }}</button>
      </form>
      <ng-template #footer>
        <p-button type="button" [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="editing.set(null)" />
        <p-button type="button" [label]="common.SAVE" icon="pi pi-save" [loading]="saving()" [disabled]="conflict()" (onClick)="save()" />
      </ng-template>
    </p-dialog>
    <p-confirmDialog />
  `,
  styleUrl: '../notificaciones.scss',
  styles: `
    .rules { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 22rem), 1fr)); gap: 0.75rem; margin: 0; padding: 0; list-style: none; }
    fieldset { display: flex; flex-wrap: wrap; gap: 1rem; margin: 0; padding: 0; border: 0; }
    legend { font-weight: 600; margin-bottom: 0.375rem; }
    .sensitive { margin: 0.5rem 0 0; }
  `,
})
export class ReglasPageComponent {
  private readonly api = inject(NotificacionService);
  private readonly roles = inject(RolService);
  private readonly session = inject(SessionService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);

  readonly ui = UI;
  readonly common = COMMON;
  readonly channelLabels = CANAL_LABELS;
  readonly modules = ADMIN_MODULES.filter(module => module.value !== 'alta_empresas').map(({ value, label }) => ({ value: value as string, label }));
  readonly canWrite = computed(() => this.session.can('notificaciones.regla.gestionar'));
  private readonly types = signal<TipoEvento[]>([]);
  private readonly rules = signal<Regla[]>([]);
  private readonly catalog = signal<ServicioAcciones[] | null>(null);
  readonly catalogFailed = signal(false);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly actionError = signal('');
  readonly notice = signal('');
  readonly editing = signal<Regla | null>(null);
  readonly saving = signal(false);
  readonly conflict = signal(false);
  readonly saveError = signal('');

  readonly form = new FormGroup({
    bandeja: new FormControl(false, { nonNullable: true }),
    correo: new FormControl(false, { nonNullable: true }),
    alReceptor: new FormControl(false, { nonNullable: true }),
    modulos: new FormControl<string[]>([], { nonNullable: true }),
    acciones: new FormControl<string[]>([], { nonNullable: true, validators: [tooManyActions] }),
    correoAUsuarios: new FormControl(false, { nonNullable: true }),
    correos: new FormControl('', { nonNullable: true, validators: [addresses] }),
    reenviarInciertos: new FormControl(false, { nonNullable: true }),
  });
  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  private readonly names = computed(() => new Map(this.types().map(type => [type.codigo, type.nombre])));
  private readonly actionName = computed(() => actionNames(this.catalog()));
  private readonly selectedActions = signal<string[]>([]);
  readonly actionGroups = computed(() => actionGroups(this.catalog(), this.selectedActions()));
  readonly rows = computed(() => this.rules().map(rule => ({
    rule,
    name: this.names().get(rule.tipoEvento) ?? COMMON.UNKNOWN_EVENT,
    channels: rule.canales.map(channel => CANAL_LABELS[channel]).join(', ') || UI.NO_CHANNELS,
    recipients: recipients(rule, this.actionName()),
  })));
  readonly editingName = computed(() => this.names().get(this.editing()?.tipoEvento ?? '') ?? '');

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    const catalog = this.roles.catalog().pipe(catchError(() => of(null)));
    forkJoin([this.api.tipos(), this.api.reglas(), catalog]).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: ([types, rules, actions]) => {
        this.types.set(types);
        this.rules.set(rules);
        this.catalog.set(actions);
        this.catalogFailed.set(actions === null);
        this.loading.set(false);
      },
      error: error => {
        this.loadError.set(notificacionError(error, UI.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  edit(rule: Regla): void {
    this.notice.set('');
    this.actionError.set('');
    this.fill(rule);
  }

  save(): void {
    const rule = this.editing();
    if (!rule || !this.canWrite() || this.saving() || this.conflict()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    this.saving.set(true);
    this.saveError.set('');
    this.api.guardarRegla(rule.tipoEvento, rule.version, this.payload()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: saved => {
        this.replace(saved);
        this.saving.set(false);
        this.editing.set(null);
        this.notice.set(UI.SAVED);
      },
      error: error => {
        if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        if (errorStatus(error) === 409) this.conflict.set(true);
        else this.saveError.set(notificacionError(error, UI.SAVE_ERROR));
      },
    });
  }

  loadCurrent(): void {
    const code = this.editing()?.tipoEvento;
    this.api.reglas().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rules => {
        this.rules.set(rules);
        const rule = rules.find(r => r.tipoEvento === code);
        if (rule) this.fill(rule);
      },
      error: error => {
        this.conflict.set(false);
        this.saveError.set(notificacionError(error, UI.LOAD_ERROR));
      },
    });
  }

  confirmReset(rule: Regla, name: string): void {
    this.confirmation.confirm({
      header: UI.RESET,
      message: UI.RESET_CONFIRM(name),
      acceptLabel: UI.RESET,
      rejectLabel: COMMON.CANCEL,
      accept: () => this.reset(rule),
    });
  }

  reset(rule: Regla): void {
    if (rule.version === null || !this.canWrite()) return;
    this.notice.set('');
    this.actionError.set('');
    this.api.restablecerRegla(rule.tipoEvento, rule.version).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: restored => {
        this.replace(restored);
        this.notice.set(UI.RESTORED);
      },
      error: error => {
        this.actionError.set(notificacionError(error, UI.SAVE_ERROR));
        if (errorStatus(error) === 409) this.reloadRules();
      },
    });
  }

  private replace(rule: Regla): void {
    this.rules.update(rules => rules.map(r => r.tipoEvento === rule.tipoEvento ? rule : r));
  }

  private reloadRules(): void {
    this.api.reglas().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: rules => this.rules.set(rules),
      error: error => this.loadError.set(notificacionError(error, UI.LOAD_ERROR)),
    });
  }

  private fill(rule: Regla): void {
    this.conflict.set(false);
    this.saveError.set('');
    this.form.reset({
      bandeja: rule.canales.includes('bandeja'),
      correo: rule.canales.includes('correo'),
      alReceptor: rule.alReceptor,
      modulos: [...rule.modulos],
      acciones: [...(rule.acciones ?? [])],
      correoAUsuarios: rule.correoAUsuarios,
      correos: rule.correos.join('\n'),
      reenviarInciertos: rule.reenviarInciertos,
    });
    this.selectedActions.set(rule.acciones ?? []);
    const { reenviarInciertos, ...audience } = this.form.controls;
    for (const control of Object.values(audience)) {
      if (rule.privado) control.disable();
      else control.enable();
    }
    if (this.catalogFailed()) this.form.controls.acciones.disable();
    this.editing.set(rule);
  }

  private payload(): ReglaDestinatarios {
    const { bandeja, correo, correos, ...rest } = this.form.getRawValue();
    const canales: CanalAviso[] = [];
    if (bandeja) canales.push('bandeja');
    if (correo) canales.push('correo');
    return { ...rest, canales, correos: parseAddresses(correos) };
  }
}
