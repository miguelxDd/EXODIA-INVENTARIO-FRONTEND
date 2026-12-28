import { registerLocaleData } from '@angular/common';
import localeEsSv from '@angular/common/locales/es-SV';
import { ApplicationConfig, LOCALE_ID, provideZoneChangeDetection } from '@angular/core';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import { provideClientHydration } from '@angular/platform-browser';
import { providePrimeNG } from 'primeng/config';
import { routes } from './app.routes';
import { authInterceptor, correlationInterceptor, errorInterceptor } from '@core/interceptors';
import { provideScanResolvers } from '@core/services';
import { PRIMENG_PASS_THROUGH, PRIMENG_TRANSLATION } from '@core/constants';
import ExodiaPreset from './theme/exodia-preset';

registerLocaleData(localeEsSv);

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    { provide: LOCALE_ID, useValue: 'es-SV' },
    provideRouter(routes),
    ...provideScanResolvers(),
    provideClientHydration(),
    provideAnimationsAsync(),
    provideHttpClient(
      withFetch(),
      withInterceptors([correlationInterceptor, authInterceptor, errorInterceptor]),
    ),
    providePrimeNG({
      ripple: true,
      translation: PRIMENG_TRANSLATION,
      pt: PRIMENG_PASS_THROUGH,
      theme: {
        preset: ExodiaPreset,
        options: {
          darkModeSelector: '.app-dark',
          cssLayer: false
        }
      }
    })
  ]
};
