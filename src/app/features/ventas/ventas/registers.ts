import { VENTAS_UI } from '@core/constants';
import { ReferenciaEstablecimiento, Sucursal } from '@core/models';

export interface RegisterOption {
  readonly id: number;
  readonly label: string;
  readonly branchId: number;
  readonly disabled: boolean;
}

/** Registers that can sell; `current` stays listed, disabled, when the saved sale points to an inactive one. */
export function registerOptions(branches: readonly Sucursal[], current: number | null = null): RegisterOption[] {
  return branches.flatMap(branch => branch.puntosVenta.flatMap(register => {
    const active = branch.activa && register.activo;
    if (!active && register.id !== current) return [];
    const label = VENTAS_UI.ESTABLISHMENT.REGISTER_OPTION(register.nombre, branch.nombre);
    return [{
      id: register.id, branchId: branch.id, disabled: !active,
      label: active ? label : `${label} ${VENTAS_UI.ESTABLISHMENT.INACTIVE}`,
    }];
  }));
}

/** Mirrors the register the server takes when none is sent: the only one of the head office, else the only one. */
export function defaultRegister(branches: readonly Sucursal[]): number | null {
  const active = registerOptions(branches);
  const headOffice = branches.find(branch => branch.esCasaMatriz)?.id;
  const own = active.filter(register => register.branchId === headOffice);
  const candidates = own.length ? own : active;
  return candidates.length === 1 ? candidates[0].id : null;
}

export function establishmentName(reference: ReferenciaEstablecimiento | null | undefined): string {
  return reference?.nombre || VENTAS_UI.ESTABLISHMENT.UNASSIGNED;
}

// Field of the sale form each business rule of branches and registers talks about.
const RULE_FIELDS: Readonly<Record<string, string>> = {
  'VEN-SUC-001': 'puntoVentaId',
  'VEN-SUC-002': 'bodegaId',
  'VEN-SUC-003': 'puntoVentaId',
  'VEN-SUC-004': 'puntoVentaId',
  'VEN-SUC-005': 'puntoVentaId',
};

export function ruleField(code: string | null): string | null {
  return code ? RULE_FIELDS[code] ?? null : null;
}
