import { ChangeDetectionStrategy, Component, DestroyRef, Injector, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormsModule, ReactiveFormsModule } from '@angular/forms';
import { debounceTime, forkJoin } from 'rxjs';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { SelectButtonModule } from 'primeng/selectbutton';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import {
  DOCUMENTS_UI, DTE_TYPE_LABELS, FONT_OPTIONS, PRINT_FORMAT_OPTIONS,
} from '@core/constants';
import type { AjustesImpresion, PlantillaDocumento, PlantillasDocumento, PrintFormat } from '@core/models';
import { ImpresionService, SessionService } from '@core/services';
import { RequiereDeshabilitarDirective } from '@shared/directives/requiere.directive';
import { DocumentPreviewComponent, PreviewSource } from '@shared/components/document-preview/document-preview.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { FormSectionComponent } from '@shared/components/form-section/form-section.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { PRINTABLE_TYPES, Scope, designForm, printForm, scopeKey, toSettings, toTemplate } from './documentos-forms';
import { serverFieldErrors } from '@core/utils/server-field-errors';

type Tab = 'design' | 'print';

const PREVIEW_DELAY_MS = 700;

@Component({
  selector: 'app-documentos-impresion-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [
    FormsModule, ReactiveFormsModule, ButtonModule, CheckboxModule, InputTextModule, MessageModule,
    ProgressSpinnerModule, SelectModule, SelectButtonModule, TextareaModule, ToastModule, DocumentPreviewComponent,
    FormFieldComponent, FormSectionComponent, RequiereDeshabilitarDirective,
  ],
  templateUrl: './documentos-impresion-page.component.html',
  styleUrl: './documentos-impresion-page.component.scss',
})
export class DocumentosImpresionPageComponent {
  private readonly service = inject(ImpresionService);
  private readonly messages = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly injector = inject(Injector);
  private readonly session = inject(SessionService);

  protected readonly ui = DOCUMENTS_UI;
  protected readonly canManage = computed(() => this.session.can('facturacion.plantilla.gestionar'));
  protected readonly formatOptions = PRINT_FORMAT_OPTIONS;
  protected readonly fontOptions = [...FONT_OPTIONS];
  protected readonly types = PRINTABLE_TYPES.map(code => ({ code, label: DTE_TYPE_LABELS[code] }));
  protected readonly templateTypes = [
    { value: '', label: DOCUMENTS_UI.GENERAL },
    ...this.types.map(t => ({ value: t.code as string, label: t.label })),
  ];
  protected readonly sampleTypes = this.types.map(t => ({ value: t.code as string, label: t.label }));
  protected readonly tabs = [
    { value: 'design' as Tab, label: DOCUMENTS_UI.TAB_DESIGN },
    { value: 'print' as Tab, label: DOCUMENTS_UI.TAB_PRINT },
  ];
  protected readonly yesNo = [
    { value: null, label: DOCUMENTS_UI.INHERIT },
    { value: true, label: DOCUMENTS_UI.YES },
    { value: false, label: DOCUMENTS_UI.NO },
  ];
  protected readonly copyOptions = [
    { value: null, label: DOCUMENTS_UI.INHERIT },
    ...[1, 2, 3, 4, 5].map(n => ({ value: n, label: String(n) })),
  ];
  protected readonly inheritedFormats = [{ value: null, label: DOCUMENTS_UI.INHERIT }, ...PRINT_FORMAT_OPTIONS];
  protected readonly designFlags = [
    ['mostrarCodigo', DOCUMENTS_UI.FIELDS.CODE],
    ['mostrarLoteVencimiento', DOCUMENTS_UI.FIELDS.LOT],
    ['mostrarObservaciones', DOCUMENTS_UI.FIELDS.NOTES],
    ['mostrarCondicionesPago', DOCUMENTS_UI.FIELDS.PAYMENT],
    ['mostrarDatosBancarios', DOCUMENTS_UI.FIELDS.BANK],
    ['mostrarEntregadoRecibido', DOCUMENTS_UI.FIELDS.SIGNATURES],
  ] as const;
  protected readonly printFlags = [
    ['mostrarLogo', DOCUMENTS_UI.FIELDS.LOGO],
    ['mostrarNombreComercial', DOCUMENTS_UI.FIELDS.TRADE_NAME],
    ['mostrarDesglose', DOCUMENTS_UI.FIELDS.BREAKDOWN],
  ] as const;

  protected readonly design = designForm();
  protected readonly print = printForm();

  protected readonly loading = signal(true);
  protected readonly loadError = signal('');
  protected readonly saving = signal(false);
  protected readonly saveError = signal('');
  protected readonly tab = signal<Tab>('design');
  protected readonly templateType = signal('');
  protected readonly scopeId = signal(scopeKey(null, null));
  protected readonly sampleType = signal('01');
  protected readonly previewFormat = signal<PrintFormat>('CARTA');

  private readonly templates = signal<PlantillasDocumento | null>(null);
  private readonly settings = signal<AjustesImpresion | null>(null);
  private readonly designValue = toSignal(this.design.valueChanges.pipe(debounceTime(PREVIEW_DELAY_MS)));
  private readonly printValue = toSignal(this.print.valueChanges.pipe(debounceTime(PREVIEW_DELAY_MS)));
  private readonly revision = signal(0);

  protected readonly scopes = computed<Scope[]>(() => {
    const scopes: Scope[] = [{ key: scopeKey(null, null), label: DOCUMENTS_UI.SCOPE_COMPANY, codEstablecimiento: null, codPuntoVenta: null }];
    for (const point of this.settings()?.puntosEmision ?? []) {
      const branch = scopeKey(point.codEstablecimiento, null);
      if (!scopes.some(s => s.key === branch)) {
        scopes.push({
          key: branch, codEstablecimiento: point.codEstablecimiento, codPuntoVenta: null,
          label: `${DOCUMENTS_UI.SCOPE_BRANCH} ${point.codEstablecimiento}`,
        });
      }
      if (point.codPuntoVenta) {
        scopes.push({
          key: scopeKey(point.codEstablecimiento, point.codPuntoVenta),
          codEstablecimiento: point.codEstablecimiento, codPuntoVenta: point.codPuntoVenta,
          label: `${DOCUMENTS_UI.SCOPE_POINT} ${point.codEstablecimiento}-${point.codPuntoVenta} · ${point.nombre}`,
        });
      }
    }
    return scopes;
  });
  protected readonly scope = computed(() => this.scopes().find(s => s.key === this.scopeId()) ?? this.scopes()[0]);
  protected readonly savedTemplate = computed(() => {
    const data = this.templates();
    if (!data) return null;
    const type = this.templateType();
    return type ? data.porTipo.find(t => t.tipoDte === type) ?? null : data.general;
  });
  protected readonly savedSettings = computed(() => this.settings()?.ajustes.find(
    a => scopeKey(a.codEstablecimiento, a.codPuntoVenta) === this.scope().key) ?? null);
  protected readonly canRemove = computed(() => this.tab() === 'design'
    ? this.savedTemplate()?.version != null
    : this.savedSettings() != null);

  protected readonly previewSource = computed<PreviewSource>(() => {
    this.revision();
    if (this.tab() === 'design') {
      this.designValue();
      const type = this.templateType();
      const body = toTemplate(this.design, type || this.sampleType(), null);
      return format => this.service.previewTemplate(body, format);
    }
    this.printValue();
    const body = toSettings(this.print, this.scope(), null);
    const sample = this.sampleType();
    return format => this.service.previewSettings(body, sample, format);
  });

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.design, this.print]);

  constructor() {
    this.design.controls.formato.valueChanges.pipe(takeUntilDestroyed()).subscribe(f => this.previewFormat.set(f));
    this.print.controls.formato.valueChanges.pipe(takeUntilDestroyed()).subscribe(f => {
      if (f) this.previewFormat.set(f);
    });
    this.load();
  }

  protected load(): void {
    this.loading.set(true);
    this.loadError.set('');
    forkJoin({ templates: this.service.plantillas(), settings: this.service.ajustes() })
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: ({ templates, settings }) => {
          this.templates.set(templates);
          this.settings.set(settings);
          this.fillDesign();
          this.fillPrint();
          this.loading.set(false);
        },
        error: (err: { userMessage?: string }) => {
          this.loading.set(false);
          this.loadError.set(err.userMessage ?? DOCUMENTS_UI.LOAD_ERROR);
        },
      });
  }

  protected selectType(type: string): void {
    this.templateType.set(type);
    if (type) this.sampleType.set(type);
    this.fillDesign();
  }

  protected selectScope(key: string): void {
    this.scopeId.set(key);
    this.fillPrint();
  }

  protected selectTab(tab: Tab): void {
    this.saveError.set('');
    this.tab.set(tab);
  }

  protected save(): void {
    if (!this.canManage()) return;
    const design = this.tab() === 'design';
    const form = design ? this.design : this.print;
    if (form.invalid) {
      form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    const request = design
      ? this.service.guardarPlantilla(toTemplate(this.design, this.templateType() || null, this.savedTemplate()?.version ?? null))
      : this.service.guardarAjuste(toSettings(this.print, this.scope(), this.savedSettings()?.version ?? null));
    this.submit(request, DOCUMENTS_UI.SAVED);
  }

  protected remove(): void {
    if (!this.canManage()) return;
    const request = this.tab() === 'design'
      ? this.service.eliminarPlantilla(this.templateType() || null, this.savedTemplate()!.version!)
      : this.service.eliminarAjuste(this.savedSettings()!);
    this.submit(request, DOCUMENTS_UI.REMOVED);
  }

  private submit(request: import('rxjs').Observable<unknown>, done: string): void {
    this.saving.set(true);
    this.saveError.set('');
    request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.saving.set(false);
        this.messages.add({ severity: 'success', summary: done });
        this.load();
      },
      error: (err: { status?: number; userMessage?: string }) => {
        if (this.fieldErrors.show(err)) focusFirstError(this.fieldInjector);
        this.saving.set(false);
        this.saveError.set(err.status === 409 ? DOCUMENTS_UI.CONFLICT : err.userMessage ?? DOCUMENTS_UI.SAVE_ERROR);
      },
    });
  }

  private fillDesign(): void {
    const data = this.templates();
    if (!data) return;
    const saved: PlantillaDocumento = this.savedTemplate() ?? data.general;
    this.design.reset({
      ...saved,
      colorAcento: saved.colorAcento ?? '',
      datosBancarios: saved.datosBancarios ?? '',
      leyendaEncabezado: saved.leyendaEncabezado ?? '',
      pie: saved.pie ?? '',
      agradecimiento: saved.agradecimiento ?? '',
      politicaDevoluciones: saved.politicaDevoluciones ?? '',
    });
    this.previewFormat.set(saved.formato);
    this.revision.update(n => n + 1);
  }

  private fillPrint(): void {
    const saved = this.savedSettings();
    this.print.reset();
    if (saved) {
      this.print.patchValue({
        ...saved,
        mensajeEncabezado: saved.mensajeEncabezado ?? '',
        mensajePie: saved.mensajePie ?? '',
      });
    }
    this.revision.update(n => n + 1);
  }
}
