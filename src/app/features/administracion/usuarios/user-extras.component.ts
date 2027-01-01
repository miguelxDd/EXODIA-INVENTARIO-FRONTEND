import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { ROLES_UI } from '@core/constants/roles.constants';
import type { AccionEfectiva, ServicioAcciones } from '@core/models';
import { RolService, SessionService } from '@core/services';
import { dayStart } from '@core/utils/business-date';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { roleErrorMessage } from '../roles/role-errors';

const UI = ROLES_UI.USER.EXTRAS;

function tomorrow(): Date {
  const date = dayStart(new Date());
  date.setDate(date.getDate() + 1);
  return date;
}

/** Single actions a person has besides its roles. */
@Component({
  selector: 'app-user-extras',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    DatePipe, ReactiveFormsModule, ButtonModule, ConfirmDialogModule, DatePickerModule, InputTextModule, MessageModule,
    SelectModule, TagModule, FormFieldComponent,
  ],
  templateUrl: './user-extras.component.html',
  styleUrl: './user-extras.component.scss',
  host: { role: 'region', 'aria-labelledby': 'user-extras' },
})
export class UserExtrasComponent {
  private readonly service = inject(RolService);
  private readonly session = inject(SessionService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly userId = input.required<number>();
  readonly self = input(false);
  readonly actions = input.required<AccionEfectiva[]>();
  readonly catalog = input.required<ServicioAcciones[]>();
  readonly changed = output<AccionEfectiva[]>();

  readonly ui = UI;
  /** A grant that ends today is not worth giving. */
  readonly minDate = tomorrow();
  readonly saving = signal(false);
  readonly removing = signal('');
  readonly error = signal('');

  readonly form = new FormGroup({
    accion: new FormControl<string | null>(null, Validators.required),
    motivo: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.maxLength(300)] }),
    venceEn: new FormControl<Date | null>(null),
  });
  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.value });

  readonly canManage = computed(() => !this.self() && this.session.can('accesos.usuario.asignar_permisos'));
  readonly extras = computed(() => this.actions().filter(a => a.adicional)
    .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es')));
  // Accesos only lets one hand out what one holds; what a role already gives cannot be added.
  readonly options = computed(() => {
    const held = this.session.actions();
    const byRole = new Set(this.actions().filter(a => a.roles.length).map(a => a.accion));
    return this.catalog().map(service => ({
      label: service.nombre ?? service.servicio,
      items: service.recursos.flatMap(r => r.acciones)
        .filter(a => held.has(a.codigo) && !byRole.has(a.codigo))
        .map(a => ({ value: a.codigo, label: a.nombre, high: a.riesgo === 'ALTO' }))
        .sort((a, b) => a.label.localeCompare(b.label, 'es')),
    })).filter(group => group.items.length).sort((a, b) => a.label.localeCompare(b.label, 'es'));
  });
  readonly valid = computed(() => {
    const { accion, motivo } = this.value();
    return !!accion && !!motivo?.trim() && motivo.length <= 300 && !this.untilError();
  });
  // The picker keeps what was typed, so a rejected date is never taken as "no expiry".
  readonly untilError = computed(() => {
    const until: unknown = this.value().venceEn;
    if (!until) return null;
    if (!(until instanceof Date) || Number.isNaN(until.getTime())) return UI.UNTIL_INVALID;
    return until < this.minDate ? UI.UNTIL_TOO_SOON : null;
  });

  add(): void {
    const { accion, motivo, venceEn } = this.form.getRawValue();
    if (!this.canManage() || !this.valid() || this.saving()) return;
    this.saving.set(true);
    this.error.set('');
    this.service.grantExtra(this.userId(), { accion: accion!, motivo: motivo.trim(), venceEn: venceEn?.toISOString() ?? null })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: actions => {
          this.saving.set(false);
          this.form.reset();
          this.changed.emit(actions);
          this.messages.add({ severity: 'success', summary: UI.SAVED, life: 4000 });
        },
        error: error => {
          this.saving.set(false);
          this.error.set(roleErrorMessage(error, UI.SAVE_ERROR));
        },
      });
  }

  confirmRemove(item: AccionEfectiva): void {
    this.confirmation.confirm({
      header: UI.REMOVE_HEADER,
      message: UI.REMOVE_CONFIRM(item.nombre),
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: UI.REMOVE,
      rejectLabel: UI.CANCEL,
      acceptButtonStyleClass: 'p-button-danger',
      rejectButtonStyleClass: 'p-button-secondary p-button-outlined',
      accept: () => this.remove(item.accion),
    });
  }

  private remove(action: string): void {
    this.removing.set(action);
    this.error.set('');
    this.service.removeExtra(this.userId(), action).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: actions => {
        this.removing.set('');
        this.changed.emit(actions);
        this.messages.add({ severity: 'success', summary: UI.REMOVED, life: 4000 });
      },
      error: error => {
        this.removing.set('');
        this.error.set(roleErrorMessage(error, UI.REMOVE_ERROR));
      },
    });
  }
}
