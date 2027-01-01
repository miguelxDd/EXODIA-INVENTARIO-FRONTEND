import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SkeletonModule } from 'primeng/skeleton';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { PLATFORM_UI } from '@core/constants/plataforma.constants';
import { COMPANY_STATE } from '@core/constants/tenant.constants';
import type { FichaEmpresa, HistorialItem } from '@core/models';
import { PlataformaService } from '@core/services/plataforma.service';
import { readApiError } from '@core/utils/api-error';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { adminErrorMessage } from '../admin-errors';
import { CompanyProvisioningPanelComponent } from './company-provisioning-panel.component';
import { CompanyStateDialogComponent, type StateAction } from './company-state-dialog.component';

const UI = PLATFORM_UI.FILE;

@Component({
  selector: 'app-company-file-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [
    DatePipe, RouterLink, ButtonModule, MessageModule, SkeletonModule, TagModule, ToastModule,
    RequiereDeshabilitarDirective, CompanyProvisioningPanelComponent, CompanyStateDialogComponent,
  ],
  templateUrl: './company-file-page.component.html',
  styleUrl: './company-file-page.component.scss',
})
export class CompanyFilePageComponent {
  private readonly service = inject(PlataformaService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly panel = viewChild(CompanyProvisioningPanelComponent);
  readonly companyId = Number(inject(ActivatedRoute).snapshot.paramMap.get('id'));

  readonly ui = UI;
  readonly list = PLATFORM_UI;
  readonly actionsUi = PLATFORM_UI.ACTIONS_STATE;
  readonly company = signal<FichaEmpresa | null>(null);
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly action = signal<StateAction | null>(null);

  readonly state = computed(() => COMPANY_STATE[this.company()?.estado ?? 'ACTIVA']);
  readonly canSuspend = computed(() => this.company()?.estado === 'ACTIVA' && !this.company()?.plataforma);
  readonly canReactivate = computed(() => this.company()?.estado === 'SUSPENDIDA');
  readonly canClose = computed(() => this.company()?.estado !== 'BAJA' && !this.company()?.plataforma);
  readonly identity = computed(() => {
    const company = this.company();
    if (!company) return [];
    const fields = ['codigo', 'razonSocial', 'nombreComercial', 'nit', 'nrc', 'giro', 'direccion', 'telefono', 'correo', 'subdominio'] as const;
    return fields.map(field => ({ label: UI.FIELDS[field], value: company[field] || this.list.NONE }));
  });

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(!this.company());
    this.loadError.set('');
    this.service.file(this.companyId).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: company => {
        this.company.set(company);
        this.loading.set(false);
      },
      error: error => {
        this.loading.set(false);
        this.loadError.set(readApiError(error).estado === 404 ? UI.NOT_FOUND : adminErrorMessage(error, UI.LOAD_ERROR));
      },
    });
  }

  changeText(item: HistorialItem): string {
    return item.cambios
      .map(change => UI.CHANGE(change.etiqueta, change.anterior ?? this.list.NONE, change.nuevo ?? this.list.NONE))
      .join(' · ');
  }

  onDone(message: string): void {
    this.finish('success', message);
  }

  onStale(message: string): void {
    this.finish('warn', message);
  }

  private finish(severity: 'success' | 'warn', summary: string): void {
    this.action.set(null);
    this.messages.add({ severity, summary, life: 6000 });
    this.load();
    this.panel()?.load(true);
  }
}
