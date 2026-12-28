import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DocumentFilters } from '@core/models';
import { WarehouseCacheService } from '@core/services';
import { DocumentFiltersComponent, toIsoDay } from './document-filters.component';

describe('DocumentFiltersComponent', () => {
  function create() {
    TestBed.configureTestingModule({
      providers: [{ provide: WarehouseCacheService, useValue: { loadBodegas: () => undefined, bodegaOptions: signal([]) } }],
    });
    const component = TestBed.createComponent(DocumentFiltersComponent).componentInstance;
    const emitted: DocumentFilters[] = [];
    component.changed.subscribe(value => emitted.push(value));
    return { component, emitted };
  }

  it('should send only the filled filters, with local ISO days', () => {
    const { component, emitted } = create();

    component.form.patchValue({ numero: '  REC  ', estado: ['PENDIENTE'], desde: new Date(2026, 0, 5) });
    component.apply();

    expect(emitted[0]).toEqual(jasmine.objectContaining({ numero: 'REC', estado: ['PENDIENTE'], desde: '2026-01-05' }));
    expect(emitted[0].hasta).toBeUndefined();
    expect(component.active()).toBeTrue();
  });

  it('should not search a date range written backwards', () => {
    const { component, emitted } = create();

    component.form.patchValue({ desde: new Date(2026, 1, 1), hasta: new Date(2026, 0, 1) });
    component.apply();

    expect(emitted.length).toBe(0);
    expect(component.dateError()).toBeTrue();
  });

  it('should keep the calendar day regardless of the time zone', () => {
    expect(toIsoDay(new Date(2026, 11, 31, 23, 59))).toBe('2026-12-31');
  });
});
