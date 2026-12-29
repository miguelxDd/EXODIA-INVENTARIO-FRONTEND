import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { catchError, of, switchMap, tap } from 'rxjs';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { ConfirmDialogModule } from 'primeng/confirmdialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { FACTURACION_UI } from '@core/constants';
import { FaltanteSucursal, OrigenEstablecimiento, OrigenEstablecimientoResponse } from '@core/models';
import { EmisorService, SessionService } from '@core/services';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';

interface OriginError {
  userMessage?: string;
  error?: { faltantes?: FaltanteSucursal[] } | null;
}

@Component({
  selector: 'app-establishment-origin',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [ConfirmationService],
  imports: [
    ReactiveFormsModule, RouterLink, ButtonModule, ConfirmDialogModule, MessageModule, ProgressSpinnerModule,
    ToggleSwitchModule, FormSectionComponent, RequiereDeshabilitarDirective,
  ],
  template: `
    <p-confirmDialog key="establishment-origin" />
    <app-form-section [panel]="true" [level]="2" [heading]="ui.TITLE" [description]="ui.DESCRIPTION">
      @if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="3" /></div>
      } @else if (loadError()) {
        <div class="stack">
          <p-message severity="error" [text]="loadError()" />
          <p-button [label]="ui.RETRY" icon="pi pi-refresh" severity="secondary" [outlined]="true" (onClick)="retry()" />
        </div>
      } @else if (state()) {
        <div class="stack">
          @if (saveError()) { <p-message severity="error" role="alert" [text]="saveError()" /> }
          <div class="switch-row" appRequiereDeshabilitar="facturacion.emisor.gestionar">
            <p-toggleswitch inputId="origin-switch" [formControl]="control" (onChange)="ask($event.checked)" />
            <label for="origin-switch">{{ ui.SWITCH }}</label>
          </div>
          <p class="note">{{ active() ? ui.USING_BRANCHES : ui.USING_ISSUER }}</p>
          @if (!active()) { <p-message severity="warn" [text]="ui.WARNING" /> }
          @if (missing().length) {
            <div class="missing">
              <p>{{ active() ? ui.MISSING_ACTIVE : ui.MISSING }}</p>
              <ul>
                @for (item of missing(); track item.nombre) {
                  <li><strong>{{ item.nombre }}</strong>: {{ item.falta.join(', ') }}</li>
                }
              </ul>
              <a routerLink="/administracion/empresa" [queryParams]="{ pestana: 'sucursales' }">{{ ui.GO_TO_BRANCHES }}</a>
            </div>
          }
        </div>
      }
    </app-form-section>
  `,
  styles: `
    .stack { display: flex; flex-direction: column; align-items: flex-start; gap: 0.75rem; }
    .switch-row { display: flex; align-items: center; gap: 0.75rem; }
    .switch-row p-toggleswitch { flex: none; }
    .note { margin: 0; color: var(--p-text-muted-color); }
    .missing p { margin: 0 0 0.25rem; }
    .missing ul { margin: 0 0 0.5rem; padding-left: 1.25rem; }
    .missing a { color: var(--p-primary-color); }
  `,
})
export class EstablishmentOriginComponent {
  private readonly service = inject(EmisorService);
  private readonly confirmation = inject(ConfirmationService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly session = inject(SessionService);
  private readonly canManage = computed(() => this.session.can('facturacion.emisor.gestionar'));

  readonly issuerId = input.required<number>();

  protected readonly ui = FACTURACION_UI.ORIGIN;
  protected readonly control = new FormControl(false, { nonNullable: true });
  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly saveError = signal('');
  protected readonly state = signal<OrigenEstablecimientoResponse | null>(null);
  protected readonly active = computed(() => this.state()?.origen === 'SUCURSAL');
  protected readonly missing = computed(() => this.state()?.faltantes ?? []);

  private readonly attempt = signal(0);
  private readonly request = computed(() => ({ id: this.issuerId(), attempt: this.attempt() }));

  constructor() {
    toObservable(this.request).pipe(
      tap(() => {
        this.loading.set(true);
        this.loadError.set('');
        this.saveError.set('');
        this.state.set(null);
      }),
      switchMap(({ id }) => this.service.establishmentOrigin(id).pipe(
        catchError((err: OriginError) => {
          this.loadError.set(err.userMessage || this.ui.LOAD_ERROR);
          return of(null);
        }),
      )),
      takeUntilDestroyed(),
    ).subscribe(state => {
      this.loading.set(false);
      this.show(state);
    });
  }

  protected retry(): void {
    this.attempt.update(n => n + 1);
  }

  protected ask(checked: boolean): void {
    // The switch keeps the stored value until the API accepts the change.
    this.setSwitch(this.active());
    if (checked === this.active()) return;
    this.confirmation.confirm({
      key: 'establishment-origin',
      header: checked ? this.ui.ENABLE_TITLE : this.ui.DISABLE_TITLE,
      message: checked ? this.ui.ENABLE_CONFIRM : this.ui.DISABLE_CONFIRM,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: checked ? this.ui.ENABLE : this.ui.DISABLE,
      rejectLabel: this.ui.CANCEL,
      rejectButtonProps: { severity: 'secondary', text: true },
      accept: () => this.save(checked ? 'SUCURSAL' : 'EMISOR'),
    });
  }

  private save(origin: OrigenEstablecimiento): void {
    const id = this.issuerId();
    this.saveError.set('');
    this.control.disable({ emitEvent: false });
    this.service.setEstablishmentOrigin(id, origin).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: state => {
        if (id !== this.issuerId()) return;
        this.show(state);
        this.messages.add({
          severity: 'success', summary: this.ui.TITLE,
          detail: state.origen === 'SUCURSAL' ? this.ui.ENABLED_OK : this.ui.DISABLED_OK,
        });
      },
      error: (err: OriginError) => {
        if (id !== this.issuerId()) return;
        const faltantes = err.error?.faltantes;
        const current = this.state();
        this.saveError.set(err.userMessage || this.ui.SAVE_ERROR);
        this.show(current && faltantes ? { ...current, puedeUsarSucursales: false, faltantes } : current);
      },
    });
  }

  private show(state: OrigenEstablecimientoResponse | null): void {
    this.state.set(state);
    this.setSwitch(state?.origen === 'SUCURSAL');
    // Turning it off is always possible; turning it on needs complete branches.
    if (state && this.canManage() && (state.origen === 'SUCURSAL' || state.puedeUsarSucursales)) {
      this.control.enable({ emitEvent: false });
    } else {
      this.control.disable({ emitEvent: false });
    }
  }

  private setSwitch(on: boolean): void {
    this.control.setValue(on, { emitEvent: false });
    // PrimeNG leaves the native input toggled when the value goes back within the same render.
    const input = this.host.nativeElement.querySelector<HTMLInputElement>('#origin-switch');
    if (input) input.checked = on;
  }
}
