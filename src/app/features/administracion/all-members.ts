import { EMPTY, Observable, expand, reduce } from 'rxjs';
import type { UsuarioResponse } from '@core/models';
import type { UsuarioService } from '@core/services';

const PAGE = 100;

/** Every member of the company; Accesos pages by the last user id received. */
export function allMembers(users: UsuarioService): Observable<UsuarioResponse[]> {
  const page = (after: number) => users.list(after, PAGE);
  return page(0).pipe(
    expand(list => list.length === PAGE ? page(list[list.length - 1].usuarioId) : EMPTY),
    reduce((all: UsuarioResponse[], list) => [...all, ...list], []),
  );
}
