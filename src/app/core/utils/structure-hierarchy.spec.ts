import { allowedChildTypes, defaultChildType, isAllowedChild, isValidLevelChain } from './structure-hierarchy';

describe('structure hierarchy', () => {
  it('offers zone or aisle under the warehouse root', () => {
    expect(allowedChildTypes(null)).toEqual(['ZONA', 'PASILLO']);
  });

  it('allows shelves under zones and aisles but not levels', () => {
    expect(isAllowedChild('ZONA', 'ESTANTE')).toBeTrue();
    expect(isAllowedChild('PASILLO', 'ESTANTE')).toBeTrue();
    expect(isAllowedChild('PASILLO', 'NIVEL')).toBeFalse();
  });

  it('offers no children under a level', () => {
    expect(allowedChildTypes('NIVEL')).toEqual([]);
    expect(defaultChildType('NIVEL')).toBeNull();
  });

  it('validates a generation chain from the root down to levels', () => {
    expect(isValidLevelChain(null, ['ZONA', 'PASILLO', 'ESTANTE', 'NIVEL'])).toBeTrue();
    expect(isValidLevelChain(null, ['ESTANTE'])).toBeFalse();
    expect(isValidLevelChain('PASILLO', ['ESTANTE', 'NIVEL'])).toBeTrue();
    expect(isValidLevelChain('PASILLO', ['ZONA'])).toBeFalse();
  });
});
