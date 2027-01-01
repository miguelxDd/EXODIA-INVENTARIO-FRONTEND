import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TabsModule } from 'primeng/tabs';
import { TagModule } from 'primeng/tag';
import { COMPRAS_UI, PROVEEDOR_UI } from '@core/constants';
import { PerfilProveedor } from '@core/models';
import { ProveedorComercialService, SessionService } from '@core/services';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { UiError, serverDetail } from '../ordenes/orden-utils';
import { ProveedorDesempenoComponent } from './proveedor-desempeno.component';
import { ProveedorDocumentosComponent } from './proveedor-documentos.component';
import { ProveedorFichaComponent } from './proveedor-ficha.component';
import { ProveedorHomologacionComponent } from './proveedor-homologacion.component';
import { ProveedorPreciosComponent } from './proveedor-precios.component';

@Component({
  selector: 'app-proveedor-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonModule, MessageModule, ProgressSpinnerModule, TabsModule, TagModule, TerceroLabelComponent,
    ProveedorDesempenoComponent, ProveedorDocumentosComponent, ProveedorFichaComponent, ProveedorHomologacionComponent,
    ProveedorPreciosComponent],
  template: `
    <div class="page-header">
      <div>
        <h1><app-tercero-label [id]="id" />
          @if (profile(); as p) { <p-tag [value]="ui.STATES[p.estadoVigente]" [severity]="ui.SEVERITY[p.estadoVigente]" /> }
        </h1>
      </div>
      <p-button [label]="ui.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/compras/proveedores" />
    </div>
    <section class="surface-panel">
      @if (loading()) {
        <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
      } @else if (error()) {
        <p-message severity="error" [text]="error()!" role="alert" />
        <p-button [label]="common.RETRY" icon="pi pi-refresh" severity="secondary" (onClick)="load()" />
      } @else {
        <p-tabs value="ficha">
          <p-tablist>
            <p-tab value="ficha">{{ ui.TABS.FILE }}</p-tab>
            @if (profile()) {
              <p-tab value="homologacion">{{ ui.TABS.APPROVAL }}</p-tab>
              <p-tab value="documentos">{{ ui.TABS.DOCUMENTS }}</p-tab>
              <p-tab value="precios">{{ ui.TABS.PRICES }}</p-tab>
              <p-tab value="desempeno">{{ ui.TABS.PERFORMANCE }}</p-tab>
            }
          </p-tablist>
          <p-tabpanels>
            <p-tabpanel value="ficha">
              @if (!profile()) { <p-message severity="info" [text]="ui.NEW_FILE" /> }
              <app-proveedor-ficha [supplierId]="id" [profile]="profile()" [canManage]="canManage" (saved)="profile.set($event)"
                (stale)="load()" />
            </p-tabpanel>
            @if (profile(); as p) {
              <p-tabpanel value="homologacion">
                <app-proveedor-homologacion [profile]="p" (changed)="profile.set($event)" (stale)="load()" />
              </p-tabpanel>
              <p-tabpanel value="documentos"><app-proveedor-documentos [supplierId]="id" [canManage]="canManage" /></p-tabpanel>
              <p-tabpanel value="precios"><app-proveedor-precios [supplierId]="id" [canManage]="canManage" /></p-tabpanel>
              <p-tabpanel value="desempeno"><app-proveedor-desempeno [supplierId]="id" /></p-tabpanel>
            }
          </p-tabpanels>
        </p-tabs>
      }
    </section>
  `,
})
export class ProveedorDetailPageComponent {
  private readonly api = inject(ProveedorComercialService);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = PROVEEDOR_UI;
  readonly common = COMPRAS_UI.COMMON;
  readonly id = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));
  readonly canManage = inject(SessionService).can('compras.proveedor.gestionar');
  readonly profile = signal<PerfilProveedor | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.obtener(this.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: profile => {
        this.profile.set(profile);
        this.loading.set(false);
      },
      error: (err: UiError) => {
        // A supplier without commercial file yet.
        if (err.status === 404) this.profile.set(null);
        else this.error.set(serverDetail(err) || this.ui.LOAD_ERROR);
        this.loading.set(false);
      },
    });
  }
}
