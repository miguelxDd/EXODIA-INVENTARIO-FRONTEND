import { HttpErrorResponse } from '@angular/common/http';
import { unitUses } from './unidad-uso';

describe('unitUses', () => {
  it('should list where a unit is used on a conflict', () => {
    const error = new HttpErrorResponse({ status: 409, error: { datos: ['1 producto la usa como unidad base'] } });
    expect(unitUses(error)).toEqual(['1 producto la usa como unidad base']);
  });

  it('should ignore conflicts without a list', () => {
    expect(unitUses(new HttpErrorResponse({ status: 409, error: { datos: null } }))).toBeNull();
    expect(unitUses(new HttpErrorResponse({ status: 500, error: { datos: ['x'] } }))).toBeNull();
  });
});
