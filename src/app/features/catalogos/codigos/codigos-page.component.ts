import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal, computed } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { CODE_SETTINGS_UI } from '@core/constants';
import { InventoryCodeSettings, InventorySettingsService } from '@core/services/inventory-settings.service';
import { SessionService } from '@core/services/session.service';
import { inventarioErrorMessage } from '@core/utils/inventario-errors';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { PreprintedLabelsComponent } from './preprinted-labels.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';

@Component({
  selector: 'app-codigos-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LoadErrorComponent, ReactiveFormsModule, RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, ToggleSwitchModule, FormSectionComponent, PreprintedLabelsComponent],
  template: `
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
    </div>

    @if (loadError()) {
      <app-load-error [message]="loadError()!" (retry)="load()" />
    } @else if (!settings()) {
      <div class="loading-center" role="status"><p-progressSpinner strokeWidth="3" /></div>
    } @else {
      <div class="form form-page">
        <div aria-live="polite">
          @if (notice(); as message) { <p-message [severity]="message.severity" [text]="message.text" /> }
        </div>
        <app-form-section [panel]="true" [level]="2" [heading]="ui.QR_SECTION">
          <div class="switch-row">
            <p-toggleswitch inputId="qr-link" [formControl]="qrAsLink" />
            <div>
              <label for="qr-link">{{ ui.QR_LABEL }}</label>
              <small class="field-hint">{{ ui.QR_HELP }}</small>
            </div>
          </div>
        </app-form-section>
        <app-form-section [panel]="true" [level]="2" [heading]="ui.GS1_SECTION">
          <strong>{{ ui.PREFIX }}</strong>
          @if (settings()!.prefijoGs1) { <code>{{ settings()!.prefijoGs1 }}</code> } @else { <span>{{ ui.NO_PREFIX }}</span> }
          @if (canEditCompany()) {
            <small class="field-hint">{{ ui.PREFIX_HELP }}</small>
            <a routerLink="/administracion/empresa">{{ ui.PREFIX_LINK }}</a>
          } @else {
            <small class="field-hint">{{ ui.PREFIX_ADMIN }}</small>
          }
        </app-form-section>
        <app-preprinted-labels />
      </div>
    }
  `,
  styles: `
    .switch-row { display: flex; gap: 0.75rem; align-items: flex-start; }
    .switch-row div { display: flex; flex-direction: column; gap: 0.25rem; }
    code { align-self: flex-start; }
  `,
})
export class CodigosPageComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly service = inject(InventorySettingsService);

  readonly ui = CODE_SETTINGS_UI;
  private readonly session = inject(SessionService);
  readonly canEditCompany = computed(() => this.session.can('configuracion.identidad.editar'));
  readonly settings = signal<InventoryCodeSettings | null>(null);
  readonly loadError = signal<string | null>(null);
  readonly notice = signal<{ severity: 'success' | 'error'; text: string } | null>(null);
  readonly qrAsLink = new FormControl(false, { nonNullable: true });

  constructor() {
    this.qrAsLink.valueChanges.pipe(takeUntilDestroyed()).subscribe(value => this.save(value));
    this.load();
  }

  load(): void {
    this.loadError.set(null);
    this.settings.set(null);
    this.service.codeSettings().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: settings => this.apply(settings),
      error: err => this.loadError.set(inventarioErrorMessage(err, CODE_SETTINGS_UI.LOAD_ERROR)),
    });
  }

  private save(value: boolean): void {
    this.notice.set(null);
    this.qrAsLink.disable({ emitEvent: false });
    this.service.setQrAsLink(value).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: settings => {
        this.apply(settings);
        this.notice.set({ severity: 'success', text: CODE_SETTINGS_UI.SAVED });
      },
      error: err => {
        this.apply(this.settings()!);
        this.notice.set({ severity: 'error', text: inventarioErrorMessage(err, CODE_SETTINGS_UI.SAVE_ERROR) });
      },
    });
  }

  private apply(settings: InventoryCodeSettings): void {
    this.settings.set(settings);
    this.qrAsLink.enable({ emitEvent: false });
    this.qrAsLink.setValue(settings.qrComoEnlace, { emitEvent: false });
  }
}
