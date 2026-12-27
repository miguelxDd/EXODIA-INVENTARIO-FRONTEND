import { ComponentFixture, TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideNoopAnimations } from '@angular/platform-browser/animations';
import { providePrimeNG } from 'primeng/config';
import ExodiaPreset from '../../../theme/exodia-preset';
import { COLUMNS } from './plantilla-reporte.fixtures';
import { columnRows, columnStates } from './plantilla-reporte.form';
import { ColumnMove, PlantillaColumnasComponent } from './plantilla-columnas.component';

describe('PlantillaColumnasComponent', () => {
  let fixture: ComponentFixture<PlantillaColumnasComponent>;
  let moves: ColumnMove[];

  const host = () => fixture.nativeElement as HTMLElement;
  const moveButton = (key: string) => host().querySelector<HTMLButtonElement>(`[data-move="${key}"] button`);

  beforeEach(fakeAsync(() => {
    TestBed.configureTestingModule({
      providers: [provideNoopAnimations(), providePrimeNG({ theme: { preset: ExodiaPreset } })],
    });
    fixture = TestBed.createComponent(PlantillaColumnasComponent);
    fixture.componentRef.setInput('rows', columnRows(COLUMNS, columnStates(COLUMNS, null)));
    fixture.componentRef.setInput('reason', 'Exigida por el art. 142-A del Código Tributario');
    moves = [];
    fixture.componentInstance.moved.subscribe(move => moves.push(move));
    fixture.detectChanges();
    tick();
  }));

  it('should move a column with the keyboard buttons and announce its new position', fakeAsync(() => {
    moveButton('fecha:down')!.click();
    fixture.detectChanges();

    expect(moves).toEqual([{ from: 0, to: 1 }]);
    expect(host().querySelector('[aria-live]')?.textContent).toContain('Fecha: posición 2 de 4');
  }));

  it('should not offer moves past the ends of the list', () => {
    expect(moveButton('fecha:up')?.disabled).toBeTrue();
    expect(moveButton('costo:down')?.disabled).toBeTrue();
  });

  it('should explain why a mandatory column cannot be hidden', () => {
    const label = host().querySelector('label[for="tpl-column-fecha"]');

    expect(host().querySelector<HTMLInputElement>('#tpl-column-fecha')?.disabled).toBeTrue();
    expect(label?.textContent).toContain('Exigida por el art. 142-A');
  });
});
