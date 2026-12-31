import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked, Injector } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { MessageModule } from 'primeng/message';
import { Subject, catchError, forkJoin, of, switchMap, tap } from 'rxjs';
import { CATALOGO_UI } from '@core/constants';
import { ConfigMerma } from '@core/models';
import { ConfiguracionProductoService, MermaService } from '@core/services';
import { forbiddenText, serverMessage } from '@core/utils/api-error';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { serverFieldErrors } from '@core/utils/server-field-errors';
import { focusFirstError } from '@shared/forms/focus-first-error';

type ApiError = HttpErrorResponse & { userMessage?: string };

// Inventory falls back to the product tolerance only when no limit covers it (LimitesMerma).
export function toleranceStatus(limits: ConfigMerma[], productoId: number): string {
  const ui = CATALOGO_UI.PRODUCT_INVENTORY;
  if (limits.some(l => l.productoId === productoId && l.bodegaId == null)) return ui.REPLACED_OWN;
  if (limits.some(l => l.productoId == null && l.bodegaId == null)) return ui.REPLACED_GENERAL;
  return limits.some(l => l.productoId === productoId) ? ui.PARTIAL : ui.APPLIES;
}

@Component({
  selector: 'app-producto-inventario',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, InputNumberModule, MessageModule, FormFieldComponent],
  template: `
    @if (loadError()) {
      <p-message severity="error" [text]="loadError()!" />
      <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
    } @else if (loading()) {
      <div class="loading-center" role="status"><i class="pi pi-spin pi-spinner" aria-hidden="true"></i></div>
    } @else {
      <form class="form" [formGroup]="form" (ngSubmit)="save()" novalidate>
        @if (saveError()) { <p-message class="form-alert" severity="error" [text]="saveError()!" /> }
        <app-form-field [error]="fieldErrors.of('tolerancia')" class="tolerance" [label]="ui.FIELD" for="inv-tolerance" [control]="form.controls.tolerancia"
          [hint]="ui.HELP" [messages]="{ min: ui.RANGE, max: ui.RANGE }">
          <p-inputnumber inputId="inv-tolerance" formControlName="tolerancia" [maxFractionDigits]="6" locale="en-US" />
        </app-form-field>
        <p class="status" role="status">{{ status() }}</p>
        <div class="actions">
          <a class="link" routerLink="/operaciones/mermas" [queryParams]="{ tab: 'limits' }">{{ ui.LIMITS_LINK }}</a>
          <p-button type="submit" [label]="common.SAVE" icon="pi pi-check" [loading]="saving()" />
        </div>
      </form>
    }
  `,
  styles: `
    .tolerance { display: block; max-width: 36rem; }
    .status { font-weight: 600; }
    .actions { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.75rem; }
    .link { color: var(--p-primary-color); }
  `,
})
export class ProductoInventarioComponent {
  private readonly service = inject(ConfiguracionProductoService);
  private readonly mermas = inject(MermaService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly productoId = input.required<number>();

  readonly ui = CATALOGO_UI.PRODUCT_INVENTORY;
  readonly common = CATALOGO_UI.COMMON;
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly saving = signal(false);
  readonly saveError = signal<string | null>(null);
  private readonly limits = signal<ConfigMerma[] | null>(null);
  readonly status = computed(() => {
    const limits = this.limits();
    return limits ? toleranceStatus(limits, this.productoId()) : this.ui.LIMITS_UNKNOWN;
  });

  readonly form = new FormGroup({
    tolerancia: new FormControl<number | null>(null, [Validators.min(0), Validators.max(100)]),
  });

  private readonly requests = new Subject<void>();

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.requests.pipe(
      tap(() => { this.loading.set(true); this.loadError.set(null); }),
      switchMap(() => forkJoin({
        config: this.service.obtener(this.productoId()),
        limits: this.mermas.limits().pipe(catchError(() => of(null))),
      }).pipe(catchError((err: ApiError) => {
        this.loadError.set(this.describe(err, this.ui.LOAD_ERROR));
        return of(null);
      }))),
      takeUntilDestroyed(),
    ).subscribe(data => {
      this.loading.set(false);
      if (!data) return;
      this.limits.set(data.limits);
      this.form.reset({ tolerancia: data.config.toleranciaMerma ?? 0 });
    });
    effect(() => {
      this.productoId();
      untracked(() => this.load());
    });
  }

  load(): void { this.requests.next(); }

  save(): void {
    this.saveError.set(null);
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    this.saving.set(true);
    this.service.guardarTolerancia(this.productoId(), this.form.controls.tolerancia.value ?? 0)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: config => {
          this.saving.set(false);
          this.form.reset({ tolerancia: config.toleranciaMerma ?? 0 });
          this.toast.add({ severity: 'success', summary: this.ui.SAVED });
        },
        error: (err: ApiError) => { if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector); this.saving.set(false); this.saveError.set(this.describe(err, this.ui.SAVE_ERROR)); },
      });
  }

  private describe(err: ApiError, fallback: string): string {
    if (err.status === 403) return forbiddenText(err, this.common.FORBIDDEN_HINT);
    return serverMessage(err) ?? err.userMessage ?? fallback;
  }
}
