import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { VENTAS_VENDEDOR_UI } from '@core/constants';
import { Venta } from '@core/models';
import { UsuarioService, VentaGestionService } from '@core/services';
import { RequiereDirective } from '@shared/directives/requiere.directive';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { command } from '@shared/utils/resource';
import { UiError, errorText } from './venta-utils';

@Component({
  selector: 'app-venta-vendedor',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, ButtonModule, DialogModule, MessageModule, SelectModule, RequiereDirective, UsuarioNombreComponent, FormFieldComponent],
  template: `
    <app-usuario-nombre [id]="sale().vendedorId ?? null" />
    @if (sale().estado !== 'ANULADA') {
      <p-button *appRequiere="'ventas.vendedor.asignar'" [label]="ui.CHANGE" size="small" [text]="true" (onClick)="open()" />
    }
    @if (editing()) {
      <p-dialog [header]="ui.TITLE(sale().numero)" [visible]="true" (visibleChange)="editing.set(false)" [modal]="true" styleClass="dialog-sm">
        <div class="stack">
          @if (error()) { <p-message severity="warn" [text]="error()!" role="alert" /> }
          @if (saving.error()) { <p-message severity="error" [text]="saving.error()!" role="alert" /> }
          <app-form-field [label]="ui.LABEL" for="ve-vendedor" [error]="saving.of('vendedorId')">
            <p-select inputId="ve-vendedor" [options]="users()" optionLabel="label" optionValue="id" [filter]="true" filterBy="label"
              appendTo="body" [loading]="loading()" [ngModel]="seller()" (ngModelChange)="seller.set($event); saving.reset()" />
          </app-form-field>
        </div>
        <ng-template #footer>
          <p-button type="button" [label]="ui.CANCEL" severity="secondary" [text]="true" (onClick)="editing.set(false)" />
          <p-button type="button" [label]="ui.SAVE" [loading]="saving.busy()" [disabled]="!ready()" (onClick)="save()" />
        </ng-template>
      </p-dialog>
    }
  `,
  styles: `
    :host { display: inline-flex; flex-wrap: wrap; align-items: center; gap: 0.5rem; }
    .stack { display: flex; flex-direction: column; gap: 0.75rem; }
  `,
})
export class VentaVendedorComponent {
  private readonly destroyRef = inject(DestroyRef);
  private readonly ventas = inject(VentaGestionService);
  private readonly usuarios = inject(UsuarioService);

  readonly sale = input.required<Venta>();
  readonly changed = output<Venta>();
  readonly ui = VENTAS_VENDEDOR_UI;
  readonly editing = signal(false);
  readonly loading = signal(false);
  readonly saving = command(['vendedorId']);
  readonly error = signal<string | null>(null);
  readonly users = signal<{ id: number; label: string }[]>([]);
  readonly seller = signal<number | null>(null);
  readonly ready = computed(() => !this.saving.busy() && this.seller() !== null && this.seller() !== this.sale().vendedorId);

  open(): void {
    this.seller.set(this.sale().vendedorId ?? null);
    this.error.set(null);
    this.saving.reset();
    this.editing.set(true);
    this.loading.set(true);
    this.usuarios.list(0, 200).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: users => {
        this.users.set(users.filter(u => u.activo).map(u => ({ id: u.usuarioId, label: u.nombre ? `${u.nombre} · ${u.usuario}` : u.usuario })));
        this.loading.set(false);
      },
      error: (err: UiError) => {
        this.loading.set(false);
        this.error.set(errorText(err, this.ui.LOAD_ERROR));
      },
    });
  }

  save(): void {
    if (!this.ready()) return;
    this.saving.run(this.ventas.asignarVendedor(this.sale().id, this.seller()!), sale => {
      this.editing.set(false);
      this.changed.emit(sale);
    });
  }
}
