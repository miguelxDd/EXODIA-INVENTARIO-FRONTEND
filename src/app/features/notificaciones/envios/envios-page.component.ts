import { DatePipe, NgTemplateOutlet, formatDate } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Subscription, debounce, of, timer } from 'rxjs';
import {
  CANAL_LABELS, ENVIO_ESTADO_LABELS, ENVIO_ESTADO_SEVERITY, NOTIFICACIONES_UI, TIPO_CORREO_PRUEBA,
} from '@core/constants';
import type { Envio, EstadoEnvio } from '@core/models';
import { NotificacionService, SessionService } from '@core/services';
import { readApiError } from '@core/utils/api-error';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { errorStatus, notificacionError } from '../notificaciones-errors';

const PAGE_SIZE = 20;
const TYPING_MS = 300;
const day = (date: Date | null) => date ? formatDate(date, 'yyyy-MM-dd', 'en-US') : undefined;
const UI = NOTIFICACIONES_UI.SENDS;
const COMMON = NOTIFICACIONES_UI.COMMON;

@Component({
  selector: 'app-envios-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    DatePipe, NgTemplateOutlet, ReactiveFormsModule, ButtonModule, ConfirmDialogModule, DatePickerModule, DialogModule,
    InputTextModule, MessageModule,
    PaginatorModule, ProgressSpinnerModule, SelectModule, TableModule, TagModule, MotivoDialogComponent,
  ],
  templateUrl: './envios-page.component.html',
  styleUrl: '../notificaciones.scss',
})
export class EnviosPageComponent {
  private readonly api = inject(NotificacionService);
  private readonly session = inject(SessionService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = UI;
  readonly common = COMMON;
  readonly pageSize = PAGE_SIZE;
  readonly canWrite = computed(() => this.session.can('notificaciones.envio.gestionar'));
  readonly stateOptions = (Object.keys(ENVIO_ESTADO_LABELS) as EstadoEnvio[])
    .map(value => ({ value, label: ENVIO_ESTADO_LABELS[value] }));
  private readonly types = signal<{ value: string; label: string }[]>([]);
  readonly typeOptions = computed(() => [...this.types(), { value: TIPO_CORREO_PRUEBA, label: COMMON.TEST_EVENT }]);
  readonly typesError = signal(false);

  readonly filters = new FormGroup({
    estado: new FormControl<EstadoEnvio | null>(null),
    tipoEvento: new FormControl<string | null>(null),
    destinatario: new FormControl<string | null>(null),
    desde: new FormControl<Date | null>(null),
    hasta: new FormControl<Date | null>(null),
  });
  private readonly values = toSignal(this.filters.valueChanges, { initialValue: this.filters.value });
  readonly hasFilters = computed(() => Object.values(this.values()).some(value => !!value));
  readonly rangeInvalid = computed(() => {
    const { desde, hasta } = this.values();
    return !!desde && !!hasta && day(desde)! > day(hasta)!;
  });

  private readonly items = signal<Envio[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly actionError = signal('');
  readonly notice = signal('');
  readonly busy = signal(false);
  readonly selected = signal<Envio | null>(null);
  readonly closing = signal<Envio | null>(null);
  readonly closeError = signal('');
  private request?: Subscription;

  readonly rows = computed(() => this.items().map(item => this.toRow(item)));
  readonly detail = computed(() => {
    const item = this.selected();
    return item ? this.toRow(item) : null;
  });

  constructor() {
    let typed = '';
    this.filters.valueChanges.pipe(
      // Only the typed address waits; the other filters apply at once.
      debounce(({ destinatario }) => {
        const typing = !!destinatario && destinatario !== typed;
        typed = destinatario ?? '';
        return typing ? timer(TYPING_MS) : of(0);
      }),
      takeUntilDestroyed(),
    ).subscribe(() => this.reload());
    this.loadTypes();
    this.load();
  }

  loadTypes(): void {
    this.typesError.set(false);
    this.api.tipos().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: types => this.types.set(types.map(type => ({ value: type.codigo, label: type.nombre }))),
      error: () => this.typesError.set(true),
    });
  }

  load(): void {
    this.request?.unsubscribe();
    this.loadError.set('');
    const { estado, tipoEvento, destinatario, desde, hasta } = this.filters.getRawValue();
    if (this.rangeInvalid()) {
      this.loading.set(false);
      return;
    }
    this.loading.set(true);
    this.request = this.api.envios({
      estado: estado ?? undefined,
      tipoEvento: tipoEvento ?? undefined,
      destinatario: destinatario?.trim() || undefined,
      desde: day(desde),
      hasta: day(hasta),
      pagina: this.first() / PAGE_SIZE,
      tamano: PAGE_SIZE,
    }).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        this.items.set(page.contenido);
        this.total.set(page.total);
        this.loading.set(false);
      },
      error: error => {
        this.loadError.set(notificacionError(error, UI.LOAD_ERROR));
        this.loading.set(false);
      },
    });
  }

  reload(): void {
    this.first.set(0);
    this.load();
  }

  refresh(): void {
    this.notice.set('');
    this.actionError.set('');
    this.load();
  }

  onPage(event: PaginatorState): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  clearFilters(): void {
    this.filters.reset();
  }

  /** The list may be minutes old: the detail asks for the current state and version. */
  open(item: Envio): void {
    this.actionError.set('');
    this.selected.set(item);
    this.api.envio(item.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: current => {
        if (this.selected()?.id === current.id) this.selected.set(current);
      },
      error: error => this.actionError.set(notificacionError(error, UI.LOAD_ERROR)),
    });
  }

  confirmResend(item: Envio): void {
    this.confirmation.confirm({
      header: UI.RESEND,
      message: UI.RESEND_CONFIRM(item.destinatario ?? UI.NO_RECIPIENT),
      acceptLabel: UI.RESEND,
      rejectLabel: COMMON.CANCEL,
      accept: () => this.resend(item),
    });
  }

  resend(item: Envio): void {
    if (this.busy() || !this.canWrite()) return;
    this.busy.set(true);
    this.notice.set('');
    this.actionError.set('');
    this.api.reenviar(item.id, item.version).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.done(UI.RESEND_DONE),
      error: error => this.failed(error, message => this.actionError.set(message)),
    });
  }

  askClose(item: Envio): void {
    this.closeError.set('');
    this.closing.set(item);
  }

  close(motivo: string): void {
    const item = this.closing();
    if (!item || this.busy() || !this.canWrite()) return;
    this.busy.set(true);
    this.notice.set('');
    this.actionError.set('');
    this.closeError.set('');
    this.api.cerrarEnvio(item.id, item.version, motivo).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => this.done(UI.CLOSE_DONE),
      error: error => this.failed(error, message => this.closeError.set(message)),
    });
  }

  private done(message: string): void {
    this.busy.set(false);
    this.closing.set(null);
    this.selected.set(null);
    this.notice.set(message);
    this.load();
  }

  private failed(error: unknown, show: (message: string) => void): void {
    this.busy.set(false);
    if (errorStatus(error) !== 409) {
      show(notificacionError(error, UI.ACTION_ERROR));
      return;
    }
    this.closing.set(null);
    this.selected.set(null);
    this.actionError.set(readApiError(error).mensajeServidor ?? UI.CHANGED);
    this.load();
  }

  private toRow(item: Envio) {
    return {
      item,
      id: item.id,
      event: item.tipoEvento === TIPO_CORREO_PRUEBA
        ? COMMON.TEST_EVENT
        : this.types().find(type => type.value === item.tipoEvento)?.label ?? COMMON.UNKNOWN_EVENT,
      recipient: item.destinatario ?? UI.NO_RECIPIENT,
      channel: CANAL_LABELS[item.canal] ?? item.canal,
      state: ENVIO_ESTADO_LABELS[item.estado] ?? item.estado,
      severity: ENVIO_ESTADO_SEVERITY[item.estado] ?? 'secondary',
      resend: this.canWrite() && item.reenviable,
      close: this.canWrite() && item.estado === 'INCIERTO',
      help: item.estado === 'INCIERTO'
        ? item.reenviable ? UI.UNCERTAIN_HELP : UI.UNCERTAIN_NO_RESEND
        : item.sensible && !item.reenviable && item.estado !== 'PENDIENTE' && item.estado !== 'ENVIANDO' ? UI.SECRET_NO_RESEND : '',
    };
  }
}
