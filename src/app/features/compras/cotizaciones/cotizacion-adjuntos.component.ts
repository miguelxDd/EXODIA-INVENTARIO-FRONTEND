import { DatePipe, DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { switchMap } from 'rxjs';
import { COTIZACION_UI } from '@core/constants';
import { AdjuntoCotizacion, Cotizacion } from '@core/models';
import { CotizacionService } from '@core/services';
import { TerceroLabelComponent } from '@shared/components/tercero-label/tercero-label.component';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { downloadBlob } from '@shared/utils/download-blob';
import { readBase64 } from '../archivo-utils';
import { UiError, serverDetail } from '../ordenes/orden-utils';

const TYPES = ['application/pdf', 'image/png', 'image/jpeg'];
const MAX_SIZE = 5 * 1024 * 1024;

@Component({
  selector: 'app-cotizacion-adjuntos',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, DecimalPipe, FormsModule, ButtonModule, MessageModule, SelectModule, TerceroLabelComponent, RequiereDirective],
  template: `
    <section aria-labelledby="co-adjuntos">
      <h2 id="co-adjuntos">{{ ui.ATTACHMENTS }}</h2>
      @if (error()) { <p-message severity="error" [text]="error()!" role="alert" /> }
      @if (notice()) { <p-message severity="success" [text]="notice()!" role="status" /> }
      <ul>
        @for (a of files(); track a.id) {
          <li>
            <span class="name">{{ a.nombre }}</span>
            @if (a.proveedorId) { <app-tercero-label [id]="a.proveedorId" /> }
            <small class="muted">{{ a.tamano / 1024 | number: '1.0-0' }} KB · {{ a.subidoEn | date: 'dd/MM/yyyy HH:mm' }}</small>
            <p-button icon="pi pi-download" [text]="true" [rounded]="true" [ariaLabel]="ui.DOWNLOAD(a.nombre)" (onClick)="download(a)" />
          </li>
        } @empty {
          @if (!error()) { <li class="muted">{{ ui.ATTACHMENTS_EMPTY }}</li> }
        }
      </ul>
      <div class="upload" *appRequiere="'compras.cotizacion.gestionar'">
        <label>{{ ui.ATTACH_SUPPLIER }}
          <p-select [options]="suppliers()" [(ngModel)]="supplier" [showClear]="true" appendTo="body" [ariaLabel]="ui.ATTACH_SUPPLIER">
            <ng-template #selectedItem let-id><app-tercero-label [id]="id" /></ng-template>
            <ng-template #item let-id><app-tercero-label [id]="id" /></ng-template>
          </p-select>
        </label>
        <label>{{ ui.ATTACH_FILE }}
          <input #picker type="file" accept="application/pdf,image/png,image/jpeg" (change)="choose($event)" />
        </label>
        <p-button [label]="ui.ATTACH" icon="pi pi-upload" severity="secondary" [outlined]="true" [loading]="saving()"
          [disabled]="!file()" (onClick)="upload()" />
      </div>
    </section>
  `,
  styles: `
    h2 { font-size: 1.1rem; margin: 0 0 0.35rem; }
    ul { list-style: none; margin: 0 0 0.75rem; padding: 0; }
    li { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem; }
    .name { overflow-wrap: anywhere; }
    .muted { color: var(--p-text-muted-color); }
    .upload { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.75rem; }
    label { display: flex; flex-direction: column; gap: 0.35rem; min-width: 0; flex: 1 1 14rem; }
  `,
})
export class CotizacionAdjuntosComponent {
  private readonly api = inject(CotizacionService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly picker = viewChild<ElementRef<HTMLInputElement>>('picker');

  readonly ui = COTIZACION_UI;
  readonly quote = input.required<Cotizacion>();
  readonly suppliers = computed(() => this.quote().ofertas.map(o => o.proveedorId));
  readonly files = signal<AdjuntoCotizacion[]>([]);
  readonly file = signal<File | null>(null);
  readonly saving = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  supplier: number | null = null;

  ngOnInit(): void {
    this.api.adjuntos(this.quote().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: files => this.files.set(files),
      error: (err: UiError) => this.error.set(serverDetail(err) || this.ui.LOAD_ERROR),
    });
  }

  choose(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    const valid = !!file && TYPES.includes(file.type) && file.size > 0 && file.size <= MAX_SIZE;
    this.error.set(file && !valid ? this.ui.ATTACH_INVALID : null);
    this.notice.set(null);
    this.file.set(valid ? file : null);
  }

  upload(): void {
    const file = this.file();
    if (!file || this.saving()) return;
    this.saving.set(true);
    this.error.set(null);
    readBase64(file, this.ui.ATTACH_READ).pipe(
      switchMap(contenido => this.api.adjuntar(this.quote().id, {
        ...(this.supplier === null ? {} : { proveedorId: this.supplier }),
        nombre: file.name.replace(/[\\/\r\n"]/g, '_').slice(-150), tipoContenido: file.type, contenido,
      })),
      takeUntilDestroyed(this.destroyRef),
    ).subscribe({
      next: files => {
        this.files.set(files);
        this.saving.set(false);
        this.file.set(null);
        const picker = this.picker()?.nativeElement;
        if (picker) picker.value = '';
        this.notice.set(this.ui.ATTACHED);
      },
      error: (err: UiError) => {
        this.saving.set(false);
        this.error.set(serverDetail(err) || (err as { message?: string }).message || this.ui.ACTION_ERROR);
      },
    });
  }

  download(attachment: AdjuntoCotizacion): void {
    this.api.descargarAdjunto(this.quote().id, attachment.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: blob => downloadBlob(blob, attachment.nombre),
      error: () => this.error.set(this.ui.ACTION_ERROR),
    });
  }
}
