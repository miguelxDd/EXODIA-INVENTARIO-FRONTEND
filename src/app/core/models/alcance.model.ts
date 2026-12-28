export type BranchScopeMode = 'TODAS' | 'LISTA';
export type ItemScopeMode = 'SUCURSALES' | 'LISTA';

export interface ScopeDimension<M extends string> {
  modo: M;
  ids: number[];
}

/** What a member reaches. An open mode carries no ids. */
export interface Alcance {
  sucursales: ScopeDimension<BranchScopeMode>;
  bodegas: ScopeDimension<ItemScopeMode>;
  puntosVenta: ScopeDimension<ItemScopeMode>;
}
