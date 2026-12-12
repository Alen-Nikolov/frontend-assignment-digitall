import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

export type StepState = 'active' | 'done' | 'locked';

@Component({
  selector: 'app-step-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [MatIconModule],
  styles: `
    :host { display: flex; align-items: center; gap: 0.75rem; padding: 1.25rem 1.25rem 0.75rem; }
    .badge {
      display: grid; place-items: center; width: 2rem; height: 2rem; border-radius: 50%; flex: none;
      background: var(--mat-sys-primary); color: var(--mat-sys-on-primary); font-weight: 500;
    }
    .badge.locked { background: var(--mat-sys-surface-container-highest); color: var(--mat-sys-on-surface-variant); }
    h2 { font: var(--mat-sys-title-large); margin: 0; flex: 1; }
  `,
  template: `
    <span class="badge" [class.locked]="state() === 'locked'" aria-hidden="true">
      @switch (state()) {
        @case ('done') { <mat-icon>check</mat-icon> }
        @case ('locked') { <mat-icon>lock</mat-icon> }
        @default { {{ index() }} }
      }
    </span>
    <h2 [id]="headingId()" class="step-title" tabindex="-1">
      {{ title() }}
      @if (state() === 'locked') { <span class="sr-only">(locked)</span> }
      @else if (state() === 'done') { <span class="sr-only">(done)</span> }
    </h2>
  `,
})
export class StepHeader {
  readonly index = input.required<number>();
  readonly title = input.required<string>();
  readonly headingId = input.required<string>();
  readonly state = input.required<StepState>();
}
