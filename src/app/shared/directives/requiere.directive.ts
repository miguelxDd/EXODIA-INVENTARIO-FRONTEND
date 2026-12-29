import {
  DestroyRef, Directive, ElementRef, TemplateRef, ViewContainerRef,
  afterRenderEffect, computed, effect, inject, input, untracked,
} from '@angular/core';
import { Tooltip } from 'primeng/tooltip';
import { ACCIONES } from '@core/constants/acciones.generated';
import { HTTP_ERROR_MESSAGES } from '@core/constants/ui.constants';
import { type Permiso, SessionService } from '@core/services/session.service';

type Required = Permiso | readonly Permiso[];

const BLOCKED_CLASS = 'requiere-bloqueado';

/** `*appRequiere="'servicio.recurso.accion'; else other"` renders only with the permission (any of a list). */
@Directive({ selector: '[appRequiere]' })
export class RequiereDirective {
  private readonly session = inject(SessionService);
  private readonly template = inject<TemplateRef<unknown>>(TemplateRef);
  private readonly view = inject(ViewContainerRef);
  private shown: TemplateRef<unknown> | null = null;

  readonly appRequiere = input.required<Required>();
  readonly appRequiereElse = input<TemplateRef<unknown>>();

  constructor() {
    effect(() => {
      const next = this.session.canAny(...[this.appRequiere()].flat())
        ? this.template
        : this.appRequiereElse() ?? null;
      untracked(() => this.render(next));
    });
  }

  private render(template: TemplateRef<unknown> | null): void {
    if (template === this.shown) return;
    this.view.clear();
    if (template) this.view.createEmbeddedView(template);
    this.shown = template;
  }
}

/**
 * Leaves the button visible and focusable but inert, and says which permission is missing.
 * It owns the tooltip of the element: give the everyday one in `requiereAyuda`, not in `pTooltip`.
 */
@Directive({ selector: '[appRequiereDeshabilitar]', hostDirectives: [Tooltip] })
export class RequiereDeshabilitarDirective {
  private readonly session = inject(SessionService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly tooltip = inject(Tooltip, { self: true });

  readonly appRequiereDeshabilitar = input.required<Required>();
  readonly requiereAyuda = input<string>();
  /** A reason beyond permissions that also leaves the button inert. */
  readonly requiereBloqueo = input<string | null>(null);

  /** Null while the permission is there. */
  private readonly reason = computed(() => {
    const required = [this.appRequiereDeshabilitar()].flat();
    if (this.session.canAny(...required)) return this.requiereBloqueo();
    const action = required[0];
    return action in ACCIONES
      ? HTTP_ERROR_MESSAGES.PERMISSION(ACCIONES[action as keyof typeof ACCIONES].nombre, this.session.companyName())
      : HTTP_ERROR_MESSAGES.NOT_ALLOWED(this.session.companyName());
  });

  private readonly block = (event: Event) => {
    if (!this.reason()) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  };

  constructor() {
    this.tooltip.setOption({ tooltipEvent: 'both', tooltipPosition: 'top' });
    // Capture runs before the handlers of the button, of p-button and of routerLink.
    this.host.addEventListener('click', this.block, true);
    inject(DestroyRef).onDestroy(() => this.host.removeEventListener('click', this.block, true));
    effect(() => this.tooltip.setOption({ tooltipLabel: this.reason() ?? this.requiereAyuda() ?? null }));
    afterRenderEffect(() => this.mark(this.reason()));
  }

  private mark(reason: string | null): void {
    const target = this.host.matches('button, a') ? this.host : this.host.querySelector('button, a') ?? this.host;
    this.host.classList.toggle(BLOCKED_CLASS, !!reason);
    if (reason) {
      target.setAttribute('aria-disabled', 'true');
      target.setAttribute('aria-description', reason);
    } else {
      target.removeAttribute('aria-disabled');
      target.removeAttribute('aria-description');
    }
  }
}
