import { CurrencyPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { map } from 'rxjs';
import { LIQUIDACIONES_UI, TRIBUTACION_UI } from '@core/constants';
import { Liquidacion } from '@core/models';
import { SessionService, TributacionService } from '@core/services';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { command, resource } from '@shared/utils/resource';
import { IsoDatePipe } from '../compras/ordenes/iso-date.pipe';
import { toIsoDate } from '../compras/ordenes/orden-utils';
import { businessNow } from '@core/utils/business-date';
import { ApprovalNoteComponent } from '@shared/components/approval-note/approval-note.component';

@Component({
  selector: 'app-liquidacion-detail-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [ApprovalNoteComponent, CurrencyPipe, IsoDatePipe, ReactiveFormsModule, RouterLink, ButtonModule, DialogModule, InputTextModule, MessageModule,
    ProgressSpinnerModule, TagModule, ToastModule, FormFieldComponent, LoadErrorComponent, MotivoDialogComponent,
    UsuarioNombreComponent, RequiereDirective, RequiereDeshabilitarDirective],
  template: `
    <p-toast />
    <div class="page-header">
      <div>
        @if (item.data(); as l) {
          <h1>{{ ui.DETAIL_TITLE(l.periodo, l.numeroVersion) }} <p-tag [value]="ui.STATES[l.estado]" [severity]="ui.SEVERITY[l.estado]" /></h1>
          <p><a routerLink="/tributacion/libros" [queryParams]="{ periodo: l.periodo }">{{ ui.BOOKS }}</a></p>
        }
      </div>
      <p-button [label]="common.BACK" icon="pi pi-arrow-left" severity="secondary" [text]="true" routerLink="/tributacion/liquidaciones" />
    </div>
    <p-message severity="info" [text]="common.NEVER_SENDS" />
    @if (item.error()) { <app-load-error [message]="item.error()!" (retry)="load()" /> }
    @if (acting.error()) { <p-message severity="error" role="alert" [text]="acting.error()!" /> }

    @if (item.loading() && !item.data()) {
      <div class="loading-center"><p-progressSpinner strokeWidth="4" [style]="{ width: '2.5rem', height: '2.5rem' }" /></div>
    } @else if (item.data(); as l) {
      <section class="surface-panel">
        <div class="page-toolbar">
          @if (l.estado === 'BORRADOR') {
            <p-button *appRequiere="'tributacion.liquidacion.calcular'" [label]="ui.RECALCULATE" icon="pi pi-refresh" severity="secondary"
              [outlined]="true" [loading]="acting.busy()" (onClick)="recalculate()" />
            @if (!mine()) {
              <p-button appRequiereDeshabilitar="tributacion.liquidacion.aprobar" [label]="ui.APPROVE" icon="pi pi-lock"
                [loading]="acting.busy()" (onClick)="approve()" />
            }
          }
          @if (l.estado === 'APROBADA') {
            <p-button *appRequiere="'tributacion.liquidacion.calcular'" [label]="ui.RECTIFY" icon="pi pi-pencil" severity="warn"
              [outlined]="true" (onClick)="rectifying.set(true)" />
            @if (!l.presentacionReferencia) {
              <p-button appRequiereDeshabilitar="tributacion.liquidacion.aprobar" [label]="ui.PRESENT" icon="pi pi-send" severity="secondary"
                [outlined]="true" (onClick)="openPresentation()" />
            }
          }
        </div>
        @if (l.estado === 'BORRADOR' && mine()) { <p-message severity="info" [text]="ui.OWN" /> }
        @if (l.presentacionReferencia) {
          <p-message severity="success" [text]="ui.PRESENTATION(l.presentacionReferencia) + ' (' + (l.presentadaEn | isoDate) + ')'" />
        }
        <dl class="facts">
          <div><dt>{{ ui.CALCULATED_BY }}</dt><dd><app-usuario-nombre [id]="l.calculadaPor" [detail]="true" /></dd></div>
          @if (l.aprobadaPor) { <div><dt>{{ ui.APPROVED_BY }}</dt><dd><app-usuario-nombre [id]="l.aprobadaPor" /><app-approval-note [note]="l.notaAprobacion" /></dd></div> }
          @if (l.motivoRectificacion) { <div><dt>{{ ui.REASON }}</dt><dd>{{ l.motivoRectificacion }}</dd></div> }
        </dl>
      </section>
      <section class="surface-panel" aria-labelledby="calculo">
        <h2 id="calculo">{{ ui.BREAKDOWN }}</h2>
        <table>
          <tbody>
            @for (row of rows(); track row.key) {
              <tr [class.strong]="row.strong"><th scope="row">{{ row.label }}</th>
                <td>{{ row.value | currency: 'USD' : 'symbol' : '1.2-2' }}</td></tr>
            }
          </tbody>
        </table>
      </section>
      @if (l.observaciones) {
        <section class="surface-panel" aria-labelledby="obs"><h2 id="obs">{{ ui.OBSERVATIONS }}</h2><p class="pre">{{ l.observaciones }}</p></section>
      }

      <app-motivo-dialog [(visible)]="rectifying" [heading]="ui.RECTIFY_TITLE" [help]="ui.RECTIFY_HELP" [confirmLabel]="ui.RECTIFY"
        [maxLength]="250" [busy]="acting.busy()" [error]="acting.error() ?? ''" (confirmed)="rectify($event)" />

      <p-dialog [header]="ui.PRESENT" [(visible)]="presenting" [modal]="true" styleClass="dialog-sm">
        <form class="form" (submit)="$event.preventDefault(); present()">
          <p>{{ ui.PRESENT_HELP }}</p>
          @if (acting.error()) { <p-message severity="error" role="alert" [text]="acting.error()!" /> }
          <app-form-field [error]="acting.of('referencia')" [label]="ui.REFERENCE" for="referencia" [control]="reference">
            <input pInputText id="referencia" [formControl]="reference" maxlength="100" />
          </app-form-field>
          <app-form-field [error]="acting.of('fecha')" [label]="ui.DATE" for="fecha" [control]="date">
            <input pInputText type="date" id="fecha" [formControl]="date" />
          </app-form-field>
          <button type="submit" class="sr-only">{{ ui.PRESENT }}</button>
        </form>
        <ng-template #footer>
          <p-button [label]="common.CANCEL" severity="secondary" [text]="true" (onClick)="presenting.set(false)" />
          <p-button [label]="ui.PRESENT" [loading]="acting.busy()" (onClick)="present()" />
        </ng-template>
      </p-dialog>
    }
  `,
  styles: `
    .facts { display: flex; flex-wrap: wrap; gap: 1rem 2rem; }
    .facts dt { color: var(--p-text-muted-color); font-size: 0.85rem; }
    .facts dd { margin: 0; }
    table { border-collapse: collapse; width: 100%; max-width: 36rem; }
    th, td { padding: 0.35rem 0.5rem; border-bottom: 1px solid var(--p-content-border-color); text-align: left; font-weight: 400; }
    td { text-align: right; white-space: nowrap; }
    .strong th, .strong td { font-weight: 700; }
    .pre { white-space: pre-line; }
    h2 { font-size: 1.1rem; }
  `,
})
export class LiquidacionDetailPageComponent {
  private readonly api = inject(TributacionService);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly toast = inject(MessageService);
  private id = 0;

  readonly ui = LIQUIDACIONES_UI;
  readonly common = TRIBUTACION_UI;
  readonly item = resource<Liquidacion>();
  readonly rectifying = signal(false);
  readonly presenting = signal(false);
  readonly reference = new FormControl('', { nonNullable: true, validators: [Validators.required] });
  readonly date = new FormControl(toIsoDate(businessNow()), { nonNullable: true, validators: [Validators.required] });

  readonly mine = computed(() => !this.session.sinSegundaFirma() && this.item.data()?.calculadaPor === this.session.userId());
  readonly rows = computed(() => {
    const data = this.item.data();
    return data ? (Object.keys(LIQUIDACIONES_UI.ROWS) as (keyof typeof LIQUIDACIONES_UI.ROWS)[]).map(key => ({
      key, label: LIQUIDACIONES_UI.ROWS[key], value: data[key], strong: key === 'impuesto' || key === 'totalPagar',
    })) : [];
  });

  readonly acting = command(['referencia', 'fecha'], [this.reference, this.date]);

  constructor() {
    inject(ActivatedRoute).paramMap.pipe(map(p => Number(p.get('id'))), takeUntilDestroyed()).subscribe(id => {
      this.id = id;
      this.item.data.set(null);
      this.load();
    });
  }

  load(): void {
    this.item.load(this.api.liquidacion(this.id));
  }

  recalculate(): void {
    this.acting.run(this.api.calcular(this.item.data()!.periodo), result => this.show(result, this.ui.CALCULATED));
  }

  approve(): void {
    this.acting.run(this.api.aprobar(this.id), result => this.show(result, this.ui.APPROVED), () => this.load());
  }

  rectify(reason: string): void {
    this.acting.run(this.api.rectificar(this.id, reason), result => {
      this.rectifying.set(false);
      this.show(result, this.ui.RECTIFIED);
    });
  }

  openPresentation(): void {
    this.acting.reset();
    this.reference.reset();
    this.presenting.set(true);
  }

  present(): void {
    if (this.reference.invalid || this.date.invalid) return this.reference.markAsTouched();
    this.acting.run(this.api.registrarPresentacion(this.id, this.reference.value.trim(), this.date.value), result => {
      this.presenting.set(false);
      this.show(result, this.ui.PRESENTED);
    });
  }

  private show(result: Liquidacion, summary: string): void {
    this.toast.add({ severity: 'success', summary });
    if (result.id === this.id) this.item.data.set(result);
    else void this.router.navigate(['/tributacion/liquidaciones', result.id]);
  }
}
