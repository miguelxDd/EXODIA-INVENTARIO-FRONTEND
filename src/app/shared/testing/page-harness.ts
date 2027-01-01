import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Type, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { SessionService } from '@core/services/session.service';

export interface PageOptions {
  params?: Record<string, string>;
  query?: Record<string, string>;
  /** Actions the session does not have. */
  denied?: readonly string[];
  userId?: number;
  /** The system administrator exempt from a second signature. */
  exempt?: boolean;
}

export interface Page<T> {
  fixture: ComponentFixture<T>;
  component: T;
  http: HttpTestingController;
  text(): string;
  settle(): Promise<TestRequest[]>;
}

/** Mounts a page with its real template; every GET is answered by the longest matching url fragment. */
export async function mountPage<T>(component: Type<T>, answers: Record<string, unknown>, options: PageOptions = {}): Promise<Page<T>> {
  const denied = new Set(options.denied);
  const can = (action: string) => !denied.has(action);
  TestBed.configureTestingModule({
    imports: [component],
    providers: [
      provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
      { provide: ActivatedRoute, useValue: { snapshot: {
        paramMap: convertToParamMap(options.params ?? {}), queryParamMap: convertToParamMap(options.query ?? {}),
      } } },
      { provide: SessionService, useValue: {
        can, canAny: (...actions: string[]) => actions.some(can), userId: signal(options.userId ?? 1), sessionKey: signal('t'),
        sinSegundaFirma: signal(options.exempt ?? false),
        companyName: signal('Empresa'), permissionsRevision: signal(0), actions: signal(new Set()), branchId: signal(null),
      } },
    ],
  });
  const fixture = TestBed.createComponent(component);
  const http = TestBed.inject(HttpTestingController);
  const settle = async (): Promise<TestRequest[]> => {
    const writes: TestRequest[] = [];
    for (let round = 0; round < 6; round++) {
      fixture.detectChanges();
      await new Promise(resolve => setTimeout(resolve));
      for (const request of http.match(() => true)) {
        if (request.cancelled) continue;
        if (request.request.method !== 'GET') {
          writes.push(request);
          continue;
        }
        const key = Object.keys(answers).filter(k => request.request.url.includes(k)).sort((a, b) => b.length - a.length)[0];
        if (key === undefined) throw new Error(`Sin respuesta simulada para ${request.request.url}`);
        request.flush({ exito: true, datos: answers[key] });
      }
    }
    fixture.detectChanges();
    return writes;
  };
  await settle();
  return { fixture, component: fixture.componentInstance, http, settle, text: () => (fixture.nativeElement as HTMLElement).textContent ?? '' };
}

export const pageOf = <T>(contenido: T[]) => ({ contenido, pagina: 0, tamano: 20, total: contenido.length });
