import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, OnInit, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DatePickerModule } from 'primeng/datepicker';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { switchMap } from 'rxjs';
import { PROVEEDOR_UI } from '@core/constants';
import { DocumentoProveedor } from '@core/models';
import { ProveedorComercialService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { downloadBlob } from '@shared/utils/download-blob';
import { readBase64 } from '../archivo-utils';
import { IsoDatePipe } from '../ordenes/iso-date.pipe';
import { UiError, serverDetail, toIsoDate } from '../ordenes/orden-utils';

const MAX_SIZE = 5 * 1024 * 1024;
const TYPES: Record<string, string> = { pdf: 'application/pdf', png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg' };
const typeOf = (file: File): string | undefined => TYPES[file.name.split('.').pop()!.toLowerCase()];

@Component({
  selector: 'app-proveedor-documentos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, IsoDatePipe, ReactiveFormsModule, ButtonModule, DatePickerModule, InputTextModule,
    MessageModule, FormFieldComponent],
  template: `
    @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
    @if (notice()) { <p-message severity="success" [text]="notice()!" role="status" /> }
    <ul>
      @for (d of documents(); track d.id) {
        <li>
          <strong>{{ d.tipo }}</strong>
          <span class="name">{{ d.nombre }}</span>
          <small class="muted">{{ d.tamano / 1024 | number: '1.0-0' }} KB · {{ ui.DOCS.UPLOADED }} {{ d.subidoEn | date: 'dd/MM/yyyy' }}
            @if (d.vence) { · {{ ui.EXPIRES }} {{ d.vence | isoDate }} }</small>
          <p-button icon="pi pi-download" [text]="true" [rounded]="true" [ariaLabel]="ui.DOCS.DOWNLOAD(d.nombre)" (onClick)="download(d)" />
        </li>
      } @empty {
        <li class="muted">{{ ui.DOCS.EMPTY }}</li>
      }
    </ul>
    @if (canManage()) {
      <form [formGroup]="form" (ngSubmit)="upload()" class="upload" novalidate>
        <app-form-field [label]="ui.DOCS.KIND" for="pd-tipo">
          <input pInputText id="pd-tipo" formControlName="tipo" maxlength="60" />
        </app-form-field>
        <label class="file">{{ ui.DOCS.FILE }}
          <input #picker type="file" accept=".pdf,.png,.jpg,.jpeg" (change)="choose($event)" />
        </label>
        <app-form-field [label]="ui.DOCS.EXPIRES" for="pd-vence">
          <p-datepicker inputId="pd-vence" formControlName="vence" dateFormat="dd/mm/yy" [showClear]="true" />
        </app-form-field>
        <p-button type="submit" [label]="ui.DOCS.ADD" icon="pi pi-upload" severity="secondary" [loading]="saving()" />
      </form>
    }
  `,
  styles: `
    ul { list-style: none; margin: 0 0 1rem; padding: 0; }
    li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
    .name { overflow-wrap: anywhere; }
    .muted { color: var(--p-text-muted-color); }
    .upload { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.75rem; }
    .file { display: flex; flex-direction: column; gap: 0.35rem; min-width: 0; }
  `,
})
export class ProveedorDocumentosComponent implements OnInit {
  private readonly api = inject(ProveedorComercialService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly picker = viewChild<ElementRef<HTMLInputElement>>('picker');

  readonly ui = PROVEEDOR_UI;
  readonly supplierId = input.required<number>();
  readonly canManage = input(false);
  readonly documents = signal<DocumentoProveedor[]>([]);
  readonly file = signal<File | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly form = new FormGroup({
    tipo: new FormControl('', { nonNullable: true }),
    vence: new FormControl<Date | null>(null),
  });

  ngOnInit(): void {
    this.api.documentos(this.supplierId()).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: documents => this.documents.set(documents),
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
    });
  }

  choose(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    const valid = !!file && !!typeOf(file) && file.size > 0 && file.size <= MAX_SIZE;
    this.error.set(file && !valid ? this.ui.DOCS.INVALID : null);
    this.file.set(valid ? file : null);
  }

  upload(): void {
    const file = this.file();
    const { tipo, vence } = this.form.getRawValue();
    if (this.saving()) return;
    if (!file || !tipo.trim()) {
      this.error.set(this.ui.DOCS.KIND_REQUIRED);
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    this.notice.set(null);
    readBase64(file, this.ui.DOCS.READ_ERROR).pipe(
      switchMap(contenido => this.api.adjuntar(this.supplierId(), {
        tipo: tipo.trim(), nombre: file.name.slice(-150), tipoContenido: typeOf(file)!, contenido,
        ...(vence ? { vence: toIsoDate(vence) } : {}),
      })),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: documents => {
        this.documents.set(documents);
        this.saving.set(false);
        this.file.set(null);
        this.form.reset();
        const picker = this.picker()?.nativeElement;
        if (picker) picker.value = '';
        this.notice.set(this.ui.DOCS.ADDED);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        this.error.set(serverDetail(err) || (err as { message?: string }).message || this.ui.SAVE_ERROR);
      },
    });
  }

  download(document: DocumentoProveedor): void {
    this.api.descargar(this.supplierId(), document.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => downloadBlob(blob, document.nombre),
      error: () => this.error.set(this.ui.LOAD_ERROR),
    });
  }
}
