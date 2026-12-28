import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AbstractControl, FormControl, ReactiveFormsModule } from '@angular/forms';
import { ButtonModule } from 'primeng/button';
import { InputTextModule } from 'primeng/inputtext';
import { MessageModule } from 'primeng/message';
import { Subscription } from 'rxjs';
import { MAP_UI } from '@core/constants/map.constants';
import { GeocodingService, PlaceResult } from '@core/services/geocoding.service';
import { GeoPoint, roundCoordinate } from '@core/utils/geo';
import { LocationMapComponent } from '@shared/components/location-map/location-map.component';

const ADDRESS_MAX_LENGTH = 500;
const GEOLOCATION_TIMEOUT_MS = 15000;

/** Map, address search and device location that write the latitude and longitude controls of the warehouse form. */
@Component({
  selector: 'app-warehouse-location',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ButtonModule, InputTextModule, LocationMapComponent, MessageModule, ReactiveFormsModule],
  template: `
    <div class="search">
      <label for="bodega-buscar-direccion">{{ ui.SEARCH_LABEL }}</label>
      <div class="search-row">
        <input id="bodega-buscar-direccion" pInputText type="search" autocomplete="off" maxlength="200" [formControl]="query"
          [placeholder]="ui.SEARCH_PLACEHOLDER" aria-describedby="bodega-buscar-ayuda" (keydown.enter)="search($event)" />
        <p-button type="button" [label]="ui.SEARCH" icon="pi pi-search" severity="secondary" [outlined]="true"
          [loading]="searching()" (onClick)="search()" />
      </div>
      <small id="bodega-buscar-ayuda" class="field-hint">{{ ui.SEARCH_HINT }}</small>
    </div>

    <div aria-live="polite">
      @if (searchFailed()) {
        <p-message severity="error" [text]="ui.SEARCH_FAILED" />
      } @else if (results(); as list) {
        @if (list.length) {
          <ul class="results" [attr.aria-label]="ui.RESULTS_LABEL">
            @for (place of list; track place.id) {
              <li><button type="button" (click)="choose(place)">{{ place.name }}</button></li>
            }
          </ul>
        } @else {
          <p-message severity="info" [text]="ui.NO_RESULTS" />
        }
      }
    </div>

    @if (offer(); as found) {
      <div class="offer" role="status">
        <p><strong>{{ ui.ADDRESS_FOUND }}</strong> {{ found }}</p>
        <div class="actions">
          <p-button type="button" [label]="offerLabel()" icon="pi pi-check" size="small" [outlined]="true" (onClick)="useAddress()" />
          <p-button type="button" [label]="ui.ADDRESS_KEEP" size="small" [text]="true" severity="secondary" (onClick)="dismissOffer()" />
        </div>
      </div>
    }

    <app-location-map [latitude]="lat()" [longitude]="lng()" [editable]="true" [label]="ui.EDIT_LABEL" (picked)="place($event)" />
    <small class="field-hint">{{ ui.HELP }}</small>
    <div class="actions">
      <p-button type="button" [label]="ui.CURRENT" icon="pi pi-map-marker" severity="secondary" [outlined]="true" size="small"
        [loading]="locating()" (onClick)="useDeviceLocation()" />
      <p-button type="button" [label]="ui.CENTER" icon="pi pi-bullseye" severity="secondary" [text]="true" size="small"
        (onClick)="markCenter()" />
    </div>
    @if (locationError()) {
      <p-message severity="warn" [text]="locationError()!" />
    }
    @if (clearedSaved()) {
      <p-message severity="warn" [text]="ui.CANNOT_CLEAR" />
    }
  `,
  styles: [`
    :host { display: flex; flex-direction: column; gap: 0.75rem; min-width: 0; }
    .search { display: flex; flex-direction: column; gap: var(--form-label-gap); }
    .search-row { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .search-row input { flex: 1 1 12rem; min-width: 0; }
    .results { margin: 0; padding: 0; list-style: none; border: 1px solid var(--p-content-border-color); border-radius: var(--p-content-border-radius); }
    .results li + li { border-top: 1px solid var(--p-content-border-color); }
    .results button { width: 100%; padding: 0.6rem 0.75rem; border: 0; background: transparent; color: var(--p-text-color); font: inherit; text-align: left; cursor: pointer; }
    .results button:hover { background: var(--p-content-hover-background); }
    .results button:focus-visible { outline: 2px solid var(--p-primary-color); outline-offset: -2px; }
    .offer p { margin: 0 0 0.5rem; overflow-wrap: anywhere; }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
  `],
})
export class WarehouseLocationComponent {
  readonly ui = MAP_UI;
  private readonly geocoding = inject(GeocodingService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly map = viewChild(LocationMapComponent);

  readonly latitude = input.required<FormControl<number | null>>();
  readonly longitude = input.required<FormControl<number | null>>();
  readonly address = input.required<FormControl<string>>();
  /** The warehouse already has coordinates stored: the API cannot remove them. */
  readonly saved = input(false);

  readonly query = new FormControl('', { nonNullable: true });
  readonly results = signal<PlaceResult[] | null>(null);
  readonly searching = signal(false);
  readonly searchFailed = signal(false);
  readonly locating = signal(false);
  readonly locationError = signal<string | null>(null);
  private readonly found = signal<string | null>(null);
  private searchRequest?: Subscription;

  private readonly revision = signal(0);
  readonly lat = computed(() => this.value(this.latitude()));
  readonly lng = computed(() => this.value(this.longitude()));
  readonly offer = computed(() => {
    const found = this.found();
    return found && found !== this.value(this.address()) ? found : null;
  });
  readonly offerLabel = computed(() => this.value(this.address())?.trim() ? this.ui.ADDRESS_REPLACE : this.ui.ADDRESS_FILL);
  readonly clearedSaved = computed(() => this.saved() && (this.lat() == null || this.lng() == null));

  constructor() {
    effect(onCleanup => {
      const subscription = new Subscription();
      for (const control of [this.latitude(), this.longitude(), this.address()] as AbstractControl[]) {
        subscription.add(control.valueChanges.subscribe(() => this.revision.update(n => n + 1)));
      }
      onCleanup(() => subscription.unsubscribe());
    });
  }

  search(event?: Event): void {
    // Enter must search, not submit the warehouse form.
    event?.preventDefault();
    const text = this.query.value.trim();
    if (!text) return;
    this.searchRequest?.unsubscribe();
    this.searching.set(true);
    this.searchFailed.set(false);
    this.results.set(null);
    this.searchRequest = this.geocoding.search(text).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: results => {
        this.results.set(results);
        this.searching.set(false);
      },
      error: () => {
        this.searchFailed.set(true);
        this.searching.set(false);
      },
    });
  }

  choose(place: PlaceResult): void {
    this.place(place);
    this.results.set(null);
    this.found.set(place.name.slice(0, ADDRESS_MAX_LENGTH));
  }

  place({ lat, lng }: GeoPoint): void {
    this.locationError.set(null);
    for (const [control, value] of [[this.latitude(), lat], [this.longitude(), lng]] as const) {
      control.setValue(value);
      control.markAsDirty();
      control.markAsTouched();
    }
  }

  useAddress(): void {
    const address = this.address();
    address.setValue(this.found() ?? address.value);
    address.markAsDirty();
    this.dismissOffer();
  }

  dismissOffer(): void {
    this.found.set(null);
  }

  markCenter(): void {
    const center = this.map()?.center();
    if (center) this.place(center);
  }

  useDeviceLocation(): void {
    this.locationError.set(null);
    if (!navigator.geolocation) {
      this.locationError.set(this.ui.GEO_UNSUPPORTED);
      return;
    }
    this.locating.set(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        if (this.destroyRef.destroyed) return;
        this.locating.set(false);
        this.place({ lat: roundCoordinate(coords.latitude), lng: roundCoordinate(coords.longitude) });
      },
      error => {
        this.locating.set(false);
        this.locationError.set(error.code === error.PERMISSION_DENIED ? this.ui.GEO_DENIED : this.ui.GEO_FAILED);
      },
      { enableHighAccuracy: true, timeout: GEOLOCATION_TIMEOUT_MS },
    );
  }

  private value<T>(control: FormControl<T>): T {
    this.revision();
    return control.value;
  }
}
