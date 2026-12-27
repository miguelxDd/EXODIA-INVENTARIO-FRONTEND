export interface ApiFieldError {
  readonly campo: string | null;
  readonly mensaje: string;
}

export interface ApiError {
  readonly estado: number;
  readonly codigo: string | null;
  readonly mensaje: string;
  // Null when the text in `mensaje` is ours because the API sent none.
  readonly mensajeServidor: string | null;
  readonly correlacion: string | null;
  readonly accionRequerida: string | null;
  readonly accionNombre: string | null;
  readonly errores: readonly ApiFieldError[];
}
