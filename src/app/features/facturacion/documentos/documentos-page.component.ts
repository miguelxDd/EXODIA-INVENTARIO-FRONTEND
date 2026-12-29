import { ActivatedRoute } from '@angular/router';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subject, catchError, of, switchMap, tap } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { DatePickerModule } from 'primeng/datepicker';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { DTE_STATUS_LABELS, DTE_STATUS_SEVERITY, DTE_TYPE_LABELS, FACTURACION_UI } from '@core/constants';
import { DteResponse, Sucursal } from '@core/models';
import { DteFilters, DteService, ScopeOptionsService } from '@core/services';
import { CredentialsNoticeComponent, isCredentialsMissing } from '../credentials-notice.component';
import { establishmentOf } from './dte-establishment';
import { OUT_OF_SCOPE_CODE, readApiError } from '@core/utils/api-error';
import { DteRepresentationComponent } from './dte-representation.component';
import { InvalidarDialogComponent } from './invalidar-dialog.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';

const PAGE_SIZE = 20;

type DteRow = DteResponse & {
  typeLabel: string;
  statusLabel: string;
  statusSeverity: 'success' | 'info' | 'warn' | 'danger' | 'secondary';
  receiverLabel: string;
  canInvalidate: boolean;
  canReconcile: boolean;
};

function receiverLabel(dte: DteResponse): string {
  if (!dte.receptorNombre) {
    return FACTURACION_UI.DOCUMENTS.NO_RECEIVER;
  }
  return dte.receptorNumDocumento ? `${dte.receptorNombre} · ${dte.receptorNumDocumento}` : dte.receptorNombre;
}

function toRow(dte: DteResponse): DteRow {
  return {
    ...dte,
    typeLabel: DTE_TYPE_LABELS[dte.tipoDte] ?? `Tipo ${dte.tipoDte}`,
    statusLabel: DTE_STATUS_LABELS[dte.estado] ?? dte.estado,
    statusSeverity: DTE_STATUS_SEVERITY[dte.estado] ?? 'secondary',
    receiverLabel: receiverLabel(dte),
    canInvalidate: dte.estado === 'TRANSMITIDO',
    canReconcile: dte.estado === 'FIRMADO',
  };
}

function dayKey(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

@Component({
  selector: 'app-documentos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService, MessageService],
  imports: [
    FormsModule, CurrencyPipe, DatePipe, TableModule, ButtonModule, SelectModule, DatePickerModule, DialogModule,
    TagModule, MessageModule, ProgressSpinnerModule, SkeletonModule, ToastModule, ConfirmDialogModule, InvalidarDialogComponent,
    DteRepresentationComponent, CredentialsNoticeComponent, RequiereDirective, RequiereDeshabilitarDirective,
  ],
  templateUrl: './documentos-page.component.html',
  styleUrl: './documentos-page.component.scss',
})
export class DocumentosPageComponent {
  private readonly dte = inject(DteService);
  private readonly scopeOptions = inject(ScopeOptionsService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);

  protected readonly ui = FACTURACION_UI.DOCUMENTS;
  protected readonly pageSize = PAGE_SIZE;
  protected readonly typeOptions = [
    { label: this.ui.ALL, value: null },
    ...Object.entries(DTE_TYPE_LABELS).map(([value, label]) => ({ label: `${value} · ${label}`, value })),
  ];
  protected readonly statusOptions = [
    { label: this.ui.ALL, value: null },
    ...Object.entries(DTE_STATUS_LABELS).map(([value, label]) => ({ label, value })),
  ];

  protected readonly loading = signal(true);
  protected readonly error = signal('');
  protected readonly credentialsMissing = signal(false);
  protected readonly rows = signal<DteRow[]>([]);
  protected readonly total = signal(0);
  protected readonly first = signal(0);

  protected readonly typeFilter = signal<string | null>(null);
  protected readonly statusFilter = signal<string | null>(null);
  protected readonly fromFilter = signal<Date | null>(null);
  protected readonly toFilter = signal<Date | null>(null);
  protected readonly rangeInvalid = computed(() => {
    const from = this.fromFilter();
    const to = this.toFilter();
    return !!from && !!to && dayKey(from) > dayKey(to);
  });
  protected readonly branchFilter = signal<number | null>(null);
  protected readonly hasFilters = computed(() => !!(this.typeFilter() || this.statusFilter()
    || this.branchFilter() !== null || this.fromFilter() || this.toFilter()));

  protected readonly branches = signal<Sucursal[] | null>(null);
  protected readonly branchesFailed = signal(false);
  protected readonly branchOptions = computed(() => [
    { label: this.ui.ALL_BRANCHES, value: null as number | null },
    ...(this.branches() ?? []).map(b => ({
      label: `${b.codigo} · ${b.nombre}${b.activa ? '' : ` (${this.ui.INACTIVE})`}`, value: b.id as number | null,
    })),
  ]);
  protected readonly viewRows = computed(() => {
    const branches = this.branches() ?? [];
    return this.rows().map(row => ({ ...row, establishment: establishmentOf(row, branches) }));
  });

  protected readonly detailVisible = signal(false);
  protected readonly detailLoading = signal(false);
  protected readonly detailError = signal('');
  protected readonly detail = signal<DteRow | null>(null);
  protected readonly detailCredentialsMissing = signal(false);
  protected readonly invalidateVisible = signal(false);
  protected readonly reconciling = signal(false);
  protected readonly detailEstablishment = computed(() => {
    const current = this.detail();
    return current ? establishmentOf(current, this.branches() ?? []) : null;
  });
  protected readonly environment = computed(() => {
    const env = this.detail()?.ambiente;
    return env === '01' ? this.ui.ENV_PROD : env === '00' ? this.ui.ENV_TEST : this.ui.NOT_AVAILABLE;
  });

  private currentPage = 0;
  private readonly pageRequests = new Subject<number>();

  constructor() {
    this.pageRequests.pipe(
      tap(() => {
        this.loading.set(true);
        this.error.set('');
      }),
      switchMap(page => this.dte.list(page, PAGE_SIZE, this.filters()).pipe(
        catchError((err: { userMessage?: string; codigoError?: string | null }) => {
          this.credentialsMissing.set(isCredentialsMissing(err));
          this.error.set(err.userMessage || this.ui.LOAD_ERROR);
          this.loading.set(false);
          return of(null);
        }),
      )),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe(result => {
      if (result) {
        this.credentialsMissing.set(false);
        this.rows.set(result.contenido.map(toRow));
        this.total.set(result.totalElementos);
        this.loading.set(false);
      }
    });
    this.openFromQuery();
    this.loadBranches();
  }

  protected loadBranches(): void {
    this.branchesFailed.set(false);
    // Inactive ones too: old documents still belong to them.
    this.scopeOptions.branches().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: branches => this.branches.set(branches),
      error: () => this.branchesFailed.set(true),
    });
  }

  protected onLazyLoad(event: TableLazyLoadEvent): void {
    const first = event.first ?? 0;
    this.first.set(first);
    this.load(Math.floor(first / PAGE_SIZE));
  }

  protected refresh(): void {
    this.load(this.currentPage);
  }

  protected clearFilters(): void {
    this.typeFilter.set(null);
    this.statusFilter.set(null);
    this.branchFilter.set(null);
    this.fromFilter.set(null);
    this.toFilter.set(null);
    this.applyFilters();
  }

  protected applyFilters(): void {
    if (this.rangeInvalid()) {
      return;
    }
    this.first.set(0);
    this.load(0);
  }

  private filters(): DteFilters {
    const from = this.fromFilter();
    const to = this.toFilter();
    return {
      tipoDte: this.typeFilter() ?? undefined,
      estado: this.statusFilter() ?? undefined,
      fechaDesde: from ? dayKey(from) : undefined,
      fechaHasta: to ? dayKey(to) : undefined,
      sucursalId: this.branchFilter() ?? undefined,
    };
  }

  protected open(row: DteRow): void {
    this.detailCredentialsMissing.set(false);
    this.detail.set(row);
    this.detailVisible.set(true);
    this.fetchDetail(row.codigoGeneracion);
  }

  protected closeDetail(): void {
    this.detailVisible.set(false);
    this.invalidateVisible.set(false);
    this.detail.set(null);
  }

  protected reconcile(): void {
    const current = this.detail();
    if (!current) {
      return;
    }
    this.confirmation.confirm({
      key: 'reconcile',
      header: this.ui.RECONCILE,
      message: this.ui.RECONCILE_CONFIRM,
      icon: 'pi pi-sync',
      acceptLabel: this.ui.RECONCILE,
      rejectLabel: this.ui.CANCEL,
      rejectButtonProps: { severity: 'secondary', text: true },
      accept: () => {
        this.reconciling.set(true);
        this.dte.reconcile(current.codigoGeneracion).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
          next: result => {
            this.reconciling.set(false);
            const settled = result.estado === 'TRANSMITIDO' || result.estado === 'ACEPTADO';
            if (settled) {
              this.applyResult(result, this.ui.RECONCILE_OK);
              return;
            }
            const mh = result.estadoMH ? ` ${this.ui.MH_STATE_PREFIX} ${result.estadoMH}.` : '';
            this.applyResult(result, `${this.ui.RECONCILE_PENDING}${mh}`, 'warn');
          },
          error: (err: { userMessage?: string; codigoError?: string | null }) => {
            this.reconciling.set(false);
            this.detailCredentialsMissing.set(isCredentialsMissing(err));
            this.messages.add({ severity: 'error', summary: this.ui.RECONCILE, detail: err.userMessage || this.ui.RECONCILE_ERROR });
          },
        });
      },
    });
  }

  protected onInvalidated(result: DteResponse): void {
    this.invalidateVisible.set(false);
    this.applyResult(result, this.ui.INVALIDATE_OK);
  }

  private applyResult(result: DteResponse, message: string, severity: 'success' | 'warn' = 'success'): void {
    const row = toRow(result);
    this.detail.set(row);
    this.rows.update(list => list.map(r => (r.codigoGeneracion === row.codigoGeneracion ? row : r)));
    this.messages.add({ severity, summary: row.statusLabel, detail: message });
  }

  private openFromQuery(): void {
    const code = this.route.snapshot.queryParamMap.get('codigo');
    if (!code) return;
    this.dte.getByCode(code).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.detail.set(toRow(result));
        this.detailVisible.set(true);
      },
      error: (err: { codigoError?: string | null }) => {
        this.messages.add({ severity: 'warn', summary: this.ui.DETAIL_TITLE, detail: this.detailMessage(err) });
        this.credentialsMissing.set(isCredentialsMissing(err));
      },
    });
  }

  private fetchDetail(code: string): void {
    this.detailLoading.set(true);
    this.detailError.set('');
    this.dte.getByCode(code).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        this.detailLoading.set(false);
        this.detail.set(toRow(result));
      },
      error: (err: { codigoError?: string | null }) => {
        this.detailLoading.set(false);
        this.detailCredentialsMissing.set(isCredentialsMissing(err));
        this.detailError.set(this.detailMessage(err));
      },
    });
  }

  private detailMessage(err: unknown): string {
    return readApiError(err).codigo === OUT_OF_SCOPE_CODE ? this.ui.DETAIL_NOT_FOUND : this.ui.DETAIL_ERROR;
  }

  private load(page: number): void {
    this.currentPage = page;
    this.pageRequests.next(page);
  }
}
