import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { MessageService } from 'primeng/api';
import { TabsModule } from 'primeng/tabs';
import { ToastModule } from 'primeng/toast';
import { ADMINISTRACION_UI } from '@core/constants';
import { SessionService } from '@core/services';
import { HistorialPanelComponent } from '../historial/historial-panel.component';
import { AprobacionesTabComponent } from '../aprobaciones/aprobaciones-tab.component';
import { RegionalTabComponent } from '../regional/regional-tab.component';
import { SucursalesTabComponent } from '../sucursales/sucursales-tab.component';
import { IdentidadTabComponent } from './identidad-tab.component';

type CompanyTab = 'identidad' | 'sucursales' | 'regional' | 'aprobaciones' | 'historial';

@Component({
  selector: 'app-empresa-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [TabsModule, ToastModule, HistorialPanelComponent, IdentidadTabComponent, AprobacionesTabComponent, RegionalTabComponent, SucursalesTabComponent],
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        <h1>{{ ui.TITLE }}</h1>
        <p>{{ ui.SUBTITLE }}</p>
      </div>
    </div>

    <p-tabs [value]="tab()" (valueChange)="select($event)">
      <p-tablist>
        @for (item of tabs(); track item.value) { <p-tab [value]="item.value">{{ item.label }}</p-tab> }
      </p-tablist>
      <p-tabpanels>
        @for (item of tabs(); track item.value) {
          <p-tabpanel [value]="item.value">
            @switch (item.value) {
              @case ('identidad') { @if (identityOpened()) { <app-identidad-tab /> } }
              @case ('sucursales') { @if (tab() === 'sucursales') { <app-sucursales-tab /> } }
              @case ('regional') { @if (tab() === 'regional') { <app-regional-tab /> } }
              @case ('aprobaciones') { @if (tab() === 'aprobaciones') { <app-aprobaciones-tab /> } }
              @case ('historial') { @if (tab() === 'historial') { <app-historial-panel /> } }
            }
          </p-tabpanel>
        }
      </p-tabpanels>
    </p-tabs>
  `,
})
export class EmpresaPageComponent {
  private readonly session = inject(SessionService);

  readonly ui = ADMINISTRACION_UI.COMPANY;
  readonly tabs = computed(() => this.allowedTabs());
  readonly tab = signal<CompanyTab>(this.initialTab());
  private readonly visited = signal(false);
  // Stays rendered once opened, so switching tabs keeps unsaved changes.
  readonly identityOpened = computed(() => this.visited() || this.tab() === 'identidad');

  select(value: unknown): void {
    if (this.tab() === 'identidad') this.visited.set(true);
    this.tab.set(value as CompanyTab);
  }

  private allowedTabs(): { value: CompanyTab; label: string }[] {
    const labels = ADMINISTRACION_UI.TABS;
    const configures = this.session.can('configuracion.empresa.consultar');
    return [
      ...(configures ? [{ value: 'identidad' as const, label: labels.IDENTITY }] : []),
      ...(this.session.canAny('configuracion.sucursal.gestionar', 'configuracion.sucursal.supervisar')
        ? [{ value: 'sucursales' as const, label: labels.BRANCHES }] : []),
      { value: 'regional' as const, label: labels.REGIONAL },
      { value: 'aprobaciones' as const, label: labels.APPROVALS },
      ...(this.session.can('configuracion.historial.consultar') ? [{ value: 'historial' as const, label: labels.HISTORY }] : []),
    ];
  }

  private initialTab(): CompanyTab {
    const asked = inject(ActivatedRoute).snapshot.queryParamMap.get('pestana');
    const tabs = this.tabs();
    return tabs.find(item => item.value === asked)?.value ?? tabs[0].value;
  }
}
