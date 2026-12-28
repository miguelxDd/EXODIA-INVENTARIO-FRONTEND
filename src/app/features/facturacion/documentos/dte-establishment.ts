import { FACTURACION_UI } from '@core/constants';
import type { DteResponse, Sucursal } from '@core/models';

export interface DteEstablishment {
  branch: string;
  register: string | null;
  codes: string;
}

export function establishmentOf(dte: DteResponse, branches: Sucursal[]): DteEstablishment {
  const ui = FACTURACION_UI.DOCUMENTS;
  const branch = branches.find(b => (dte.sucursalId == null ? b.esCasaMatriz : b.id === dte.sucursalId));
  const register = dte.puntoVentaId == null
    ? null
    : branches.flatMap(b => b.puntosVenta).find(p => p.id === dte.puntoVentaId)?.nombre ?? ui.UNKNOWN_REGISTER;
  return {
    branch: branch?.nombre ?? (dte.sucursalId == null ? ui.MAIN_BRANCH : ui.UNKNOWN_BRANCH),
    register,
    codes: [dte.codEstablecimiento, dte.codPuntoVenta].filter(Boolean).join(' · '),
  };
}
