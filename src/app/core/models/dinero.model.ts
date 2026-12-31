export interface PaginaDinero<T> {
  contenido: T[];
  pagina: number;
  tamano: number;
  total: number;
}

export interface Opcion<T = number> {
  value: T;
  label: string;
}
