import { InventorySettings } from '@core/services/inventory-settings.service';
import { changedSettings, inventorySettingsForm } from './inventory-settings.form';

const SAVED: InventorySettings = {
  politicaSalida: 'FEFO', venderVencidos: false, reservarTraslados: false, reusarCodigo: true, expiracionReservaHoras: 48,
  diasAlertaVencimiento: 90, diasAlertaCritica: 30, barcodePrefijo: 'INV', barcodeLongitudPadding: 8, qrComoEnlace: true,
  prefijoGs1: null,
};

describe('inventory settings form', () => {
  function loaded() {
    const form = inventorySettingsForm();
    form.patchValue(SAVED);
    return form;
  }

  it('should send nothing when nothing changed', () => {
    expect(changedSettings(loaded(), SAVED)).toEqual({});
  });

  it('should send only the changed fields', () => {
    const form = loaded();
    form.patchValue({ politicaSalida: 'FIFO', diasAlertaVencimiento: 60 });

    expect(changedSettings(form, SAVED)).toEqual({ politicaSalida: 'FIFO', diasAlertaVencimiento: 60 });
  });

  it('should refuse critical days over the alert days', () => {
    const form = loaded();
    form.patchValue({ diasAlertaVencimiento: 10 });

    expect(form.errors).toEqual({ criticalOverAlert: true });
  });
});
