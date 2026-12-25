import { DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl } from '@angular/forms';
import { EMPTY, Subscription, catchError, filter, switchMap } from 'rxjs';
import { ProductoService } from '@core/services/producto.service';

// The default unit is only a convenience: a failed lookup leaves the field for the user to fill.
export function bindDefaultUnit(
  product: AbstractControl<number | null>,
  unit: AbstractControl<number | null>,
  productos: ProductoService,
  destroyRef: DestroyRef,
): Subscription {
  return product.valueChanges.pipe(
    filter((id): id is number => id != null && unit.value == null),
    switchMap(id => productos.obtenerPorId(id).pipe(catchError(() => EMPTY))),
    takeUntilDestroyed(destroyRef),
  ).subscribe(p => { if (unit.value == null) unit.setValue(p.unidadBaseId); });
}
