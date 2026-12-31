import { Location } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, Injector, afterNextRender, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { MessageService } from 'primeng/api';
import { ButtonModule } from 'primeng/button';
import { DialogModule } from 'primeng/dialog';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { ProgressSpinnerModule } from 'primeng/progressspinner';
import { SelectModule } from 'primeng/select';
import { TagModule } from 'primeng/tag';
import { TextareaModule } from 'primeng/textarea';
import { ToastModule } from 'primeng/toast';
import { EMPTY, Observable, catchError, forkJoin, of, switchMap, tap } from 'rxjs';
import { ROLES_UI } from '@core/constants/roles.constants';
import type { Rol, RolDetalle, ServicioAcciones, SimulacionRol } from '@core/models';
import { RolService } from '@core/services/rol.service';
import { SessionService } from '@core/services/session.service';
import { readApiError } from '@core/utils/api-error';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { focusFirstError } from '@shared/forms/focus-first-error';
import { notBlank } from '@shared/forms/form-validators';
import { ActionMatrixComponent } from './action-matrix.component';
import { indexActions } from './matrix-utils';
import { listNames, roleErrorMessage } from './role-errors';
import { RoleUsageComponent } from './role-usage.component';
import { serverFieldErrors } from '@core/utils/server-field-errors';

const UI = ROLES_UI.EDITOR;

interface Impact {
  summary: string;
  added: string;
  removed: string;
}

@Component({
  selector: 'app-rol-editor-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [MessageService],
  imports: [
    ReactiveFormsModule, RouterLink, ButtonModule, DialogModule, InputTextModule, MessageModule, ProgressSpinnerModule,
    SelectModule, TagModule, TextareaModule, ToastModule, FormFieldComponent, ActionMatrixComponent, RoleUsageComponent,
  ],
  templateUrl: './rol-editor-page.component.html',
  styleUrl: './rol-editor-page.component.scss',
})
export class RolEditorPageComponent {
  private readonly service = inject(RolService);
  private readonly session = inject(SessionService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly messages = inject(MessageService);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  readonly ui = UI;
  readonly common = ROLES_UI;
  readonly loading = signal(true);
  readonly loadError = signal('');
  readonly catalog = signal<ServicioAcciones[]>([]);
  readonly roles = signal<Rol[]>([]);
  readonly role = signal<RolDetalle | null>(null);
  readonly selected = signal<ReadonlySet<string>>(new Set());
  readonly omitted = signal('');
  readonly saving = signal(false);
  readonly error = signal('');
  readonly stale = signal(false);
  readonly impact = signal<Impact | null>(null);

  readonly form = new FormGroup({
    nombre: new FormControl('', { nonNullable: true, validators: [Validators.required, notBlank, Validators.maxLength(80)] }),
    descripcion: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(300)] }),
  });
  readonly origin = new FormControl<number | null>(null);
  readonly closeSessions = new FormControl(false, { nonNullable: true });
  private readonly formValue = toSignal(this.form.valueChanges, { initialValue: this.form.value });

  readonly held = computed(() => this.session.actions());
  private readonly index = computed(() => indexActions(this.catalog()));
  readonly names = computed(() => new Map([...this.index()].map(([code, a]) => [code, a.nombre])));
  readonly title = computed(() => this.role()?.nombre ?? UI.NEW_TITLE);
  readonly isNew = computed(() => !this.role());
  readonly typeLabel = computed(() => {
    const role = this.role();
    return role ? ROLES_UI.TYPES[role.tipo] : '';
  });
  readonly originOptions = computed(() => this.roles()
    .filter(r => r.activo)
    .map(r => ({ value: r.id, label: `${r.nombre} · ${ROLES_UI.TYPES[r.tipo]}` })));

  /** Why the role on screen cannot be changed; empty when it can. */
  readonly lock = computed(() => {
    const role = this.role();
    if (!role) return '';
    if (role.tipo !== 'EMPRESA') return UI.READ_ONLY_TYPE[role.tipo];
    if (!this.session.can('accesos.rol.gestionar')) return UI.READ_ONLY_PERMISSION;
    const held = this.held();
    const foreign = role.permisos.filter(code => !held.has(code));
    return foreign.length
      ? UI.READ_ONLY_FOREIGN(listNames(foreign.map(c => this.names().get(c) ?? ROLES_UI.AUDIT.DETAIL.UNKNOWN_ACTION)))
      : '';
  });
  readonly canCopy = computed(() => !this.isNew() && this.session.can('accesos.rol.gestionar'));
  readonly dirty = computed(() => {
    const role = this.role();
    if (!role) return true;
    const { nombre, descripcion } = this.formValue();
    return nombre !== role.nombre || (descripcion ?? '') !== (role.descripcion ?? '') || this.actionsChanged();
  });

  private readonly fieldInjector = inject(Injector);
  readonly fieldErrors = serverFieldErrors([this.form]);

  constructor() {
    this.origin.valueChanges.pipe(
      switchMap(id => (id ? this.service.one(id).pipe(catchError(error => {
        this.error.set(roleErrorMessage(error, UI.LOAD_ERROR));
        return EMPTY;
      })) : of(null))),
      takeUntilDestroyed(),
    ).subscribe(source => this.copyFrom(source));
    this.reload();
    // Creating moves to the address of the new role, which is another instance of this page.
    if ((inject(Location).getState() as { created?: boolean } | null)?.created) {
      afterNextRender(() => this.messages.add({ severity: 'success', summary: UI.CREATED, life: 4000 }));
    }
  }

  reload(): void {
    this.read(Number(this.route.snapshot.paramMap.get('id')) || null)
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
  }

  copyThis(): void {
    void this.router.navigate(['/administracion/roles/nuevo'], { queryParams: { desde: this.role()!.id } });
  }

  discard(): void {
    const role = this.role();
    if (role) this.show(role);
    else void this.router.navigate(['/administracion/roles']);
  }

  submit(): void {
    if (this.saving() || this.lock()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstError(this.injector);
      return;
    }
    this.error.set('');
    const role = this.role();
    if (!role) {
      this.create();
      return;
    }
    if (!this.dirty()) {
      this.messages.add({ severity: 'info', summary: UI.NO_CHANGES, life: 3000 });
      return;
    }
    if (!this.actionsChanged()) {
      this.update(null);
      return;
    }
    this.saving.set(true);
    this.service.simulate(role.id, [...this.selected()]).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: simulation => {
        this.saving.set(false);
        this.closeSessions.setValue(false);
        this.impact.set(this.describe(simulation));
      },
      error: error => this.fail(error, UI.SIMULATION_ERROR),
    });
  }

  confirmSave(): void {
    this.update(this.closeSessions.value ? true : null);
  }

  private read(id: number | null): Observable<unknown> {
    this.loading.set(true);
    this.loadError.set('');
    this.error.set('');
    this.stale.set(false);
    return forkJoin({
      catalog: this.service.catalog(),
      // Only feeds «Partir de», so a role can still be built without it.
      roles: this.service.list().pipe(catchError(() => of<Rol[]>([]))),
      role: id ? this.service.one(id) : of(null),
    }).pipe(
      tap(({ catalog, roles, role }) => {
        this.catalog.set(catalog);
        this.roles.set(roles);
        if (role) this.show(role);
        else this.startBlank();
        this.loading.set(false);
      }),
      catchError(error => {
        this.loadError.set(roleErrorMessage(error, UI.LOAD_ERROR));
        this.loading.set(false);
        return EMPTY;
      }),
    );
  }

  private show(role: RolDetalle): void {
    this.role.set(role);
    this.selected.set(new Set(role.permisos));
    this.omitted.set('');
    this.form.reset({ nombre: role.nombre, descripcion: role.descripcion ?? '' });
  }

  private startBlank(): void {
    this.role.set(null);
    this.selected.set(new Set());
    this.omitted.set('');
    this.form.reset({ nombre: '', descripcion: '' });
    const from = Number(this.route.snapshot.queryParamMap.get('desde'));
    if (from > 0) this.origin.setValue(from);
  }

  private copyFrom(source: RolDetalle | null): void {
    if (!source) {
      this.selected.set(new Set());
      this.omitted.set('');
      return;
    }
    const held = this.held();
    const known = source.permisos.filter(code => this.index().has(code));
    this.selected.set(new Set(known.filter(code => held.has(code))));
    const missing = known.filter(code => !held.has(code)).map(code => this.names().get(code)!);
    this.omitted.set(missing.length ? UI.OMITTED(listNames(missing)) : '');
    if (!this.form.controls.nombre.dirty) this.form.controls.nombre.setValue(UI.COPY_NAME(source.nombre).slice(0, 80));
    if (!this.form.controls.descripcion.dirty) this.form.controls.descripcion.setValue(source.descripcion ?? '');
  }

  private actionsChanged(): boolean {
    const before = this.role()?.permisos ?? [];
    const now = this.selected();
    return before.length !== now.size || before.some(code => !now.has(code));
  }

  private values() {
    const { nombre, descripcion } = this.form.getRawValue();
    return { nombre: nombre.trim(), descripcion: descripcion.trim() || null, acciones: [...this.selected()] };
  }

  private create(): void {
    const copiarDe = this.origin.value;
    this.saving.set(true);
    this.service.create({ ...this.values(), ...(copiarDe ? { copiarDe } : {}) })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: role => {
          this.saving.set(false);
          void this.router.navigate(['/administracion/roles', role.id], { replaceUrl: true, state: { created: true } });
        },
        error: error => this.fail(error, UI.SAVE_ERROR),
      });
  }

  private update(cerrarSesiones: boolean | null): void {
    const role = this.role()!;
    this.saving.set(true);
    this.service.update(role.id, role.version, { ...this.values(), cerrarSesiones })
      .pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: saved => {
          this.saving.set(false);
          this.impact.set(null);
          this.show(saved);
          this.messages.add({ severity: 'success', summary: UI.SAVED, life: 4000 });
        },
        error: error => this.fail(error, UI.SAVE_ERROR),
      });
  }

  private describe(simulation: SimulacionRol): Impact {
    const named = (codes: string[]) => listNames(codes.map(c => this.names().get(c) ?? ROLES_UI.AUDIT.DETAIL.UNKNOWN_ACTION), 12);
    const { agregadas, quitadas, usuariosAfectados, sesionesQueSeCerraran } = simulation;
    return {
      summary: UI.IMPACT(usuariosAfectados, sesionesQueSeCerraran),
      added: agregadas.length ? `${UI.ADDED(agregadas.length)}: ${named(agregadas)}.` : '',
      removed: quitadas.length ? `${UI.REMOVED(quitadas.length)}: ${named(quitadas)}.` : '',
    };
  }

  private fail(error: unknown, fallback: string): void {
    if (this.fieldErrors.show(error)) focusFirstError(this.fieldInjector);
    this.saving.set(false);
    this.impact.set(null);
    this.stale.set(readApiError(error).codigo === 'ACC-033');
    this.error.set(roleErrorMessage(error, fallback));
  }
}
