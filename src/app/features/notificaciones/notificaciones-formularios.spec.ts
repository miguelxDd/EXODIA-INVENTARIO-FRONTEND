import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { NOTIFICACIONES_UI } from '@core/constants';
import type { Envio, Plantilla, Regla, Remitente, ServicioAcciones, TipoEvento } from '@core/models';
import { NotificacionService, RolService, SessionService } from '@core/services';
import { EnviosPageComponent } from './envios/envios-page.component';
import { PreferenciasPageComponent } from './preferencias/preferencias-page.component';
import { PlantillaDialogComponent } from './plantillas/plantilla-dialog.component';
import { ReglasPageComponent, actionGroups } from './reglas/reglas-page.component';
import { RemitentePageComponent } from './remitente/remitente-page.component';

const conflict = () => throwError(() => ({ status: 409 }));

const tipo: TipoEvento = {
  codigo: 'compras.orden.aprobada', nombre: 'Orden aprobada', sensible: false, privado: false, variables: [],
  reglaBase: { alReceptor: false, correoAUsuarios: true, canales: ['bandeja'], modulos: [], correos: [], reenviarInciertos: false, acciones: [] },
  textosBase: { correo: { asunto: 'Base', cuerpo: 'Texto base' } },
};
const plantilla: Plantilla = {
  id: 3, tipoEvento: tipo.codigo, canal: 'correo', idioma: 'es', asunto: 'Mía', cuerpo: 'Mi texto', version: 1,
};
const regla: Regla = { ...tipo.reglaBase, tipoEvento: tipo.codigo, sensible: false, privado: false, personalizada: true, version: 2 };
const invitacion: TipoEvento = {
  codigo: 'accesos.invitacion.creada', nombre: 'Invitación', sensible: true, privado: true,
  variables: [{ nombre: 'codigo', descripcion: 'Código de invitación', ejemplo: 'X', obligatoria: false, secreta: true }],
  reglaBase: { alReceptor: true, correoAUsuarios: false, canales: ['correo'], modulos: [], correos: [], reenviarInciertos: false, acciones: [] },
  textosBase: { correo: { asunto: 'Invitación', cuerpo: '{{codigo}}' } },
};
const reglaSensible: Regla = { ...invitacion.reglaBase, tipoEvento: invitacion.codigo, sensible: true, privado: true, personalizada: false, version: null };
const catalogo: ServicioAcciones[] = [{
  servicio: 'inventario', nombre: 'Inventario', porAccion: true, recursos: [{
    codigo: 'ajuste', nombre: 'Ajustes', acciones: [
      { codigo: 'inventario.ajuste.aprobar', nombre: 'Aprobar ajustes de inventario', tipo: 'PROCESO', riesgo: 'ALTO', alcance: 'BODEGA', dependeDe: [] },
      { codigo: 'inventario.ajuste.crear', nombre: 'Crear ajustes', tipo: 'ESCRITURA', riesgo: 'MEDIO', alcance: 'BODEGA', dependeDe: [] },
    ],
  }],
}, { servicio: 'tesoreria', porAccion: false, recursos: [] }];
const remitente: Remitente = {
  nombre: 'Ferretería', correoRespuesta: null, idioma: 'es', smtp: null, marcaSincronizadaEn: null, version: 5,
};

describe('Notificaciones forms', () => {
  let api: jasmine.SpyObj<NotificacionService>;
  let admin: boolean;
  let roles: jasmine.SpyObj<RolService>;

  beforeEach(() => {
    admin = true;
    api = jasmine.createSpyObj<NotificacionService>('NotificacionService', [
      'tipos', 'plantillas', 'actualizarPlantilla', 'crearPlantilla', 'reglas', 'guardarRegla', 'remitente',
      'guardarRemitente', 'envios', 'reenviar', 'restablecerRegla', 'preferencias',
    ]);
    api.tipos.and.returnValue(of([tipo]));
    api.reglas.and.returnValue(of([regla]));
    api.remitente.and.returnValue(of(remitente));
    roles = jasmine.createSpyObj<RolService>('RolService', ['catalog']);
    roles.catalog.and.returnValue(of(catalogo));
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: NotificacionService, useValue: api },
        { provide: RolService, useValue: roles },
        { provide: SessionService, useValue: { isAdmin: () => admin, can: (permission: string) => admin || !permission.endsWith('.gestionar') } },
      ],
    });
  });

  function dialog(templates: Plantilla[]) {
    const fixture = TestBed.createComponent(PlantillaDialogComponent);
    fixture.componentRef.setInput('tipo', tipo);
    fixture.componentRef.setInput('canal', 'correo');
    fixture.componentRef.setInput('plantillas', templates);
    fixture.componentRef.setInput('canWrite', admin);
    fixture.componentInstance.ngOnInit();
    return fixture.componentInstance;
  }

  it('should start from the included text and create the own template', () => {
    api.crearPlantilla.and.returnValue(of(plantilla));
    const form = dialog([]);
    expect(form.form.controls.asunto.value).toBe('Base');

    form.save();

    expect(api.crearPlantilla).toHaveBeenCalledOnceWith(
      { tipoEvento: tipo.codigo, canal: 'correo', idioma: 'es', asunto: 'Base', cuerpo: 'Texto base' });
  });

  it('should keep the typed text on a template conflict until the current version is asked for', () => {
    api.actualizarPlantilla.and.callFake(conflict);
    const form = dialog([plantilla]);
    form.form.controls.cuerpo.setValue('Cambio mío');

    form.save();
    form.save();

    expect(form.conflict()).toBeTrue();
    expect(form.form.controls.cuerpo.value).toBe('Cambio mío');
    expect(api.actualizarPlantilla).toHaveBeenCalledTimes(1);

    api.plantillas.and.returnValue(of({ contenido: [{ ...plantilla, cuerpo: 'Del otro', version: 2 }], pagina: 0, tamano: 100, total: 1 }));
    form.loadCurrent();

    expect(form.conflict()).toBeFalse();
    expect(form.form.controls.cuerpo.value).toBe('Del otro');
    expect(form.current()?.version).toBe(2);
  });

  it('should not save a template for a user who is not administrator', () => {
    admin = false;
    const form = dialog([plantilla]);

    form.save();

    expect(api.actualizarPlantilla).not.toHaveBeenCalled();
    expect(form.form.controls.asunto.disabled).toBeTrue();
  });

  it('should save a rule with its version and keep the edition on conflict', () => {
    api.guardarRegla.and.callFake(conflict);
    const page = TestBed.createComponent(ReglasPageComponent).componentInstance;
    page.edit(regla);
    page.form.patchValue({ correo: true, correos: 'a@b.com\n a@b.com, c@d.com' });

    page.save();

    expect(api.guardarRegla).toHaveBeenCalledOnceWith(tipo.codigo, 2, jasmine.objectContaining(
      { canales: ['bandeja', 'correo'], correos: ['a@b.com', 'c@d.com'] }));
    expect(page.conflict()).toBeTrue();
    expect(page.editing()).not.toBeNull();

    api.reglas.and.returnValue(of([{ ...regla, version: 3 }]));
    page.loadCurrent();

    expect(page.conflict()).toBeFalse();
    expect(page.editing()?.version).toBe(3);
  });

  it('should choose the audience by action and show it by name', () => {
    api.guardarRegla.and.callFake((_tipo, _version, body) => of({ ...regla, ...body, version: 3 }));
    const page = TestBed.createComponent(ReglasPageComponent).componentInstance;
    page.edit(regla);
    expect(page.actionGroups()).toEqual([{ label: 'Inventario', items: [
      { label: 'Aprobar ajustes de inventario', value: 'inventario.ajuste.aprobar' },
      { label: 'Crear ajustes', value: 'inventario.ajuste.crear' },
    ] }]);
    page.form.controls.acciones.setValue(['inventario.ajuste.aprobar']);

    page.save();

    expect(api.guardarRegla).toHaveBeenCalledOnceWith(tipo.codigo, 2, jasmine.objectContaining({ acciones: ['inventario.ajuste.aprobar'] }));
    expect(page.rows()[0].recipients).toBe(NOTIFICACIONES_UI.RULES.ACTIONS_SUMMARY('Aprobar ajustes de inventario'));
    expect(page.rows()[0].recipients).not.toContain('inventario.ajuste.aprobar');
  });

  it('should keep the actions of a rule when the catalog cannot be read', () => {
    roles.catalog.and.returnValue(throwError(() => ({ status: 503 })));
    api.guardarRegla.and.returnValue(of(regla));
    const page = TestBed.createComponent(ReglasPageComponent).componentInstance;
    const conAccion = { ...regla, acciones: ['compras.orden.aprobar', 'otro.no.publicado'] };
    page.edit(conAccion);

    expect(page.catalogFailed()).toBeTrue();
    expect(page.form.controls.acciones.disabled).toBeTrue();
    expect(page.actionGroups()[0].items.map(item => item.label))
      .toEqual(['Aprobar órdenes de compra', NOTIFICACIONES_UI.RULES.UNKNOWN_ACTION]);
    page.save();
    expect(api.guardarRegla).toHaveBeenCalledOnceWith(tipo.codigo, 2,
      jasmine.objectContaining({ acciones: ['compras.orden.aprobar', 'otro.no.publicado'] }));
  });

  it('should not offer more than ten actions', () => {
    const page = TestBed.createComponent(ReglasPageComponent).componentInstance;
    page.edit(regla);
    page.form.controls.acciones.setValue(Array.from({ length: 11 }, (_, i) => `inventario.ajuste.a${i}`));
    page.save();
    expect(api.guardarRegla).not.toHaveBeenCalled();
    expect(actionGroups(catalogo, ['inventario.ajuste.aprobar'])).toHaveSize(1);
  });

  it('should replace the row with the included rule when it is restored', () => {
    api.restablecerRegla.and.returnValue(of({ ...tipo.reglaBase, tipoEvento: tipo.codigo, sensible: false, privado: false, personalizada: false, version: null }));
    const page = TestBed.createComponent(ReglasPageComponent).componentInstance;

    page.reset(regla);

    expect(api.restablecerRegla).toHaveBeenCalledOnceWith(tipo.codigo, 2);
    expect(page.rows()[0].rule.personalizada).toBeFalse();
    expect(api.reglas).toHaveBeenCalledTimes(1);
  });

  it('should reload the rules when the restored one had changed', () => {
    api.restablecerRegla.and.callFake(() => throwError(() => ({ status: 409, error: { detail: 'La regla fue modificada' } })));
    const page = TestBed.createComponent(ReglasPageComponent).componentInstance;

    page.reset(regla);

    expect(page.actionError()).toBe('La regla fue modificada');
    expect(api.reglas).toHaveBeenCalledTimes(2);
  });

  it('should filter the sends by recipient and days', () => {
    jasmine.clock().install();
    api.envios.and.returnValue(of({ contenido: [], pagina: 0, tamano: 20, total: 0 }));
    const page = TestBed.createComponent(EnviosPageComponent).componentInstance;
    api.envios.calls.reset();

    page.filters.patchValue({ destinatario: ' ana ' });
    expect(api.envios).not.toHaveBeenCalled();
    jasmine.clock().tick(300);
    page.filters.patchValue({ desde: new Date(2026, 11, 1), hasta: new Date(2026, 11, 2) });
    expect(api.envios.calls.mostRecent().args[0])
      .toEqual(jasmine.objectContaining({ destinatario: 'ana', desde: '2026-12-01', hasta: '2026-12-02', pagina: 0 }));

    api.envios.calls.reset();
    page.filters.patchValue({ hasta: new Date(2026, 10, 1) });
    expect(api.envios).not.toHaveBeenCalled();
    expect(page.rangeInvalid()).toBeTrue();
    jasmine.clock().uninstall();
  });

  it('should show an empty state when no notice can reach the user', () => {
    api.preferencias.and.returnValue(of([]));
    const fixture = TestBed.createComponent(PreferenciasPageComponent);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain(NOTIFICACIONES_UI.PREFERENCES.EMPTY);
    expect(fixture.nativeElement.textContent).not.toContain(NOTIFICACIONES_UI.PREFERENCES.HINT);
  });

  it('should reject a wrong address in a rule', () => {
    const page = TestBed.createComponent(ReglasPageComponent).componentInstance;
    page.edit(regla);
    page.form.patchValue({ correos: 'sin-arroba' });

    page.save();

    expect(api.guardarRegla).not.toHaveBeenCalled();
  });

  it('should send the sender without server and report the conflict', () => {
    api.guardarRemitente.and.callFake(conflict);
    const page = TestBed.createComponent(RemitentePageComponent).componentInstance;
    page.form.patchValue({ nombre: ' Mi empresa ' });

    page.save();

    expect(api.guardarRemitente).toHaveBeenCalledOnceWith(5,
      { nombre: 'Mi empresa', correoRespuesta: null, idioma: 'es', smtp: null });
    expect(page.conflict()).toBeTrue();
    expect(page.form.controls.nombre.value).toBe(' Mi empresa ');
  });

  it('should require the server data only with an own server', () => {
    const page = TestBed.createComponent(RemitentePageComponent).componentInstance;

    page.form.controls.servidorPropio.setValue(true);
    page.save();

    expect(api.guardarRemitente).not.toHaveBeenCalled();
    expect(page.form.controls.smtp.controls.host.invalid).toBeTrue();
  });

  it('should reload the list when a send changed before resending it', () => {
    const envio: Envio = {
      id: 8, tipoEvento: tipo.codigo, canal: 'correo', destinatario: 'a@b.com', asunto: 'x', estado: 'INCIERTO', intentos: 1,
      proximoIntentoEn: null, enviadoEn: null, ultimoError: null, conAdjuntos: false, documento: null, reenviable: true, sensible: false,
      creadoEn: '2026-12-27T00:00:00Z', version: 4,
    };
    api.envios.and.returnValue(of({ contenido: [envio], pagina: 0, tamano: 20, total: 1 }));
    api.reenviar.and.callFake(conflict);
    const page = TestBed.createComponent(EnviosPageComponent).componentInstance;
    api.envios.calls.reset();

    page.resend(envio);

    expect(api.reenviar).toHaveBeenCalledOnceWith(8, 4);
    expect(page.actionError()).toBe(NOTIFICACIONES_UI.SENDS.CHANGED);
    expect(api.envios).toHaveBeenCalledTimes(1);
  });

  it('should only let a secret event choose whether to resend', () => {
    api.guardarRegla.and.returnValue(of(reglaSensible));
    const page = TestBed.createComponent(ReglasPageComponent).componentInstance;
    page.edit(reglaSensible);
    for (const name of ['bandeja', 'correo', 'alReceptor', 'modulos', 'correos', 'correoAUsuarios'] as const) {
      expect(page.form.controls[name].disabled).withContext(name).toBeTrue();
    }
    page.form.controls.reenviarInciertos.setValue(true);

    page.save();

    expect(api.guardarRegla).toHaveBeenCalledOnceWith(invitacion.codigo, null,
      { ...invitacion.reglaBase, reenviarInciertos: true });

    page.edit(regla);
    expect(page.form.controls.modulos.enabled).toBeTrue();
  });

  it('should show the message of a rejected rule as it comes', () => {
    api.guardarRegla.and.callFake(() => throwError(() => ({ status: 422, error: { detail: 'La regla no admite módulos' } })));
    const page = TestBed.createComponent(ReglasPageComponent).componentInstance;
    page.edit(reglaSensible);

    page.save();

    expect(page.saveError()).toBe('La regla no admite módulos');
  });

  it('should explain the secret rules in the editor and keep the secret out of the subject', () => {
    const fixture = TestBed.createComponent(PlantillaDialogComponent);
    fixture.componentRef.setInput('tipo', invitacion);
    fixture.componentRef.setInput('canal', 'correo');
    fixture.componentRef.setInput('plantillas', []);
    fixture.componentRef.setInput('canWrite', true);
    fixture.detectChanges();
    const form = fixture.componentInstance;
    form.form.patchValue({ asunto: 'Hola', cuerpo: '' });
    form.lastField = 'asunto';

    form.insert('codigo', true);

    expect(form.form.controls.asunto.value).toBe('Hola');
    expect(form.form.controls.cuerpo.value).toBe('{{codigo}}');
    expect(document.body.textContent).toContain(NOTIFICACIONES_UI.TEMPLATES.SECRET_BODY('{{codigo}}'));
    expect(document.body.textContent).toContain(NOTIFICACIONES_UI.TEMPLATES.SECRET);
  });

  it('should explain why a send with a secret cannot be resent', () => {
    const envio: Envio = {
      id: 9, tipoEvento: invitacion.codigo, canal: 'correo', destinatario: 'a@b.com', asunto: 'x', estado: 'ENVIADO',
      intentos: 1, proximoIntentoEn: null, enviadoEn: null, ultimoError: null, conAdjuntos: false, documento: null,
      reenviable: false, sensible: true, creadoEn: '2026-12-27T00:00:00Z', version: 1,
    };
    api.envios.and.returnValue(of({ contenido: [envio], pagina: 0, tamano: 20, total: 1 }));
    api.reenviar.and.callFake(() => throwError(() => ({ status: 409, error: { detail: 'Hay que generar uno nuevo' } })));
    const page = TestBed.createComponent(EnviosPageComponent).componentInstance;

    expect(page.rows()[0].resend).toBeFalse();
    expect(page.rows()[0].help).toBe(NOTIFICACIONES_UI.SENDS.SECRET_NO_RESEND);

    page.resend(envio);
    expect(page.actionError()).toBe('Hay que generar uno nuevo');
  });
});
