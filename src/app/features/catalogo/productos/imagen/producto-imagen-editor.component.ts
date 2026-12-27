import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, linkedSignal, output, signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ConfirmationService, MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { MessageModule } from 'primeng/message';
import { ProgressBarModule } from 'primeng/progressbar';
import { Observable, catchError, filter, map, of, tap } from 'rxjs';
import { CATALOGO_UI } from '@core/constants';
import { ProductoImagen } from '@core/models';
import { ProductoImagenService, ProductoService } from '@core/services';
import { ProductoImagenComponent } from '@shared/components/producto-imagen/producto-imagen.component';
import { ImageProblem, PreparedImage, prepareImage } from './preparar-imagen';
import { forbiddenText, serverMessage } from '@core/utils/api-error';

type Pending = PreparedImage & { url: string };
type ApiError = HttpErrorResponse & { userMessage?: string };

@Component({
  selector: 'app-producto-imagen-editor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, MessageModule, ProgressBarModule, ProductoImagenComponent],
  template: `
    <div class="editor" role="group" [attr.aria-label]="ui.TITLE" [class.dragging]="dragging()"
      (dragover)="onDragOver($event)" (dragleave)="dragging.set(false)" (drop)="onDrop($event)">
      @if (pending(); as file) {
        <img class="preview" [src]="file.url" [alt]="ui.PREVIEW_ALT" width="160" height="160" />
      } @else {
        <app-producto-imagen [image]="current()" variant="mediana" [size]="160" [alt]="label()" />
      }
      <div class="info">
        <strong>{{ label() }}</strong>
        <small class="field-hint">{{ hint() }}</small>
        <div class="actions">
          <input #picker type="file" accept="image/*" hidden (change)="onPick($event)" />
          <p-button type="button" [label]="chooseLabel()" icon="pi pi-image" severity="secondary" [outlined]="true"
            size="small" [disabled]="busy()" (onClick)="picker.click()" />
          @if (pending()) {
            @if (productId(); as id) {
              <p-button type="button" [label]="ui.UPLOAD" icon="pi pi-upload" size="small" [disabled]="busy()"
                (onClick)="upload(id)" />
            }
            <p-button type="button" [label]="ui.DISCARD" [text]="true" severity="secondary" size="small"
              [disabled]="busy()" (onClick)="discard()" />
          } @else if (current()) {
            <p-button type="button" [label]="ui.REMOVE" icon="pi pi-trash" [text]="true" severity="danger" size="small"
              [loading]="removing()" [disabled]="busy()" (onClick)="confirmRemove()" />
          }
        </div>
        @if (preparing()) { <small class="field-hint" role="status">{{ ui.PREPARING }}</small> }
        @if (progress() !== null) {
          <p-progressBar [value]="progress()!" [showValue]="false" [attr.aria-label]="ui.PROGRESS_LABEL" />
          <small class="field-hint" role="status">{{ progressText() }}</small>
        }
        @if (error(); as message) { <p-message severity="error" [text]="message" /> }
      </div>
    </div>
  `,
  styles: `
    .editor { display: flex; flex-wrap: wrap; gap: 1rem; padding: 0.75rem; margin-bottom: 1rem; border-radius: 8px;
      border: 1px dashed var(--p-content-border-color); }
    .dragging { border-color: var(--p-primary-color); background: var(--p-content-hover-background); }
    .preview { object-fit: contain; border-radius: 6px; border: 1px solid var(--p-content-border-color); }
    .info { flex: 1; min-width: 12rem; display: flex; flex-direction: column; gap: 0.5rem; }
    .info strong { overflow-wrap: anywhere; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  `,
})
export class ProductoImagenEditorComponent {
  private readonly uploads = inject(ProductoImagenService);
  private readonly productos = inject(ProductoService);
  private readonly confirm = inject(ConfirmationService);
  private readonly toast = inject(MessageService);
  private readonly destroyRef = inject(DestroyRef);

  readonly productId = input<number | null>(null);
  readonly image = input<ProductoImagen | null>(null);
  readonly label = input.required<string>();
  readonly changed = output<void>();

  readonly ui = CATALOGO_UI.IMAGE;
  readonly current = linkedSignal<ProductoImagen | null>(() => this.image());
  readonly pending = signal<Pending | null>(null);
  readonly preparing = signal(false);
  readonly progress = signal<number | null>(null);
  readonly removing = signal(false);
  readonly dragging = signal(false);
  readonly error = signal<string | null>(null);
  readonly busy = computed(() => this.preparing() || this.removing() || this.progress() !== null);
  readonly hasPending = computed(() => this.pending() !== null);
  readonly chooseLabel = computed(() => this.current() || this.pending() ? this.ui.REPLACE : this.ui.CHOOSE);
  readonly hint = computed(() => {
    if (!this.pending()) return this.ui.OPTIONAL_HINT;
    return this.productId() === null ? this.ui.PENDING_NEW : this.ui.PENDING_EDIT;
  });
  readonly progressText = computed(() => {
    const value = this.progress() ?? 0;
    return value >= 100 ? this.ui.PROCESSING : this.ui.UPLOADING(value);
  });

  private selection = 0;

  constructor() {
    this.destroyRef.onDestroy(() => this.discard());
  }

  onPick(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) void this.choose(file);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(true);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragging.set(false);
    const file = event.dataTransfer?.files[0];
    if (file && !this.busy()) void this.choose(file);
  }

  async choose(file: File): Promise<void> {
    const selection = ++this.selection;
    this.discard();
    this.error.set(null);
    this.preparing.set(true);
    try {
      const prepared = await prepareImage(file);
      if (selection === this.selection) this.pending.set({ ...prepared, url: URL.createObjectURL(prepared.blob) });
    } catch (problem) {
      if (selection === this.selection) this.error.set(this.ui[problem instanceof ImageProblem ? problem.code : 'DAMAGED']);
    } finally {
      if (selection === this.selection) this.preparing.set(false);
    }
  }

  discard(): void {
    const file = this.pending();
    if (file) URL.revokeObjectURL(file.url);
    this.pending.set(null);
  }

  upload(id: number): void {
    this.send(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe(sent => { if (sent) this.changed.emit(); });
  }

  /** Emits once: true when there is nothing left to send. */
  send(id: number): Observable<boolean> {
    const file = this.pending();
    if (!file) return of(true);
    this.error.set(null);
    this.progress.set(0);
    return this.uploads.subir(id, file.blob, file.name).pipe(
      tap(event => this.progress.set(event.progreso)),
      filter(event => !!event.imagen),
      map(event => {
        this.current.set(event.imagen!);
        this.discard();
        this.progress.set(null);
        this.toast.add({ severity: 'success', summary: this.ui.UPLOADED });
        return true;
      }),
      catchError((err: ApiError) => {
        this.progress.set(null);
        this.error.set(this.describe(err, this.ui.UPLOAD_ERROR));
        return of(false);
      }),
    );
  }

  confirmRemove(): void {
    this.confirm.confirm({
      header: this.ui.REMOVE,
      message: this.ui.CONFIRM_REMOVE,
      icon: 'pi pi-exclamation-triangle',
      acceptLabel: this.ui.REMOVE,
      rejectLabel: CATALOGO_UI.COMMON.CANCEL,
      accept: () => this.remove(),
    });
  }

  private remove(): void {
    const id = this.productId();
    if (id === null) return;
    this.removing.set(true);
    this.error.set(null);
    this.productos.quitarImagen(id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: () => {
        this.removing.set(false);
        this.current.set(null);
        this.toast.add({ severity: 'success', summary: this.ui.REMOVED });
        this.changed.emit();
      },
      error: (err: ApiError) => {
        this.removing.set(false);
        this.error.set(this.describe(err, this.ui.REMOVE_ERROR));
      },
    });
  }

  private describe(err: ApiError, fallback: string): string {
    switch (err.status) {
      case 400: return this.ui.MISSING;
      case 403: return forbiddenText(err, CATALOGO_UI.COMMON.FORBIDDEN_HINT);
      case 404: return this.ui.NOT_FOUND;
      case 413: return this.ui.SERVER_TOO_BIG;
      case 415: return this.ui.BAD_TYPE;
      case 422: return serverMessage(err) ?? this.ui.REJECTED;
      default: return fallback;
    }
  }
}
