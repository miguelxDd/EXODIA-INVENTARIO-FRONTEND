import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { Observable } from 'rxjs';
import { COMPRAS_UI, CONTRATO_UI } from '@core/constants';
import { Adenda, ContratoSuministro, LiberacionContrato } from '@core/models';
import { ContratoSuministroService, SessionService } from '@core/services';
import { forbiddenText } from '@core/utils/api-error';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { ProductoLabelComponent } from '@shared/components/producto-label/producto-label.component';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { ContratoAdendaDialogComponent } from './contrato-adenda-dialog.component';
import { ContratoLiberarDialogComponent } from './contrato-liberar-dialog.component';

type Action = 'aprobar' | 'suspender' | 'reactivar' | 'terminar';

@Component({
  selector: 'app-contrato-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [CurrencyPipe, DatePipe, DecimalPipe, IsoDatePipe, RouterLink, ButtonModule, ConfirmDialogModule, MessageModule,
    ProgressSpinnerModule, TableModule, TagModule, MotivoDialogComponent, ProductoLabelComponent, TerceroLabelComponent,
    UsuarioNombreComponent, ContratoAdendaDialogComponent, ContratoLiberarDialogComponent],
  templateUrl: './contrato-detail-page.component.html',
  styles: `
    .stack { display: flex; flex-direction: column; gap: 1.25rem; }
    .buttons, header { display: flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    header { justify-content: space-between; }
    h2 { font-size: 1.15rem; margin: 0 0 0.5rem; }
    .facts { display: grid; gap: 0.75rem 1rem; grid-template-columns: repeat(auto-fill, minmax(12rem, 1fr)); margin: 0; }
    .facts dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    .facts dd { margin: 0; overflow-wrap: anywhere; }
    .num { text-align: right; white-space: nowrap; }
    .muted { color: var(--p-text-muted-color); }
    article { border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); padding: 0.75rem; margin-bottom: 0.5rem; }
  `,
})
export class ContratoDetailPageComponent {
  private readonly api = inject(ContratoSuministroService);
  private readonly router = inject(Router);
  private readonly confirm = inject(ConfirmationService);
  private readonly destroyRef = inject(DestroyRef);
  readonly session = inject(SessionService);

  readonly ui = CONTRATO_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  readonly contract = signal<ContratoSuministro | null>(null);
  readonly addenda = signal<Adenda[]>([]);
  readonly releases = signal<LiberacionContrato[]>([]);
  readonly loading = signal(true);
  readonly acting = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly pendingAction = signal<'suspender' | 'terminar' | null>(null);
  readonly proposing = signal(false);
  readonly releasing = signal(false);

  private readonly state = computed(() => this.contract()?.estado);
  readonly actions = computed(() => {
    const state = this.state();
    const can = this.session.can.bind(this.session);
    const list: Action[] = [];
    if (state === 'BORRADOR' && can('compras.contrato.aprobar')) list.push('aprobar');
    if (state === 'VIGENTE' && can('compras.contrato.gestionar')) list.push('suspender');
    if (state === 'SUSPENDIDO' && can('compras.contrato.aprobar')) list.push('reactivar');
    if ((state === 'VIGENTE' || state === 'SUSPENDIDO') && can('compras.contrato.gestionar')) list.push('terminar');
    return list;
  });
  readonly canEdit = computed(() => this.state() === 'BORRADOR' && this.session.can('compras.contrato.gestionar'));
  readonly canPropose = computed(() => (this.state() === 'VIGENTE' || this.state() === 'SUSPENDIDO')
    && this.session.can('compras.contrato.gestionar') && !this.addenda().some(a => a.estado === 'PENDIENTE'));
  readonly canRelease = computed(() => this.state() === 'VIGENTE' && !this.contract()?.vencido && this.session.can('compras.orden.crear'));

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.api.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: contract => {
        this.contract.set(contract);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
    this.api.adendas(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: addenda => this.addenda.set(addenda),
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
    });
    this.api.liberaciones(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: releases => this.releases.set(releases),
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
    });
  }

  edit(): void {
    void this.router.navigate(['/compras/contratos', this.id, 'editar']);
  }

  run(action: Action): void {
    if (action === 'suspender' || action === 'terminar') {
      this.pendingAction.set(action);
      return;
    }
    const contract = this.contract()!;
    this.confirm.confirm({
      header: this.ui.ACTIONS[action], message: this.ui.ACTION_CONFIRM(this.ui.ACTIONS[action], contract.numero),
      icon: 'pi pi-question-circle', acceptLabel: this.ui.ACTIONS[action], rejectLabel: this.common.CANCEL,
      accept: () => this.change(action),
    });
  }

  change(action: Action, reason?: string): void {
    this.send(this.api.cambiarEstado(this.id, action, this.contract()!.version, reason), contract => {
      this.contract.set(contract);
      this.notice.set(this.ui.DONE);
    });
  }

  resolveAddendum(addendum: Adenda, decision: 'aprobar' | 'rechazar'): void {
    this.send(this.api.resolverAdenda(this.id, addendum.id, decision), () => {
      this.notice.set(this.ui.DONE);
      this.load();
    });
  }

  onReleased(releases: LiberacionContrato[]): void {
    const known = new Set(this.releases().map(r => r.ordenId));
    const created = releases.find(r => !known.has(r.ordenId));
    this.releases.set(releases);
    if (created) this.notice.set(this.ui.RELEASE.CREATED(created.numero));
    this.api.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: contract => this.contract.set(contract),
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
    });
  }

  private send<T>(command: Observable<T>, done: (value: T) => void): void {
    this.acting.set(true);
    this.error.set(null);
    this.notice.set(null);
    command.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: value => {
        this.acting.set(false);
        this.pendingAction.set(null);
        done(value);
      },
      error: (err: UiError) => {
        this.acting.set(false);
        this.pendingAction.set(null);
        this.error.set(err.status === 403
          ? serverDetail(err) || forbiddenText(err, this.common.FORBIDDEN_HINT) : serverDetail(err) || this.ui.ACTION_ERROR);
        if (err.status === 409) this.load();
      },
    });
  }
}
