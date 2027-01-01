import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { EMPTY, Subject, catchError, debounceTime, distinctUntilChanged, switchMap, tap } from 'rxjs';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { PaginatorModule, PaginatorState } from 'primeng/paginator';
import { SelectModule } from 'primeng/select';
import { SkeletonModule } from 'primeng/skeleton';
import { TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { PLATFORM_UI } from '@core/constants/plataforma.constants';
import { COMPANY_STATE } from '@core/constants/tenant.constants';
import type { EmpresaPlataforma, EstadoEmpresa } from '@core/models';
import { PlataformaService } from '@core/services/plataforma.service';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { adminErrorMessage } from '../admin-errors';

const PAGE_SIZE = 20;
const UI = PLATFORM_UI;

interface CompanyRow extends EmpresaPlataforma {
  stateName: string;
  stateSeverity: 'success' | 'warn' | 'danger';
  setupName: string;
  setupSeverity: 'success' | 'info' | 'danger';
}

@Component({
  selector: 'app-plataforma-empresas-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    DatePipe, ReactiveFormsModule, RouterLink, ButtonModule, InputTextModule, MessageModule, PaginatorModule,
    SelectModule, SkeletonModule, TableModule, TagModule, RequiereDeshabilitarDirective,
  ],
  templateUrl: './plataforma-empresas-page.component.html',
  styleUrl: './plataforma-empresas-page.component.scss',
})
export class PlataformaEmpresasPageComponent implements OnInit {
  private readonly service = inject(PlataformaService);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  readonly ui = UI;
  readonly pageSize = PAGE_SIZE;
  readonly states = Object.entries(COMPANY_STATE).map(([value, state]) => ({ value: value as EstadoEmpresa, label: state.label }));
  readonly search = new FormControl('', { nonNullable: true });
  readonly state = new FormControl<EstadoEmpresa | null>(null);
  readonly companies = signal<CompanyRow[]>([]);
  readonly total = signal(0);
  readonly first = signal(0);
  readonly loading = signal(true);
  readonly loadError = signal('');

  private readonly requests = new Subject<void>();

  constructor() {
    this.requests.pipe(
      switchMap(() => this.service.companies(
        this.search.value.trim(), this.first() / PAGE_SIZE, PAGE_SIZE, this.state.value ?? undefined,
      ).pipe(
        tap(page => {
          this.companies.set(page.contenido.map(company => this.row(company)));
          this.total.set(page.totalElementos);
          this.loading.set(false);
        }),
        catchError(error => {
          this.loadError.set(adminErrorMessage(error, UI.LOAD_ERROR));
          this.loading.set(false);
          return EMPTY;
        }),
      )),
      takeUntilDestroyed(),
    ).subscribe();
    this.search.valueChanges.pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe(() => this.restart());
    this.state.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => this.restart());
  }

  ngOnInit(): void {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.loadError.set('');
    this.requests.next();
  }

  create(): void {
    void this.router.navigate(['nueva'], { relativeTo: this.route });
  }

  onPage(event: PaginatorState): void {
    this.first.set(event.first ?? 0);
    this.load();
  }

  private restart(): void {
    this.first.set(0);
    this.load();
  }

  private row(company: EmpresaPlataforma): CompanyRow {
    const state = COMPANY_STATE[company.estado ?? (company.activa ? 'ACTIVA' : 'SUSPENDIDA')];
    const setup = company.aprovisionamiento;
    return {
      ...company,
      stateName: state.label,
      stateSeverity: state.severity,
      setupName: setup ? UI.SETUP_STATES[setup] : '',
      setupSeverity: setup === 'COMPLETO' ? 'success' : setup === 'CON_ERRORES' ? 'danger' : 'info',
    };
  }
}
