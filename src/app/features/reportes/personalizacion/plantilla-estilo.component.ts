import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { InputTextModule } from 'primeng/inputtext';
import { SelectButtonModule } from 'primeng/selectbutton';
import {
  COLOR_ACENTO_MUESTRAS, DENSIDAD_OPTIONS, ESTILO_ENCABEZADO_OPTIONS, MARCA_AGUA_OPTIONS, REPORTES_UI,
} from '@core/constants';
import type { DensidadReporte, EstiloEncabezado, MarcaAgua } from '@core/models';
import { normalizeHex } from '@core/utils/appearance-theme';
import { PlantillaOrigenComponent } from './plantilla-origen.component';
import { BRAND_ACCENT, TemplateViews, printableAccent } from './plantilla-reporte.form';

export type StyleChange =
  | { field: 'estiloEncabezado'; value: EstiloEncabezado }
  | { field: 'densidad'; value: DensidadReporte }
  | { field: 'marcaAgua'; value: MarcaAgua }
  | { field: 'colorAcento'; value: string | null };

export type StyleField = StyleChange['field'];

const NO_BRAND_COLOR = '#4b5563';

@Component({
  selector: 'app-plantilla-estilo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, InputTextModule, SelectButtonModule, PlantillaOrigenComponent],
  templateUrl: './plantilla-estilo.component.html',
  styleUrls: ['./plantilla-estilo.component.scss', './plantilla-estilo-miniatura.scss'],
})
export class PlantillaEstiloComponent {
  readonly views = input.required<TemplateViews>();
  readonly brandColor = input<string | null>(null);
  readonly companyName = input('');
  readonly accentError = input<string | null>(null);
  readonly headerStyleError = input<string | null>(null);
  readonly densityError = input<string | null>(null);
  readonly watermarkError = input<string | null>(null);
  readonly changed = output<StyleChange>();
  readonly reset = output<StyleField>();
  readonly accentBlur = output<void>();

  protected readonly ui = REPORTES_UI.TEMPLATES.STYLE;
  protected readonly headerStyles = ESTILO_ENCABEZADO_OPTIONS;
  protected readonly densities = [...DENSIDAD_OPTIONS];
  protected readonly watermarks = MARCA_AGUA_OPTIONS;
  protected readonly swatches = COLOR_ACENTO_MUESTRAS;
  protected readonly brandAccent = BRAND_ACCENT;

  private readonly accent = computed(() => this.views().colorAcento.value ?? BRAND_ACCENT);
  protected readonly usesBrand = computed(() => this.accent() === BRAND_ACCENT);
  protected readonly hexText = computed(() => this.usesBrand() ? '' : this.accent());
  protected readonly selectedSwatch = computed(() => this.hexText().toUpperCase());
  protected readonly brandSwatch = computed(() => normalizeHex(this.brandColor()) ?? NO_BRAND_COLOR);
  private readonly chosen = computed(() =>
    this.usesBrand() ? this.brandSwatch() : normalizeHex(this.accent()) ?? this.brandSwatch());
  protected readonly preview = computed(() => printableAccent(this.chosen()));
  protected readonly pickerValue = computed(() => this.chosen().toLowerCase());
  protected readonly sampleCompany = computed(() => this.companyName() || this.ui.SAMPLE_COMPANY);

  protected pickSwatch(value: string): void {
    this.changed.emit({ field: 'colorAcento', value });
  }

  protected useCustom(): void {
    this.pickSwatch(this.chosen().toUpperCase());
  }

  protected typeHex(text: string): void {
    const trimmed = text.trim();
    const value = !trimmed ? null : trimmed.startsWith('#') ? trimmed : `#${trimmed}`;
    this.changed.emit({ field: 'colorAcento', value });
  }
}
