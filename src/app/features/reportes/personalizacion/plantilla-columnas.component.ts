import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDragPlaceholder, CdkDropList } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { REPORTES_UI } from '@core/constants';
import type { ColumnRow } from './plantilla-reporte.form';

export interface ColumnMove {
  from: number;
  to: number;
}

export interface ColumnVisibility {
  codigo: string;
  visible: boolean;
}

@Component({
  selector: 'app-plantilla-columnas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDropList, CdkDrag, CdkDragHandle, CdkDragPlaceholder, FormsModule, ButtonModule, CheckboxModule],
  template: `
    <ol class="columns" cdkDropList cdkDropListLockAxis="y" (cdkDropListDropped)="drop($event)">
      @for (row of items(); track row.codigo; let i = $index) {
        <li class="column" cdkDrag [class.column--hidden]="!row.visible">
          <div class="placeholder" *cdkDragPlaceholder></div>
          <span class="handle" cdkDragHandle [title]="row.dragLabel" aria-hidden="true">
            <i class="pi pi-bars"></i>
          </span>
          <p-checkbox [binary]="true" [inputId]="row.inputId" [ngModel]="row.visible" [disabled]="row.obligatoria"
            (ngModelChange)="visibility.emit({ codigo: row.codigo, visible: $event })" />
          <label class="title" [for]="row.inputId">
            <span>{{ row.titulo }}</span>
            @if (row.obligatoria) {
              <small class="required">
                <i class="pi pi-lock" aria-hidden="true"></i>{{ ui.COLUMN_REQUIRED }} · {{ reason() }}
              </small>
            }
          </label>
          <span class="moves">
            <p-button icon="pi pi-arrow-up" [text]="true" [rounded]="true" severity="secondary" [disabled]="row.first"
              [ariaLabel]="row.upLabel" [attr.data-move]="row.upKey" (onClick)="moveBy(i, -1)" />
            <p-button icon="pi pi-arrow-down" [text]="true" [rounded]="true" severity="secondary" [disabled]="row.last"
              [ariaLabel]="row.downLabel" [attr.data-move]="row.downKey" (onClick)="moveBy(i, 1)" />
          </span>
        </li>
      }
    </ol>
    <p class="sr-only" aria-live="polite">{{ announcement() }}</p>
  `,
  styles: `
    :host { display: block; }
    .columns { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: .375rem; }
    .column { display: grid; grid-template-columns: auto auto minmax(0, 1fr) auto; align-items: center; gap: .625rem;
      padding: .375rem .5rem; border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius);
      background: var(--p-content-background); }
    .column--hidden .title > span { color: var(--p-text-muted-color); text-decoration: line-through; }
    .handle { display: inline-grid; place-items: center; width: 1.75rem; height: 1.75rem; cursor: grab; color: var(--p-text-muted-color); touch-action: none; }
    .title { display: flex; flex-direction: column; gap: .125rem; min-width: 0; font-size: .9rem; cursor: pointer; }
    .title > span { overflow-wrap: anywhere; }
    .required { display: inline-flex; align-items: center; gap: .3rem; color: var(--p-text-muted-color); font-size: .75rem; }
    .moves { display: inline-flex; }
    .placeholder { min-height: 2.75rem; border: 1px dashed var(--p-primary-color); border-radius: var(--p-content-border-radius); }
    .cdk-drag-preview { box-shadow: 0 6px 16px rgb(0 0 0 / .18); }
    .cdk-drag-animating, .columns.cdk-drop-list-dragging .column:not(.cdk-drag-placeholder) { transition: transform 200ms ease; }
  `,
})
export class PlantillaColumnasComponent {
  readonly rows = input.required<ColumnRow[]>();
  readonly reason = input.required<string>();
  readonly moved = output<ColumnMove>();
  readonly visibility = output<ColumnVisibility>();

  private readonly host: ElementRef<HTMLElement> = inject(ElementRef);
  private readonly injector = inject(Injector);

  protected readonly ui = REPORTES_UI.TEMPLATES;
  protected readonly announcement = signal('');
  protected readonly items = computed(() => {
    const rows = this.rows();
    return rows.map((row, i) => ({
      ...row,
      first: i === 0,
      last: i === rows.length - 1,
      inputId: `tpl-column-${row.codigo}`,
      dragLabel: this.ui.COLUMN_DRAG(row.titulo),
      upKey: `${row.codigo}:up`,
      downKey: `${row.codigo}:down`,
      upLabel: this.ui.COLUMN_UP(row.titulo),
      downLabel: this.ui.COLUMN_DOWN(row.titulo),
    }));
  });

  protected drop(event: CdkDragDrop<unknown>): void {
    this.move(event.previousIndex, event.currentIndex);
  }

  protected moveBy(index: number, step: -1 | 1): void {
    const target = index + step;
    const row = this.rows()[index];
    if (!row || target < 0 || target >= this.rows().length) return;
    this.move(index, target);
    // Moving the row re-inserts its node and the browser drops the focus.
    afterNextRender(() => this.focusMove(row.codigo, step), { injector: this.injector });
  }

  private move(from: number, to: number): void {
    if (from === to) return;
    const row = this.rows()[from];
    this.moved.emit({ from, to });
    this.announcement.set(this.ui.COLUMN_MOVED(row.titulo, to + 1, this.rows().length));
  }

  private focusMove(codigo: string, step: -1 | 1): void {
    const button = (direction: string) =>
      this.host.nativeElement.querySelector<HTMLButtonElement>(`[data-move="${codigo}:${direction}"] button:not(:disabled)`);
    (button(step < 0 ? 'up' : 'down') ?? button(step < 0 ? 'down' : 'up'))?.focus();
  }
}
