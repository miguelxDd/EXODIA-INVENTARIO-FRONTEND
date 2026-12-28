import { replacedLabelText } from './replaced-label';

describe('replacedLabelText', () => {
  it('should name the code that replaced the label', () => {
    const error = { codigoError: 'INV-041', error: { codigoNuevo: 'BOD-A-02' } };

    expect(replacedLabelText(error)).toContain('BOD-A-02');
  });

  it('should ignore other failures', () => {
    expect(replacedLabelText({ codigoError: 'INV-040' })).toBeNull();
  });
});
