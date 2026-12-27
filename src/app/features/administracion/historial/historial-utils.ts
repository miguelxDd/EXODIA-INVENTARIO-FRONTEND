import { ADMINISTRACION_UI } from '@core/constants/administracion.constants';
import type { CambioCampo, HistorialItem, Sucursal, UbicacionesMh } from '@core/models';

const UI = ADMINISTRACION_UI.HISTORY;
const NONE = ADMINISTRACION_UI.COMMON.NO_VALUE;

export interface HistoryContext {
  catalog: UbicacionesMh | null;
  branches: readonly Sucursal[];
}

export interface ChangeView {
  field: string;
  label: string;
  before: string;
  after: string;
}

/** Turns MH codes and flags of the log into words; unknown values are shown as sent. */
export function changeViews(item: HistorialItem, context: HistoryContext): ChangeView[] {
  const departments = item.cambios.find(change => change.campo === 'departamento');
  const current = item.entidad === 'SUCURSAL'
    ? context.branches.find(branch => branch.id === item.entidadId)?.departamento
    : undefined;
  return item.cambios.map(change => ({
    field: change.campo,
    label: change.etiqueta,
    before: word(change, change.anterior, departments?.anterior ?? current, context.catalog),
    after: word(change, change.nuevo, departments?.nuevo ?? current, context.catalog),
  }));
}

function word(change: CambioCampo, value: string | undefined, department: string | undefined,
  catalog: UbicacionesMh | null): string {
  if (value === undefined || value === null || value === '') return NONE;
  const within = (list: UbicacionesMh['municipios'] | undefined) =>
    list?.find(item => item.departamento === department && item.codigo === value)?.nombre;
  switch (change.campo) {
    case 'tipoEstablecimiento': {
      const types: Record<string, string> = ADMINISTRACION_UI.BRANCHES.ESTABLISHMENT_TYPES;
      return types[value] ?? value;
    }
    case 'departamento': return catalog?.departamentos.find(item => item.codigo === value)?.nombre ?? value;
    case 'municipio': return within(catalog?.municipios) ?? value;
    case 'distrito': return within(catalog?.distritos) ?? value;
    case 'codigosVerificados': return value === 'true' ? UI.YES : UI.NO;
    default: return value;
  }
}
