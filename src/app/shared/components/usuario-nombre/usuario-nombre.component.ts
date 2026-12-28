// Uso: <app-usuario-nombre [id]="row.creadoPor" />; con [detail]="true" explica que no hay autor.
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, untracked } from '@angular/core';
import { SkeletonModule } from 'primeng/skeleton';
import { AUTHOR_UI } from '@core/constants';
import { UsuarioNombreService } from '@core/services/usuario-nombre.service';

@Component({
  selector: 'app-usuario-nombre',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [SkeletonModule],
  template: `
    @if (!author()) {
      {{ detail() ? ui.NONE : ui.EMPTY }}
    } @else if (name() === undefined) {
      <p-skeleton width="6rem" height="1rem" />
      <span class="sr-only">{{ ui.LOADING }}</span>
    } @else {
      {{ name() ?? ui.UNAVAILABLE }}
    }
  `,
  styles: `:host { display: inline-block; max-width: 14rem; overflow-wrap: break-word; vertical-align: bottom; }`,
})
export class UsuarioNombreComponent {
  private readonly users = inject(UsuarioNombreService);

  readonly id = input.required<number | null | undefined>();
  readonly detail = input(false);

  protected readonly ui = AUTHOR_UI;
  protected readonly author = computed(() => {
    const id = this.id();
    return id != null && id > 0 ? id : null;
  });
  protected readonly name = computed(() => this.users.nameOf(this.author()!));

  constructor() {
    effect(() => {
      const id = this.author();
      if (id !== null) untracked(() => this.users.ensure([id]));
    });
  }
}
