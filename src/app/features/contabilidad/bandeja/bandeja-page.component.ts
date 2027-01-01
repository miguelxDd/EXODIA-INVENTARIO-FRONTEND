import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { SelectModule } from 'primeng/select';
import { TableLazyLoadEvent, TableModule } from 'primeng/table';
import { TagModule } from 'primeng/tag';
import { ToastModule } from 'primeng/toast';
import { debounceTime } from 'rxjs';
import { BANDEJA_UI, CONTA_UI } from '@core/constants';
import { ContaPagina, EstadoHecho, HechoContable, MotivoBloqueo } from '@core/models';
import { ContabilidadService, SessionService } from '@core/services';
import { UserName, UsuarioNombreService } from '@core/services/usuario-nombre.service';
import { LoadErrorComponent } from '@shared/components/load-error/load-error.component';
import { MotivoDialogComponent } from '@shared/components/motivo-dialog/motivo-dialog.component';
import { UsuarioNombreComponent } from '@shared/components/usuario-nombre/usuario-nombre.component';
import { RequiereDeshabilitarDirective, RequiereDirective } from '@shared/directives/requiere.directive';
import { command, resource } from '@shared/utils/resource';
import { IsoDatePipe } from '../../compras/ordenes/iso-date.pipe';
import { CONTA_STYLES } from '../conta-styles';
import { readFactData } from './hecho-datos';

@Component({
  selector: 'app-bandeja-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [IsoDatePipe, ReactiveFormsModule, RouterLink, ButtonModule, CheckboxModule, DialogModule, InputTextModule, MessageModule,
    SelectModule, TableModule, TagModule, ToastModule, LoadErrorComponent, MotivoDialogComponent, UsuarioNombreComponent,
    RequiereDirective, RequiereDeshabilitarDirective],
  template: `
    <p-toast />
    <div class="page-header">
      <div><h1>{{ ui.TITLE }}</h1><p>{{ ui.SUBTITLE }}</p></div>
      <p-button appRequiereDeshabilitar="contabilidad.posting.reprocesar" [label]="ui.REPROCESS_ALL" icon="pi pi-refresh"
        severity="secondary" [outlined]="true" [loading]="acting.busy()" (onClick)="reprocessAll()" />
    </div>
    <section class="surface-panel">
      <form class="page-toolbar" [formGroup]="filters">
        <p-select formControlName="estado" [options]="states" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="ui.STATE" [ariaLabel]="ui.STATE" />
        <p-select formControlName="motivo" [options]="reasonOptions" optionLabel="label" optionValue="value" [showClear]="true"
          [placeholder]="ui.REASON" [ariaLabel]="ui.REASON" />
        <input pInputText type="search" formControlName="tipoEvento" [placeholder]="ui.EVENT" [attr.aria-label]="ui.EVENT" />
        <div class="form-check"><p-checkbox inputId="conflicto" formControlName="conflicto" [binary]="true" /><label for="conflicto">{{ ui.CONFLICT }}</label></div>
      </form>
      @if (acting.error() && !selected()) { <p-message severity="error" role="alert" [text]="acting.error()!" /> }

      @if (facts.error()) {
        <app-load-error [message]="facts.error()!" (retry)="load()" />
      } @else {
        <p-table [value]="facts.data()?.contenido ?? []" [loading]="facts.loading()" [lazy]="true" (onLazyLoad)="page($event)"
          [paginator]="(facts.data()?.total ?? 0) > size" [rows]="size" [first]="first()" [totalRecords]="facts.data()?.total ?? 0"
          styleClass="p-datatable-sm" [scrollable]="true">
          <ng-template #header>
            <tr><th>{{ ui.DOCUMENT }}</th><th>{{ ui.EVENT }}</th><th>{{ ui.DATE }}</th><th>{{ ui.STATE }}</th><th>{{ ui.REASON }}</th>
              <th><span class="sr-only">{{ common.ACTIONS }}</span></th></tr>
          </ng-template>
          <ng-template #body let-row>
            <tr>
              <td>{{ row.documentoNumero ?? ui.NO_DOCUMENT }}</td>
              <td>{{ row.tipoEvento }}</td>
              <td>{{ row.fechaContable | isoDate }}</td>
              <td><p-tag [value]="stateName(row)" [severity]="severity(row)" />
                @if (row.conflictos) { <p-tag [value]="ui.CONFLICT_TAG" severity="warn" /> }</td>
              <td>{{ reasonName(row) }} @if (row.diagnostico) { <span class="muted block">{{ row.diagnostico }}</span> }</td>
              <td class="num"><p-button icon="pi pi-eye" severity="secondary" [text]="true"
                [ariaLabel]="ui.VIEW_DETAIL(row.documentoNumero ?? row.tipoEvento)" (onClick)="open(row)" /></td>
            </tr>
          </ng-template>
          <ng-template #emptymessage><tr><td colspan="6" class="empty-msg">{{ ui.EMPTY }}</td></tr></ng-template>
        </p-table>
      }
    </section>

    <p-dialog [header]="ui.DETAIL" [visible]="selected() !== null" (visibleChange)="selected.set(null)" [modal]="true" styleClass="dialog-md">
      @if (selected(); as fact) {
        @if (acting.error()) { <p-message severity="error" role="alert" [text]="acting.error()!" /> }
        @if (fact.conflictos) { <p-message severity="warn" [text]="ui.CONFLICT_HELP" /> }
        <dl class="facts">
          <div><dt>{{ ui.DOCUMENT }}</dt><dd>{{ fact.documentoNumero ?? ui.NO_DOCUMENT }}</dd></div>
          <div><dt>{{ ui.EVENT }}</dt><dd>{{ fact.tipoEvento }}</dd></div>
          <div><dt>{{ ui.DATE }}</dt><dd>{{ fact.fechaContable | isoDate }}</dd></div>
          <div><dt>{{ ui.STATE }}</dt><dd>{{ stateName(fact) }} {{ reasonName(fact) }}</dd></div>
          <div><dt>{{ ui.ATTEMPTS }}</dt><dd>{{ fact.intentos }}</dd></div>
          <div><dt>{{ ui.RESPONSIBLE }}</dt><dd>
            @if (fact.responsableId) { <app-usuario-nombre [id]="fact.responsableId" /> } @else { {{ ui.NOBODY }} }</dd></div>
          @if (data().tercero) { <div><dt>{{ ui.THIRD_PARTY }}</dt><dd>{{ data().tercero }}</dd></div> }
          @if (data().concepto) { <div><dt>{{ ui.CONCEPT }}</dt><dd>{{ data().concepto }}</dd></div> }
          @for (item of data().importes; track item.nombre) { <div><dt>{{ ui.AMOUNTS }}: {{ item.nombre }}</dt><dd>{{ item.valor }}</dd></div> }
          @for (item of data().atributos; track item.nombre) { <div><dt>{{ item.nombre }}</dt><dd>{{ item.valor }}</dd></div> }
        </dl>
        @if (fact.diagnostico) { <p>{{ fact.diagnostico }}</p> }
        @if (fact.partidaId) { <p><a [routerLink]="['/contabilidad/partidas', fact.partidaId]">{{ ui.ENTRY }}</a></p> }
        @if (fact.estado === 'BLOQUEADA') {
          <div class="form" *appRequiere="'contabilidad.posting.reprocesar'">
            <div class="page-toolbar">
              <label>{{ ui.REPROCESS_DATE }} <input pInputText type="date" [formControl]="otherDate" /></label>
              <p-button [label]="ui.REPROCESS" icon="pi pi-refresh" [loading]="acting.busy()" (onClick)="reprocess()" />
            </div>
            <div class="page-toolbar">
              <p-button [label]="ui.ASSIGN_ME" icon="pi pi-user" severity="secondary" [outlined]="true" (onClick)="assign(me())" />
              @if (users.data(); as list) {
                <p-select [options]="list" optionLabel="nombre" optionValue="id" [formControl]="assignee" [filter]="true"
                  [placeholder]="ui.ASSIGN_TO" [ariaLabel]="ui.ASSIGN_TO" appendTo="body" />
                <p-button [label]="ui.ASSIGN" severity="secondary" [outlined]="true" (onClick)="assign(assignee.value)" />
              }
              <p-button [label]="ui.DISCARD" icon="pi pi-trash" severity="danger" [outlined]="true" (onClick)="discarding.set(true)" />
            </div>
          </div>
        }
      }
    </p-dialog>
    <app-motivo-dialog [(visible)]="discarding" [heading]="ui.DISCARD_TITLE" [help]="ui.DISCARD_HELP" [confirmLabel]="ui.DISCARD"
      [maxLength]="250" [busy]="acting.busy()" [error]="acting.error() ?? ''" (confirmed)="discard($event)" />
  `,
  styles: CONTA_STYLES,
})
export class BandejaPageComponent {
  private readonly api = inject(ContabilidadService);
  private readonly session = inject(SessionService);
  private readonly accounts = inject(UsuarioNombreService);
  private readonly toast = inject(MessageService);

  readonly ui = BANDEJA_UI;
  readonly common = CONTA_UI;
  readonly size = 20;
  readonly states = Object.entries(BANDEJA_UI.STATES).map(([value, label]) => ({ value, label }));
  readonly reasonOptions = Object.entries(BANDEJA_UI.REASONS).map(([value, label]) => ({ value, label }));
  readonly first = signal(0);
  readonly facts = resource<ContaPagina<HechoContable>>();
  readonly users = resource<UserName[]>();
  readonly acting = command();
  readonly selected = signal<HechoContable | null>(null);
  readonly discarding = signal(false);
  readonly otherDate = new FormControl('', { nonNullable: true });
  readonly assignee = new FormControl<number | null>(null);
  readonly data = computed(() => readFactData(this.selected()?.datos ?? null));
  readonly filters = new FormGroup({
    estado: new FormControl<EstadoHecho | null>('BLOQUEADA'),
    motivo: new FormControl<MotivoBloqueo | null>(null),
    tipoEvento: new FormControl('', { nonNullable: true }),
    conflicto: new FormControl(false, { nonNullable: true }),
  });

  constructor() {
    this.filters.valueChanges.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => {
      this.first.set(0);
      this.load();
    });
    if (this.session.canAny('finanzas.gasto.consultar', 'finanzas.gasto.solicitar')) this.users.load(this.accounts.activos());
    this.load();
  }

  stateName(fact: HechoContable): string { return BANDEJA_UI.STATES[fact.estado]; }
  severity(fact: HechoContable) { return BANDEJA_UI.SEVERITY[fact.estado]; }
  reasonName(fact: HechoContable): string { return fact.motivoCodigo ? BANDEJA_UI.REASONS[fact.motivoCodigo] : ''; }
  me(): number | null { return this.session.userId(); }

  page(event: TableLazyLoadEvent): void {
    const first = event.first ?? 0;
    if (first === this.first()) return;
    this.first.set(first);
    this.load();
  }

  load(): void {
    const f = this.filters.getRawValue();
    this.facts.load(this.api.hechos({
      estado: f.estado ?? undefined, motivo: f.motivo ?? undefined, tipoEvento: f.tipoEvento.trim() || undefined,
      conflicto: f.conflicto || undefined,
    }, this.first() / this.size, this.size));
  }

  open(fact: HechoContable): void {
    this.acting.error.set(null);
    this.otherDate.reset();
    this.assignee.reset(fact.responsableId);
    this.selected.set(fact);
  }

  reprocess(): void {
    this.acting.run(this.api.reprocesarHecho(this.selected()!.id, this.otherDate.value || null), fact => {
      const posted = fact.estado === 'CONTABILIZADA';
      this.done(fact, posted ? this.ui.POSTED : this.ui.STILL_BLOCKED, posted ? 'success' : 'warn');
    });
  }

  reprocessAll(): void {
    this.acting.run(this.api.reprocesarTodos(), r => {
      this.toast.add({ severity: 'info', summary: this.ui.REPROCESSED(r.procesados, r.contabilizados, r.bloqueados), life: 6000 });
      this.load();
    });
  }

  assign(userId: number | null): void {
    if (userId === null) return;
    this.acting.run(this.api.asignarHecho(this.selected()!.id, userId), fact => this.done(fact, this.ui.ASSIGNED, 'success'));
  }

  discard(reason: string): void {
    this.acting.run(this.api.descartarHecho(this.selected()!.id, reason), fact => {
      this.discarding.set(false);
      this.done(fact, this.ui.DISCARDED, 'success');
    });
  }

  private done(fact: HechoContable, summary: string, severity: 'success' | 'warn'): void {
    this.selected.set(fact);
    this.toast.add({ severity, summary });
    this.load();
  }
}
