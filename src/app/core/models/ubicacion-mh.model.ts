export interface DepartamentoMh {
  codigo: string;
  nombre: string;
}

// Municipality and district codes repeat across departments.
export interface DivisionMh extends DepartamentoMh {
  departamento: string;
}

export interface UbicacionesMh {
  departamentos: DepartamentoMh[];
  municipios: DivisionMh[];
  distritos: DivisionMh[];
}
