import { COLUMNS, emptyTemplate, resolved } from './plantilla-reporte.fixtures';
import {
  changedFields, columnRows, columnStates, fieldViews, printableAccent, fillTemplateForm, inheritance, keepEdits, moveColumn, ownTemplateRequest,
  setColumnVisible, signatureForm, templateForm, toTemplateRequest,
} from './plantilla-reporte.form';

describe('report template form', () => {
  describe('inheritance', () => {
    const company = resolved({
      propia: emptyTemplate({ mensajePie: 'Pie de la empresa' }),
      efectiva: emptyTemplate({ mensajePie: 'Pie de la empresa', mostrarLogo: true, tamanoPagina: 'CARTA' }),
      origen: { mensajePie: 'PROPIA', mostrarLogo: 'SISTEMA', tamanoPagina: 'SISTEMA' },
      version: 3,
    });

    it('should take the inherited value from the API and the origin of each field', () => {
      const report = resolved({
        reporte: 'kardex',
        heredada: emptyTemplate({ titulo: 'Kardex', mensajePie: 'Pie de la empresa', tamanoPagina: 'CARTA' }),
        origen: { mensajePie: 'EMPRESA', tamanoPagina: 'SISTEMA' },
      });

      const inherited = inheritance(report, company);

      expect(inherited.mensajePie).toEqual({ value: 'Pie de la empresa', origin: 'EMPRESA' });
      expect(inherited.tamanoPagina).toEqual({ value: 'CARTA', origin: 'SISTEMA' });
      expect(inherited.titulo).toEqual({ value: 'Kardex', origin: 'SISTEMA' });
    });

    it('should tell whether a value the report overrides comes from the company', () => {
      const report = resolved({
        reporte: 'kardex',
        propia: emptyTemplate({ mensajePie: 'Pie del kardex', mostrarLogo: false }),
        heredada: emptyTemplate({ mensajePie: 'Pie de la empresa', mostrarLogo: true }),
        origen: { mensajePie: 'PROPIA', mostrarLogo: 'PROPIA' },
      });

      const inherited = inheritance(report, company);

      expect(inherited.mensajePie).toEqual({ value: 'Pie de la empresa', origin: 'EMPRESA' });
      expect(inherited.mostrarLogo).toEqual({ value: true, origin: 'SISTEMA' });
    });

    it('should restore what the company overrides to the system value', () => {
      const scope = resolved({
        propia: emptyTemplate({ mostrarLogo: false }),
        heredada: emptyTemplate({ mostrarLogo: true }),
        origen: { mostrarLogo: 'PROPIA' },
      });

      expect(inheritance(scope, null).mostrarLogo).toEqual({ value: true, origin: 'SISTEMA' });
    });

    it('should mark own fields and show the inherited value of the rest', () => {
      const scope = resolved({ origen: { mostrarLogo: 'PROPIA', mensajePie: 'PROPIA' } });
      const request = emptyTemplate({ mostrarLogo: false, mensajePie: 'Propio' });

      const views = fieldViews(request, inheritance(scope, null));

      expect(views.mostrarLogo).toEqual({ value: false, own: true, origin: 'PROPIA' });
      expect(views.mensajePie).toEqual({ value: 'Propio', own: true, origin: 'PROPIA' });
      expect(views.orientacion).toEqual({ value: 'HORIZONTAL', own: false, origin: 'SISTEMA' });
    });

    it('should treat empty lists and blank texts as inherited', () => {
      const views = fieldViews(emptyTemplate({ firmas: [] }), inheritance(resolved(), null));

      expect(views.firmas.own).toBeFalse();
      expect(views.mensajeEncabezado).toEqual({ value: null, own: false, origin: 'SISTEMA' });
    });
  });

  describe('columns', () => {
    it('should list the visible columns in their order and then the hidden ones', () => {
      const state = columnStates(COLUMNS, ['costo', 'fecha', 'documento']);

      expect(state).toEqual([
        { codigo: 'costo', visible: true },
        { codigo: 'fecha', visible: true },
        { codigo: 'documento', visible: true },
        { codigo: 'proveedor', visible: false },
      ]);
    });

    it('should keep mandatory columns visible even if the inherited list omits them', () => {
      const state = columnStates(COLUMNS, ['proveedor', 'desconocida']);

      expect(state.filter(c => c.visible).map(c => c.codigo)).toEqual(['proveedor', 'fecha', 'documento']);
    });

    it('should show every column when nothing is inherited', () => {
      expect(columnStates(COLUMNS, null).every(c => c.visible)).toBeTrue();
    });

    it('should move a column up and down without leaving the list', () => {
      const state = columnStates(COLUMNS, null);

      expect(moveColumn(state, 2, 0).map(c => c.codigo)).toEqual(['proveedor', 'fecha', 'documento', 'costo']);
      expect(moveColumn(state, 3, 4).map(c => c.codigo)).toEqual(['fecha', 'documento', 'proveedor', 'costo']);
    });

    it('should not hide a mandatory column', () => {
      const state = columnStates(COLUMNS, null);

      expect(setColumnVisible(state, COLUMNS, 'fecha', false)).toEqual(state);
      expect(setColumnVisible(state, COLUMNS, 'costo', false).find(c => c.codigo === 'costo')?.visible).toBeFalse();
    });

    it('should join titles and the mandatory flag', () => {
      const rows = columnRows(COLUMNS, [{ codigo: 'costo', visible: false }, { codigo: 'fecha', visible: true }]);

      expect(rows.map(r => [r.titulo, r.obligatoria, r.visible])).toEqual([['Costo', false, false], ['Fecha', true, true]]);
    });

    it('should reject a list without visible columns', () => {
      const form = templateForm();

      form.controls.columnas.setValue([{ codigo: 'costo', visible: false }]);

      expect(form.controls.columnas.hasError('noVisibleColumn')).toBeTrue();
    });
  });

  describe('request body', () => {
    it('should send only what the scope sets', () => {
      const form = templateForm();
      form.patchValue({ mensajeEncabezado: '  Hola  ', mensajePie: '   ', mostrarLogo: false });

      const body = toTemplateRequest(form.getRawValue(), 'kardex', 4);

      expect(body).toEqual(emptyTemplate({ reporte: 'kardex', mensajeEncabezado: 'Hola', mostrarLogo: false, version: 4 }));
    });

    it('should send the visible columns in order and the signatures with a position', () => {
      const form = templateForm();
      form.controls.columnas.setValue(setColumnVisible(moveColumn(columnStates(COLUMNS, null), 3, 0), COLUMNS, 'proveedor', false));
      form.controls.firmas.push(signatureForm({ cargo: ' Contador ', nombre: ' ' }));
      form.controls.firmas.push(signatureForm({ cargo: '', nombre: 'Sin cargo' }));

      const body = toTemplateRequest(form.getRawValue(), 'registro-control-inventarios', null);

      expect(body.columnas).toEqual(['costo', 'fecha', 'documento']);
      expect(body.firmas).toEqual([{ cargo: 'Contador', nombre: null }]);
    });

    it('should not send a title or columns for the whole company', () => {
      const form = templateForm();
      form.patchValue({ titulo: 'Título', columnas: [{ codigo: 'fecha', visible: true }] });

      const body = toTemplateRequest(form.getRawValue(), null, null);

      expect(body.titulo).toBeNull();
      expect(body.columnas).toBeNull();
    });

    it('should load the saved values back unchanged', () => {
      const own = emptyTemplate({
        reporte: 'kardex', titulo: 'Kardex de bodega', tamanoPagina: 'OFICIO', orientacion: 'HORIZONTAL',
        columnas: ['documento', 'fecha'], firmas: [{ cargo: 'Bodeguero', nombre: 'Ana' }], numerarPaginas: false, version: 7,
      });
      const form = templateForm();

      fillTemplateForm(form, own, COLUMNS);

      expect(form.pristine).toBeTrue();
      expect(toTemplateRequest(form.getRawValue(), 'kardex', 7)).toEqual(own);
    });
  });

  describe('after a version conflict', () => {
    const loaded = emptyTemplate({ titulo: 'Kardex', columnas: ['fecha', 'documento'] });
    const current = emptyTemplate({ titulo: 'Kardex', mensajePie: 'Pie de otra persona', orientacion: 'VERTICAL' });
    const request = (own: ReturnType<typeof emptyTemplate>) => ownTemplateRequest(own, COLUMNS, 'kardex');

    it('should keep what the person changed and take the rest from the current version', () => {
      const edited = { ...request(loaded), mensajeEncabezado: 'Mi encabezado', orientacion: 'HORIZONTAL' as const };

      const kept = keepEdits(edited, request(loaded), request(current));

      expect(kept.mensajeEncabezado).toBe('Mi encabezado');
      expect(kept.orientacion).toBe('HORIZONTAL');
      expect(kept.mensajePie).toBe('Pie de otra persona');
      expect(kept.columnas).toBeNull();
    });

    it('should keep a field the person cleared even if someone else changed it', () => {
      const edited = { ...request(loaded), titulo: null };

      const kept = keepEdits(edited, request(loaded), request({ ...current, titulo: 'Kardex nuevo' }));

      expect(kept.titulo).toBeNull();
      expect(kept.columnas).toBeNull();
    });
  });

  describe('style', () => {
    it('should send the style only when the scope sets it', () => {
      const form = templateForm();
      fillTemplateForm(form, emptyTemplate({ densidad: 'AMPLIA', mostrarResumen: false, colorAcento: 'MARCA' }), COLUMNS);

      const request = toTemplateRequest(form.getRawValue(), null, null);

      expect(request).toEqual(emptyTemplate({ densidad: 'AMPLIA', mostrarResumen: false, colorAcento: 'MARCA' }));
      expect(changedFields(request, emptyTemplate())).toEqual(['densidad', 'mostrarResumen', 'colorAcento']);
    });

    it('should accept the brand or a full hex color', () => {
      const color = templateForm().controls.colorAcento;
      const valid = (value: string | null) => { color.setValue(value); return color.valid; };

      expect([null, 'MARCA', '#1F3A5F'].every(valid)).toBeTrue();
      expect(['#123', 'rojo', '#12345G'].some(valid)).toBeFalse();
    });

    it('should darken a light accent until it can be read on paper', () => {
      expect(printableAccent('#1f3a5f')).toBe('#1f3a5f');
      expect(printableAccent('#ffee00')).not.toBe('#ffee00');
    });
  });
});
