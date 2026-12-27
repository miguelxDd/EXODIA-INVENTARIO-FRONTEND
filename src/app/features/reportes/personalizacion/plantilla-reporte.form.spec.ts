import { COLUMNS, emptyTemplate, resolved } from './plantilla-reporte.fixtures';
import {
  columnRows, columnStates, fieldViews, fillTemplateForm, inheritance, moveColumn, setColumnVisible, signatureForm,
  templateForm, toTemplateRequest,
} from './plantilla-reporte.form';

describe('report template form', () => {
  describe('inheritance', () => {
    const company = resolved({
      propia: emptyTemplate({ mensajePie: 'Pie de la empresa', version: 3 }),
      efectiva: emptyTemplate({ mensajePie: 'Pie de la empresa', mostrarLogo: true, tamanoPagina: 'CARTA' }),
      origen: { mensajePie: 'PROPIA', mostrarLogo: 'SISTEMA', tamanoPagina: 'SISTEMA' },
    });

    it('should take what the report does not set from its own resolved values', () => {
      const report = resolved({
        reporte: 'kardex',
        efectiva: emptyTemplate({ mensajePie: 'Pie de la empresa', tamanoPagina: 'CARTA' }),
        origen: { mensajePie: 'EMPRESA', tamanoPagina: 'SISTEMA' },
      });

      const inherited = inheritance(report, company);

      expect(inherited.mensajePie).toEqual({ value: 'Pie de la empresa', origin: 'EMPRESA', known: true });
      expect(inherited.tamanoPagina).toEqual({ value: 'CARTA', origin: 'SISTEMA', known: true });
    });

    it('should show what the company would give when the report overrides a field', () => {
      const report = resolved({
        reporte: 'kardex',
        propia: emptyTemplate({ reporte: 'kardex', mensajePie: 'Pie del kardex', mostrarLogo: false }),
        efectiva: emptyTemplate({ mensajePie: 'Pie del kardex', mostrarLogo: false }),
        origen: { mensajePie: 'PROPIA', mostrarLogo: 'PROPIA' },
      });

      const inherited = inheritance(report, company);

      expect(inherited.mensajePie).toEqual({ value: 'Pie de la empresa', origin: 'EMPRESA', known: true });
      expect(inherited.mostrarLogo).toEqual({ value: true, origin: 'SISTEMA', known: true });
    });

    it('should not invent the system value the company scope overrides', () => {
      const inherited = inheritance(resolved({ origen: { mostrarLogo: 'PROPIA' } }), null);

      expect(inherited.mostrarLogo).toEqual({ value: null, origin: 'SISTEMA', known: false });
    });

    it('should mark own fields and let only known values be restored on switches', () => {
      const scope = resolved({ origen: { mostrarLogo: 'PROPIA', mensajePie: 'PROPIA' } });
      const request = emptyTemplate({ mostrarLogo: false, mensajePie: 'Propio' });

      const views = fieldViews(request, inheritance(scope, null));

      expect(views.mostrarLogo).toEqual({ value: false, own: true, origin: 'PROPIA', canReset: false });
      expect(views.mensajePie).toEqual({ value: 'Propio', own: true, origin: 'PROPIA', canReset: true });
      expect(views.tamanoPagina).toEqual({ value: 'CARTA', own: false, origin: 'SISTEMA', canReset: false });
    });

    it('should treat empty lists as inherited', () => {
      const views = fieldViews(emptyTemplate({ firmas: [] }), inheritance(resolved(), null));

      expect(views.firmas.own).toBeFalse();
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
});
