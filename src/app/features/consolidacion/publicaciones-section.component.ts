import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, OnInit, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TableModule } from 'primeng/table';
import { CONSOLIDACION_UI } from '@core/constants/consolidacion.constants';
import { GrupoConsolidacion, Publicacion } from '@core/models/consolidacion.model';
import { ConsolidacionService } from '@core/services/consolidacion.service';
import { gestionError } from '@core/utils/gestion-error';
import { periodoLabel } from '@core/utils/periodo';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { EstadosTablaComponent } from './estados-tabla.component';

@Component({
  selector: 'app-publicaciones-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, ButtonModule, DialogModule, MessageModule, ProgressSpinnerModule, TableModule, LoadErrorComponent,
    EstadosTablaComponent],
  template: `
    @if (loading()) {
      <div class="loading-center" role="status"><p-progressSpinner /></div>
    } @else if (error()) {
      <app-load-error [message]="error()!" (retry)="load()" />
    } @else {
      <div class="surface-panel">
      @if (viewError()) { <p-message severity="error" role="alert" [text]="viewError()!" /> }
      <p-table [value]="items()" styleClass="p-datatable-sm" [scrollable]="true">
        <ng-template #header><tr><th>{{ ui.NUMBER }}</th><th>{{ labels.PERIOD }}</th><th>{{ ui.PUBLISHED }}</th><th></th></tr></ng-template>
        <ng-template #body let-p>
          <tr><td>{{ p.numero }}</td><td>{{ label(p.periodo) }}</td><td>{{ p.publicadoEn | date: 'dd/MM/yyyy HH:mm' }}</td>
            <td><p-button [label]="ui.VIEW" [ariaLabel]="ui.VIEW_ARIA(p.numero)" [text]="true" (onClick)="open(p)" /></td></tr>
        </ng-template>
        <ng-template #emptymessage><tr><td colspan="4" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
      </p-table>
      </div>
    }
    <p-dialog [header]="selected() ? ui.TITLE(selected()!.numero, label(selected()!.periodo)) : ''" [visible]="selected() !== null"
      (visibleChange)="selected.set(null)" [modal]="true" styleClass="dialog-lg">
      @if (selected()?.estados; as estados) { <app-estados-tabla [data]="estados" /> }
    </p-dialog>
  `,
})
export class PublicacionesSectionComponent implements OnInit {
  private readonly api = inject(ConsolidacionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly group = input.required<GrupoConsolidacion>();

  readonly labels = CONSOLIDACION_UI;
  readonly ui = CONSOLIDACION_UI.PUBLICATIONS;
  readonly items = signal<Publicacion[]>([]);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly viewError = signal<string | null>(null);
  readonly selected = signal<Publicacion | null>(null);

  ngOnInit(): void {
    this.load();
  }

  label(period: string): string {
    return periodoLabel(period);
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.publicaciones(this.group().id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: items => { this.items.set(items); this.loading.set(false); },
      error: (e: unknown) => { this.error.set(gestionError(e, this.labels.LOAD_ERROR)); this.loading.set(false); },
    });
  }

  open(publication: Publicacion): void {
    this.viewError.set(null);
    this.api.publicacion(this.group().id, publication.id).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: detail => this.selected.set(detail),
      error: (e: unknown) => this.viewError.set(gestionError(e, this.labels.LOAD_ERROR)),
    });
  }
}
