import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { providePrimeNG } from 'primeng/config';
import { of } from 'rxjs';
import ExodiaPreset from '../../../theme/exodia-preset';
import type { ProductoResponse } from '@core/models';
import { ProductoService } from '@core/services';
import { ProductoPickerComponent } from './producto-picker.component';

const PRODUCT = { id: 8, sku: 'SAGA-KG', nombre: 'Saga grava en sacos de cincuenta kilogramos', imagen: null } as ProductoResponse;
const LABEL = 'SAGA-KG · Saga grava en sacos de cincuenta kilogramos';

@Component({
  imports: [ReactiveFormsModule, ProductoPickerComponent],
  template: `<div [style.width.px]="width()"><app-producto-picker [formControl]="control" inputId="prod" /></div>`,
})
class HostComponent {
  readonly width = signal(600);
  readonly control = new FormControl<number | null>(PRODUCT.id);
}

describe('ProductoPickerComponent', () => {
  function render(width: number) {
    TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        provideNoopAnimations(),
        providePrimeNG({ theme: { preset: ExodiaPreset } }),
        { provide: ProductoService, useValue: { obtenerPorId: () => of(PRODUCT), listar: () => of(null), porCodigo: () => of(PRODUCT) } },
      ],
    });
    const fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.width.set(width);
    fixture.detectChanges();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    return {
      input: host.querySelector<HTMLInputElement>('#prod')!,
      picker: host.querySelector<HTMLElement>('.picker')!,
      thumb: host.querySelector<HTMLElement>('.picker-thumb')!,
    };
  }

  it('should keep the full name in the field and announce it when the text does not fit', () => {
    const { input, picker } = render(600);

    expect(input.value).toBe(LABEL);
    expect(picker.getAttribute('title')).toBe(LABEL);
    expect(getComputedStyle(input).textOverflow).toBe('ellipsis');
  });

  it('should show the thumbnail of the chosen product when there is room', () => {
    const { thumb } = render(600);

    expect(getComputedStyle(thumb).display).not.toBe('none');
  });

  it('should hide the thumbnail in a narrow filter so the name keeps its space', () => {
    const { thumb } = render(240);

    expect(getComputedStyle(thumb).display).toBe('none');
  });
});
