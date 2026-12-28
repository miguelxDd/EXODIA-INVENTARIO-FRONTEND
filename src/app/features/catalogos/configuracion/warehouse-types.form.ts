import { FormControl, FormGroup, Validators } from '@angular/forms';
import { WarehouseSetup, WarehouseSetupChange, WarehouseType, WarehouseTypeChange, ZonePriority } from '@core/models';

export type TypeRow = FormGroup<{
  codigo: FormControl<string>;
  activo: FormControl<boolean>;
  nombre: FormControl<string>;
  orden: FormControl<number | null>;
}>;

export interface SetupValue {
  mermaExigeApartar: boolean;
  prioridadZona: ZonePriority;
  zones: readonly TypeValue[];
  locations: readonly TypeValue[];
}

interface TypeValue {
  codigo: string;
  activo: boolean;
  nombre: string;
  orden: number | null;
}

// The system name is shown as placeholder, so the field only holds the company's own one.
const ownName = (type: WarehouseType): string => type.nombre === type.nombreSistema ? '' : type.nombre;

export function typeRows(types: readonly WarehouseType[]): TypeRow[] {
  return types.map(type => new FormGroup({
    codigo: new FormControl(type.codigo, { nonNullable: true }),
    activo: new FormControl({ value: type.activo, disabled: type.retirado || !type.desactivable }, { nonNullable: true }),
    nombre: new FormControl({ value: ownName(type), disabled: type.retirado }, { nonNullable: true, validators: [Validators.maxLength(60)] }),
    orden: new FormControl({ value: type.orden, disabled: type.retirado }),
  }));
}

/** The PUT only carries what differs from what is saved, plus the version read. */
export function setupChange(value: SetupValue, saved: WarehouseSetup): WarehouseSetupChange {
  const tipos = [
    ...typeChanges('ZONA', value.zones, saved.tiposZona),
    ...typeChanges('UBICACION', value.locations, saved.tiposUbicacion),
  ];
  return {
    version: saved.version,
    ...(value.mermaExigeApartar !== saved.mermaExigeApartar && { mermaExigeApartar: value.mermaExigeApartar }),
    ...(value.prioridadZona !== saved.prioridadZona && { prioridadZona: value.prioridadZona }),
    ...(tipos.length && { tipos }),
  };
}

function typeChanges(categoria: WarehouseTypeChange['categoria'], rows: readonly TypeValue[], saved: readonly WarehouseType[]): WarehouseTypeChange[] {
  return rows.flatMap(row => {
    const type = saved.find(t => t.codigo === row.codigo);
    if (!type) return [];
    const change: WarehouseTypeChange = {
      categoria,
      codigo: row.codigo,
      ...(row.nombre.trim() !== ownName(type) && { nombre: row.nombre.trim() }),
      ...(row.activo !== type.activo && { activo: row.activo }),
      ...(row.orden != null && row.orden !== type.orden && { orden: row.orden }),
    };
    return Object.keys(change).length > 2 ? [change] : [];
  });
}
