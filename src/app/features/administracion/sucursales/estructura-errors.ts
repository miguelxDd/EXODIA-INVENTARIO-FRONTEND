import { ADMINISTRACION_UI } from '@core/constants/administracion.constants';
import { errorBody, readApiError } from '@core/utils/api-error';
import { adminErrorMessage } from '../admin-errors';

const UI = ADMINISTRACION_UI.BRANCHES.ERRORS;

export interface BranchUsage {
  registers: string[];
  warehouses: string[];
}

export interface StructureFailure {
  code: string | null;
  message: string;
  /** Server errors by field of the request body. */
  fields: Record<string, string>;
  /** Names of what keeps a branch from being deactivated. */
  blocking: BranchUsage;
}

export function structureFailure(error: unknown, fallback: string): StructureFailure {
  const api = readApiError(error);
  const server = api.mensajeServidor;
  const failure: StructureFailure = { code: api.codigo, message: '', fields: {}, blocking: { registers: [], warehouses: [] } };
  const marking = (field: string, message: string) => {
    failure.fields[field] = message;
    return message;
  };
  switch (api.codigo) {
    case 'CFG-009':
      for (const item of api.errores) {
        if (item.campo) failure.fields[item.campo] = item.mensaje;
      }
      failure.message = server ?? fallback;
      break;
    case 'CFG-400':
      failure.message = server ?? fallback;
      break;
    case 'CFG-010':
      failure.message = UI.NOT_FOUND;
      break;
    case 'CFG-008':
      failure.message = UI.STALE;
      break;
    case 'CFG-040':
      failure.message = UI.MAIN_BRANCH;
      break;
    case 'CFG-041': {
      const message = server ?? UI.DUPLICATE_CODE;
      const mh = message.includes('MH');
      marking(mh ? 'codEstableMH' : 'codEstable', message);
      marking(mh ? 'codPuntoVentaMH' : 'codPuntoVenta', message);
      failure.message = message;
      break;
    }
    case 'CFG-042':
      failure.blocking = branchUsage(error);
      failure.message = UI.BRANCH_IN_USE;
      break;
    case 'CFG-044':
      failure.message = UI.LAST_REGISTER;
      break;
    case 'CFG-045':
      failure.message = UI.INACTIVE_BRANCH;
      break;
    case 'CFG-046':
      failure.message = UI.USAGE_UNAVAILABLE;
      break;
    case 'CFG-048':
      failure.message = marking('nombre', server ?? UI.DUPLICATE_NAME);
      break;
    case 'CFG-049':
      failure.message = UI.KEY_REUSED;
      break;
    default:
      failure.message = adminErrorMessage(error, fallback);
  }
  return failure;
}

function branchUsage(error: unknown): BranchUsage {
  const data = errorBody(errorBody((error as { error?: unknown })?.error)['datos']);
  const names = (value: unknown) => Array.isArray(value) ? value.filter((name): name is string => typeof name === 'string') : [];
  return { registers: names(data['puntosVenta']), warehouses: names(data['bodegas']) };
}
