import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, signal, viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { HttpErrorResponse } from '@angular/common/http';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ConfirmationService } from 'primeng/api';
import { Observable } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { InputNumberModule } from 'primeng/inputnumber';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { StepperModule } from 'primeng/stepper';
import { CATALOGO_UI, REFERENCE_UI } from '@core/constants';
import {
  BloqueoCambio, CambioUnidadResponse, CrearCambioRequest, PrecioVenta, ProductoResponse, ResumenCambioInventario,
  SimulacionCambioRequest, SimulacionCambioResponse, UnidadResponse,
} from '@core/models';
import { CambioUnidadService, ProductoService, SessionService, UnidadService } from '@core/services';
import { VentaService } from '@core/services/venta.service';
import { formatQuantity } from '@core/utils/format-quantity';
import { IdempotentSubmission } from '@core/utils/idempotent-submission';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { CambioProgresoComponent } from './cambio-progreso.component';
import {
  canChangeBaseUnit, equivalentPrice, isOpenChange, localDate, shortUnit, summaryOf, universalFactor, usdTotal, usdUnit,
} from './cambio-unidad.utils';
import { CambioVistaPreviaComponent } from './cambio-vista-previa.component';
import { serverMessage } from '@core/utils/api-error';

type ApiError = HttpErrorResponse & { userMessage?: string };

const kitDecimals = (unit: UnidadResponse | undefined) => Math.min(unit?.decimales ?? 6, 6);

@Component({
  selector: 'app-cambio-unidad-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    ReactiveFormsModule, RouterLink, ButtonModule, CheckboxModule, ConfirmDialogModule, InputNumberModule,
    InputTextModule, MessageModule, SelectModule, SkeletonModule, StepperModule, FormFieldComponent,
    CambioVistaPreviaComponent, CambioProgresoComponent,
  ],
  template: `
    <p-confirmDialog />
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        @if (product(); as p) { <p>{{ ui.SUBTITLE(p.sku + ' · ' + p.nombre) }}</p> }
      </div>
      <a pButton severity="secondary" [text]="true" routerLink="/catalogo/productos">{{ ui.BACK_TO_LIST }}</a>
    </div>

    @if (loading()) {
      <p-skeleton height="12rem" />
    } @else if (loadError()) {
      <p-message severity="error" [text]="loadError()!" />
      <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" [text]="true" (onClick)="load()" />
    } @else if (!change() && !canChange()) {
      <section class="surface-panel">
        <h2>{{ ui.FORBIDDEN_TITLE }}</h2>
        <p>{{ ui.FORBIDDEN_BODY }}</p>
      </section>
    } @else if (!change() && product()?.tipo === 'KIT') {
      <p-message severity="info" [text]="ui.KIT_PRODUCT" />
    } @else {
      <p-stepper [value]="step()" [linear]="true">
        <p-step-list>
          @for (title of ui.STEPS; track title; let i = $index) {
            <p-step [value]="i + 1"><span class="step-title">{{ title }}</span></p-step>
          }
        </p-step-list>
      </p-stepper>
      <h2 class="step-heading" tabindex="-1" #stepHeading>{{ stepTitle() }}</h2>

      @if (error()) { <p-message class="form-alert" severity="error" [text]="error()!" /> }

      @switch (step()) {
        @case (1) {
          <form class="form surface-panel" [formGroup]="targetForm" (ngSubmit)="simulate()" novalidate>
            <p>{{ ui.CURRENT_UNIT }}: <strong>{{ currentUnitLabel() }}</strong></p>
            @if (!unitOptions().length) { <p-message severity="warn" [text]="ui.NO_UNITS" /> }
            <div class="form-grid">
              <app-form-field [label]="ui.NEW_UNIT" for="cu-unit" [hint]="ui.NEW_UNIT_HINT" [control]="targetForm.controls.unidadNuevaId">
                <p-select inputId="cu-unit" [options]="unitOptions()" formControlName="unidadNuevaId" optionLabel="label"
                  optionValue="id" [filter]="true" [placeholder]="ui.PICK_UNIT" appendTo="body" />
              </app-form-field>
              @if (needsFactor()) {
                <app-form-field [label]="factorLabel()" for="cu-factor" [hint]="ui.FACTOR_HINT" [control]="targetForm.controls.factor"
                  [messages]="{ required: ui.FACTOR_REQUIRED, min: ui.FACTOR_REQUIRED }">
                  <p-inputnumber inputId="cu-factor" formControlName="factor" [maxFractionDigits]="12" locale="en-US" />
                </app-form-field>
              }
            </div>
            @if (automaticPhrase()) {
              <p class="phrase" role="status"><strong>{{ automaticPhrase() }}</strong><br />
                <span class="muted">{{ ui.FACTOR_AUTOMATIC }}</span></p>
            }
            @if (busy()) { <p class="muted" role="status">{{ ui.SIMULATING }}</p> }
            <div class="actions">
              <p-button type="submit" [label]="ui.PREVIEW" icon="pi pi-arrow-right" iconPos="right" [loading]="busy()" />
            </div>
          </form>
        }
        @case (2) {
          @if (simulation(); as sim) {
            <app-cambio-vista-previa [simulation]="sim" [units]="units()" />
            @if (reviewError()) { <p-message class="review-error" severity="error" [text]="reviewError()!" /> }
            <div class="actions">
              <p-button [label]="ui.BACK" severity="secondary" [text]="true" (onClick)="goTo(1)" />
              <p-button [label]="ui.REVIEW_AGAIN" icon="pi pi-refresh" severity="secondary" [loading]="busy()" (onClick)="simulate()" />
              <p-button [label]="ui.CONTINUE" icon="pi pi-arrow-right" iconPos="right"
                [disabled]="busy() || !!reviewError() || sim.bloqueos.length > 0" (onClick)="goTo(3)" />
            </div>
          }
        }
        @case (3) {
          <form class="form" [formGroup]="detailForm" (ngSubmit)="review()" novalidate>
            <section class="surface-panel">
              <h2>{{ ui.PRICE_TITLE(newUnit()) }}</h2>
              @if (pricesError()) { <p-message severity="warn" [text]="ui.PRICES_ERROR" /> }
              @else { <p class="muted">{{ currentPriceText() }}</p> }
              <div class="form-grid">
                <app-form-field [label]="ui.PRICE(newUnit())" for="cu-price" [hint]="ui.PRICE_HINT"
                  [control]="detailForm.controls.precio" [messages]="{ min: ui.PRICE_INVALID }">
                  <p-inputnumber inputId="cu-price" formControlName="precio" [maxFractionDigits]="6" locale="en-US" />
                </app-form-field>
              </div>
              @if (suggestion() !== null) {
                <p-button type="button" [label]="suggestionLabel()" [link]="true" (onClick)="useSuggestion()" />
              }
              <div class="form-check">
                <p-checkbox inputId="cu-vat" formControlName="incluyeIva" [binary]="true" />
                <label for="cu-vat">{{ ui.PRICE_INCLUDES_VAT }}</label>
              </div>
            </section>
            @if (kitRows().length) {
              <section class="surface-panel" formGroupName="kits">
                <h2>{{ ui.KIT_QUANTITIES }}</h2>
                <div class="form-grid">
                  @for (kit of kitRows(); track kit.kitId) {
                    <app-form-field [label]="kit.label" [for]="'cu-kit-' + kit.kitId" [hint]="kit.hint" [control]="kit.control"
                      [messages]="{ required: ui.KIT_REQUIRED, min: ui.KIT_REQUIRED, decimals: ui.KIT_DECIMALS(newDecimals()) }">
                      <p-inputnumber [inputId]="'cu-kit-' + kit.kitId" [formControlName]="kit.key"
                        [maxFractionDigits]="6" locale="en-US" />
                    </app-form-field>
                  }
                </div>
              </section>
            }
            <section class="surface-panel">
              <app-form-field [label]="ui.NAME" for="cu-name" [hint]="ui.NAME_HINT(product()!.nombre)">
                <input id="cu-name" pInputText formControlName="nombre" maxlength="250" autocomplete="off" />
              </app-form-field>
            </section>
            <div class="actions">
              <p-button type="button" [label]="ui.BACK" severity="secondary" [text]="true" (onClick)="goTo(2)" />
              <p-button type="submit" [label]="ui.CONTINUE" icon="pi pi-arrow-right" iconPos="right" />
            </div>
          </form>
        }
        @case (4) {
          <form class="form surface-panel" [formGroup]="confirmForm" (ngSubmit)="confirm()" novalidate>
            <h2>{{ ui.SUMMARY }}</h2>
            <dl>
              @for (row of summary(); track row.label) { <div><dt>{{ row.label }}</dt><dd>{{ row.value }}</dd></div> }
            </dl>
            <p-message severity="warn" [text]="ui.CONFIRM_WARNING" />
            <app-form-field [label]="ui.CONFIRM_LABEL(product()!.sku)" for="cu-sku" [control]="confirmForm.controls.sku">
              <input id="cu-sku" pInputText formControlName="sku" autocomplete="off" />
            </app-form-field>
            @if (typedSku() && !skuMatches()) { <small class="muted">{{ ui.CONFIRM_MISMATCH }}</small> }
            @if (busy()) { <p class="muted" role="status">{{ ui.EXECUTING }}</p> }
            <div class="actions">
              <p-button type="button" [label]="ui.BACK" severity="secondary" [text]="true" [disabled]="busy()" (onClick)="goTo(3)" />
              <p-button type="submit" [label]="ui.CONFIRM" severity="danger" [loading]="busy()" [disabled]="!skuMatches()" />
            </div>
          </form>
        }
        @case (5) {
          @if (change(); as current) {
            <app-cambio-progreso [change]="current" [from]="progressUnits().from" [to]="progressUnits().to"
              [number]="documentNumber()" [busy]="busy()" [resuming]="resuming()" [canAct]="canChange()" (resume)="resume()"
              (cancel)="askCancel()"
              (refresh)="refresh()" (restart)="restart()" />
          }
        }
      }
    }
  `,
  styles: `
    :host { display: flex; flex-direction: column; gap: 1rem; min-width: 0; }
    a[pButton] { text-decoration: none; }
    .form { display: flex; flex-direction: column; gap: 1rem; }
    h2 { font-size: 1.05rem; margin: 0 0 0.75rem; }
    p { margin: 0; }
    .actions { display: flex; flex-wrap: wrap; justify-content: flex-end; gap: 0.5rem; }
    .phrase { font-size: 1.1rem; }
    .muted { color: var(--p-text-muted-color); }
    .step-heading { margin: 0; }
    dl { margin: 0; }
    dl div { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 0.25rem 1rem; padding: 0.4rem 0; border-bottom: 1px solid var(--p-content-border-color); }
    dt { color: var(--p-text-muted-color); }
    dd { margin: 0; font-weight: 600; }
    @media (max-width: 767px) {
      .step-title { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
    }
  `,
})
export class CambioUnidadPageComponent {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);
  private readonly session = inject(SessionService);
  private readonly products = inject(ProductoService);
  private readonly unitService = inject(UnidadService);
  private readonly changes = inject(CambioUnidadService);
  private readonly sales = inject(VentaService);
  private readonly confirmation = inject(ConfirmationService);

  private readonly productId = Number(this.route.snapshot.paramMap.get('id'));
  private readonly submission = new IdempotentSubmission();

  readonly ui = CATALOGO_UI.UNIT_CHANGE;
  readonly common = CATALOGO_UI.COMMON;
  readonly canChange = computed(() => canChangeBaseUnit(this.session));

  readonly step = signal(1);
  readonly loading = signal(true);
  readonly loadError = signal<string | null>(null);
  readonly error = signal<string | null>(null);
  readonly busy = signal(false);
  readonly resuming = signal(false);
  readonly reviewError = signal<string | null>(null);
  private readonly stepHeading = viewChild<ElementRef<HTMLElement>>('stepHeading');
  private focusAfterLoad = false;
  readonly stepTitle = computed(() => this.ui.STEP_HEADING(this.step(), this.ui.STEPS.length, this.ui.STEPS[this.step() - 1]));
  readonly product = signal<ProductoResponse | null>(null);
  readonly units = signal<UnidadResponse[]>([]);
  readonly simulation = signal<SimulacionCambioResponse | null>(null);
  readonly change = signal<CambioUnidadResponse | null>(null);
  readonly documentNumber = signal<string | null>(null);
  private readonly currentPrice = signal<PrecioVenta | null>(null);
  readonly pricesError = signal(false);
  readonly summary = signal<{ label: string; value: string }[]>([]);

  readonly targetForm = new FormGroup({
    unidadNuevaId: new FormControl<number | null>(null, Validators.required),
    factor: new FormControl<number | null>({ value: null, disabled: true }, [Validators.required, Validators.min(1e-12)]),
  });
  readonly detailForm = new FormGroup({
    precio: new FormControl<number | null>(null, Validators.min(0)),
    incluyeIva: new FormControl(false, { nonNullable: true }),
    nombre: new FormControl('', { nonNullable: true }),
    kits: new FormGroup<Record<string, FormControl<number | null>>>({}),
  });
  readonly confirmForm = new FormGroup({ sku: new FormControl('', { nonNullable: true }) });

  private readonly targetId = toSignal(this.targetForm.controls.unidadNuevaId.valueChanges, { initialValue: null });
  readonly typedSku = toSignal(this.confirmForm.controls.sku.valueChanges, { initialValue: '' });

  private readonly unitById = computed(() => new Map(this.units().map(u => [u.id, u])));
  private readonly currentUnit = computed(() => this.unitById().get(this.product()?.unidadBaseId ?? 0) ?? null);
  private readonly targetUnit = computed(() => this.unitById().get(this.targetId() ?? 0) ?? null);
  readonly currentUnitLabel = computed(() => {
    const unit = this.currentUnit();
    return unit ? `${unit.codigo} · ${unit.nombre}` : REFERENCE_UI.UNIT_UNAVAILABLE;
  });
  readonly unitOptions = computed(() => this.units()
    .filter(u => u.activo && u.id !== this.product()?.unidadBaseId)
    .map(u => ({ id: u.id, label: `${u.codigo} · ${u.nombre}` })));
  private readonly automaticFactor = computed(() => {
    const from = this.currentUnit();
    const to = this.targetUnit();
    return from && to ? universalFactor(from, to) : null;
  });
  readonly needsFactor = computed(() => !!this.targetUnit() && this.automaticFactor() === null);
  readonly factorLabel = computed(() => this.ui.FACTOR_LABEL(this.short(this.currentUnit()), this.short(this.targetUnit())));
  readonly automaticPhrase = computed(() => {
    const factor = this.automaticFactor();
    return factor === null ? null
      : this.ui.PHRASE(this.short(this.currentUnit()), formatQuantity(factor), this.short(this.targetUnit()));
  });

  readonly progressUnits = computed(() => {
    const change = this.change();
    return { from: this.unitName(change?.unidadAnteriorId), to: this.unitName(change?.unidadNuevaId) };
  });
  readonly newUnit = computed(() => this.unitName(this.simulation()?.unidadNuevaId));
  private readonly oldUnit = computed(() => this.unitName(this.simulation()?.unidadAnteriorId));
  readonly newDecimals = computed(() => kitDecimals(this.unitById().get(this.simulation()?.unidadNuevaId ?? 0)));

  readonly suggestion = computed(() => {
    const price = this.currentPrice();
    const simulation = this.simulation();
    return price && simulation ? equivalentPrice(price.precio, simulation.factor) : null;
  });
  readonly suggestionLabel = computed(() => this.ui.USE_EQUIVALENT(usdUnit(this.suggestion() ?? 0)));
  readonly currentPriceText = computed(() => {
    const price = this.currentPrice();
    return price
      ? this.ui.CURRENT_PRICE(usdUnit(price.precio), this.oldUnit(), price.incluyeIva ? this.ui.WITH_VAT : this.ui.WITHOUT_VAT)
      : this.ui.NO_CURRENT_PRICE;
  });
  readonly kitRows = computed(() => (this.simulation()?.kits ?? []).map(kit => ({
    kitId: kit.kitId,
    key: String(kit.kitId),
    label: `${kit.sku} · ${kit.nombre} (${this.ui.KIT_QUANTITY(this.newUnit())})`,
    hint: this.ui.KIT_CURRENT(formatQuantity(kit.cantidadActual), this.oldUnit()),
    control: this.detailForm.controls.kits.controls[kit.kitId],
  })));

  readonly skuMatches = computed(() =>
    this.typedSku().trim().toLowerCase() === (this.product()?.sku ?? '').toLowerCase());

  constructor() {
    this.targetForm.controls.unidadNuevaId.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      const factor = this.targetForm.controls.factor;
      factor.reset();
      if (this.needsFactor()) factor.enable(); else factor.disable();
      this.simulation.set(null);
      this.error.set(null);
      this.reviewError.set(null);
    });
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set(null);
    this.products.obtenerPorId(this.productId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: product => { this.product.set(product); this.loadUnits(); },
      error: (err: ApiError) => this.failLoad(err),
    });
  }

  goTo(step: number): void {
    if (step === this.step()) return;
    this.step.set(step);
    this.focusStep();
  }

  simulate(): void {
    this.error.set(null);
    this.reviewError.set(null);
    if (this.targetForm.invalid) {
      this.targetForm.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const request = this.targetRequest();
    this.busy.set(true);
    this.changes.simular(this.productId, request).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: simulation => {
        this.busy.set(false);
        this.showSimulation(simulation);
        // Kept in the URL so coming back from a blocking document lands on the same preview.
        void this.router.navigate([], {
          relativeTo: this.route, replaceUrl: true,
          queryParams: { unidad: request.unidadNuevaId, factor: request.factor ?? null }, queryParamsHandling: 'merge',
        });
      },
      error: (err: ApiError) => {
        this.busy.set(false);
        const message = this.message(err, this.ui.SIMULATION_ERROR);
        if (this.step() === 2) this.reviewError.set(this.ui.STALE_PREVIEW(message));
        else this.error.set(message);
      },
    });
  }

  useSuggestion(): void {
    this.detailForm.controls.precio.setValue(this.suggestion());
  }

  review(): void {
    this.error.set(null);
    if (this.detailForm.invalid) {
      this.detailForm.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const simulation = this.simulation()!;
    const { precio, incluyeIva, nombre } = this.detailForm.getRawValue();
    const inventory = summaryOf<ResumenCambioInventario>(simulation.participantes, 'inventario');
    const price = precio == null ? this.ui.SUMMARY_NO_PRICE
      : `${this.ui.PER(usdUnit(precio), this.newUnit())} ${incluyeIva ? this.ui.WITH_VAT : this.ui.WITHOUT_VAT}`;
    this.summary.set([
      { label: this.ui.SUMMARY_FACTOR, value: this.ui.PHRASE(this.oldUnit(), formatQuantity(simulation.factor), this.newUnit()) },
      { label: this.ui.SUMMARY_CONTAINERS, value: String(inventory?.contenedores.length ?? 0) },
      { label: this.ui.TOTAL_VALUE, value: usdTotal(inventory?.valorTotalAntes ?? 0) },
      { label: this.ui.SUMMARY_PRICE, value: price },
      ...(nombre.trim() ? [{ label: this.ui.SUMMARY_NAME, value: nombre.trim() }] : []),
    ]);
    this.confirmForm.reset();
    this.goTo(4);
  }

  confirm(): void {
    if (!this.skuMatches() || this.busy()) return;
    const request = this.createRequest();
    this.error.set(null);
    this.busy.set(true);
    this.changes.crear(this.productId, request, this.submission.keyFor(request))
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: change => { this.busy.set(false); this.showChange(change); },
        error: (err: ApiError) => this.failCreate(err),
      });
  }

  resume(): void {
    this.resuming.set(true);
    this.act(this.changes.reanudar(this.change()!.id));
  }

  askCancel(): void {
    this.confirmation.confirm({
      header: this.ui.CANCEL_CONFIRM_TITLE,
      message: this.ui.CANCEL_CONFIRM,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.CANCEL_CHANGE,
      rejectLabel: this.ui.KEEP,
      accept: () => this.act(this.changes.cancelar(this.change()!.id)),
    });
  }

  refresh(): void {
    this.act(this.changes.obtener(this.change()!.id));
  }

  restart(): void {
    this.change.set(null);
    this.simulation.set(null);
    this.error.set(null);
    this.submission.reset();
    this.step.set(1);
    this.focusAfterLoad = true;
    void this.router.navigate([], { relativeTo: this.route, replaceUrl: true, queryParams: {} });
    this.load();
  }

  private act(request$: ReturnType<CambioUnidadService['obtener']>): void {
    this.error.set(null);
    this.busy.set(true);
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: change => { this.settleAction(); this.showChange(change); },
      error: (err: ApiError) => {
        this.settleAction();
        this.error.set(this.message(err, this.ui.ACTION_ERROR));
        const card = this.cardOf(err);
        if (card) this.showChange(card);
        else this.reloadChange();
      },
    });
  }

  private settleAction(): void {
    this.busy.set(false);
    this.resuming.set(false);
  }

  private focusStep(): void {
    afterNextRender(() => this.stepHeading()?.nativeElement.focus(), { injector: this.injector });
  }

  private reloadChange(): void {
    this.changes.obtener(this.change()!.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: change => this.showChange(change),
      // The action error is already on screen.
      error: () => undefined,
    });
  }

  private failCreate(err: ApiError): void {
    const card = this.cardOf(err);
    const blockers = (err.error?.datos as { bloqueos?: BloqueoCambio[] } | undefined)?.bloqueos;
    if (card) {
      this.showCreateError(err);
      this.showChange(card);
    } else if (blockers?.length) {
      this.showCreateError(err);
      this.simulation.update(current => current && { ...current, bloqueos: blockers });
      this.goTo(2);
    } else if (err.status === 409) {
      // Also the answer while the change is still running, so it is not yet a version conflict.
      this.recover(err, () => this.checkVersion(err));
    } else {
      this.recover(err, () => this.showCreateError(err));
    }
  }

  private showCreateError(err: ApiError): void {
    this.busy.set(false);
    this.error.set(this.message(err, this.ui.CREATE_ERROR));
  }

  // The answer was lost (network, 5xx) or refused: the change may exist, so it is looked up before offering a retry.
  private recover(err: ApiError, none: () => void): void {
    this.changes.delProducto(this.productId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: list => {
        const open = list.find(isOpenChange);
        if (!open) return none();
        this.showCreateError(err);
        this.showChange(open);
      },
      error: () => this.showCreateError(err),
    });
  }

  private checkVersion(err: ApiError): void {
    this.products.obtenerPorId(this.productId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: product => {
        this.showCreateError(err);
        if (product.version === this.product()!.version) return;
        this.product.set(product);
        this.submission.reset();
        this.error.update(message => `${message} ${this.ui.VERSION_CONFLICT}`);
        this.goTo(1);
      },
      error: () => this.showCreateError(err),
    });
  }

  private loadUnits(): void {
    this.unitService.listar().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: units => { this.units.set(units); this.loadChange(); },
      error: (err: ApiError) => this.failLoad(err),
    });
  }

  private loadChange(): void {
    const requested = this.route.snapshot.queryParamMap.get('cambio');
    const request$: Observable<CambioUnidadResponse | CambioUnidadResponse[]> =
      requested ? this.changes.obtener(requested) : this.changes.delProducto(this.productId);
    request$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: result => {
        const change = Array.isArray(result) ? result.find(isOpenChange) : result;
        this.loading.set(false);
        if (this.focusAfterLoad) this.focusStep();
        this.focusAfterLoad = false;
        if (change) this.showChange(change);
        else this.restoreTarget();
      },
      error: (err: ApiError) => this.failLoad(err),
    });
  }

  private restoreTarget(): void {
    const params = this.route.snapshot.queryParamMap;
    const unit = Number(params.get('unidad'));
    if (!this.canChange() || !this.unitOptions().some(o => o.id === unit)) return;
    this.targetForm.controls.unidadNuevaId.setValue(unit);
    const factor = Number(params.get('factor'));
    if (factor > 0 && this.needsFactor()) this.targetForm.controls.factor.setValue(factor);
    if (this.targetForm.valid) this.simulate();
  }

  private showSimulation(simulation: SimulacionCambioResponse): void {
    const captured = this.detailForm.controls.kits.getRawValue();
    const decimals = kitDecimals(this.unitById().get(simulation.unidadNuevaId));
    const controls = simulation.kits.map(kit => [String(kit.kitId), new FormControl<number | null>(
      captured[String(kit.kitId)] ?? kit.cantidadNueva, [
        Validators.required, Validators.min(0.000001),
        control => control.value == null || Number(control.value.toFixed(decimals)) === control.value ? null : { decimals: true },
      ])] as const);
    this.detailForm.setControl('kits', new FormGroup<Record<string, FormControl<number | null>>>(Object.fromEntries(controls)));
    this.simulation.set(simulation);
    this.goTo(2);
    this.loadPrice(simulation.unidadAnteriorId);
  }

  private loadPrice(unitId: number): void {
    this.currentPrice.set(null);
    this.pricesError.set(false);
    const today = localDate();
    this.sales.precios(0, 100, this.productId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: page => {
        const current = page.contenido
          .filter(p => p.unidadId === unitId && p.vigenteDesde <= today && (!p.vigenteHasta || p.vigenteHasta >= today))
          .sort((a, b) => b.vigenteDesde.localeCompare(a.vigenteDesde))[0] ?? null;
        this.currentPrice.set(current);
        if (current && !this.detailForm.controls.incluyeIva.dirty) {
          this.detailForm.controls.incluyeIva.setValue(current.incluyeIva);
        }
      },
      error: () => this.pricesError.set(true),
    });
  }

  private showChange(change: CambioUnidadResponse): void {
    this.change.set(change);
    this.goTo(5);
    // A cancelled change keeps its key bound to the failure; the next attempt is a new command.
    if (change.estado === 'CANCELADO') this.submission.reset();
    void this.router.navigate([], { relativeTo: this.route, replaceUrl: true, queryParams: { cambio: change.id } });
    this.loadNumber(change);
  }

  private loadNumber(change: CambioUnidadResponse): void {
    this.documentNumber.set(null);
    if (change.estado !== 'COMPLETADO' || !this.session.can('inventario.kardex.consultar')) return;
    this.changes.numeroInventario(change.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: number => this.documentNumber.set(number),
      // Only a reference: the change is complete without it.
      error: () => undefined,
    });
  }

  private targetRequest(): SimulacionCambioRequest {
    const { unidadNuevaId, factor } = this.targetForm.getRawValue();
    return this.needsFactor() ? { unidadNuevaId: unidadNuevaId!, factor: factor! } : { unidadNuevaId: unidadNuevaId! };
  }

  private createRequest(): CrearCambioRequest {
    const { precio, incluyeIva, nombre, kits } = this.detailForm.getRawValue();
    return {
      ...this.targetRequest(),
      versionProducto: this.product()!.version,
      preciosNuevos: precio == null ? [] : [{ precio, incluyeIva, vigenteDesde: localDate() }],
      cantidadesKit: Object.entries(kits).map(([kitId, cantidad]) => ({ kitId: Number(kitId), cantidad: cantidad! })),
      ...(nombre.trim() ? { nombreNuevo: nombre.trim() } : {}),
      confirmacionSku: this.confirmForm.controls.sku.value.trim(),
    };
  }

  private cardOf(err: ApiError): CambioUnidadResponse | null {
    const data = err.error?.datos as CambioUnidadResponse | undefined;
    return data?.id && Array.isArray(data.pasos) ? data : null;
  }

  private failLoad(err: ApiError): void {
    this.loading.set(false);
    this.loadError.set(this.message(err, this.ui.LOAD_ERROR));
  }

  private message(err: ApiError, fallback: string): string {
    return serverMessage(err) ?? err.userMessage ?? fallback;
  }

  private unitName(id: number | undefined): string {
    return this.short(this.unitById().get(id ?? 0) ?? null);
  }

  private short(unit: UnidadResponse | null): string {
    return unit ? shortUnit(unit) : REFERENCE_UI.UNIT_UNAVAILABLE;
  }
}
