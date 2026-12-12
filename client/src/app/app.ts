import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  effect,
  inject,
  untracked,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { BriefingStep } from './features/briefing-step';
import { PrioritiesStep } from './features/priorities-step';
import { RecommendationsStep } from './features/recommendations-step';
import { WorkflowStore, type WorkflowStep } from './state/workflow.store';

/** One step is visible at a time; the stepper only unlocks steps the user has reached. */
@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [BriefingStep, PrioritiesStep, RecommendationsStep, MatButtonModule, MatIconModule],
  styles: `
    .stepper { list-style: none; display: flex; gap: 0; padding: 0; margin: 0.75rem 0 0; }
    .stepper li { flex: 1; min-width: 0; }
    .stepper li + li { margin-left: -1px; }
    .stepper button {
      width: 100%; height: 52px; border-radius: 0; --mat-button-outlined-container-shape: 0;
      background: var(--mat-sys-surface); position: relative;
    }
    .stepper button.current {
      background: var(--mat-sys-secondary-container); font-weight: 500; z-index: 1;
      box-shadow: inset 0 -3px 0 var(--mat-sys-primary);
    }
    .tab { display: inline-flex; align-items: center; justify-content: center; gap: 0.5rem; line-height: 1; }
    .badge {
      display: inline-flex; align-items: center; justify-content: center; width: 1.5rem; height: 1.5rem;
      border-radius: 50%; background: var(--mat-sys-surface-container-highest); font-size: 0.8rem; flex: none;
    }
    .current .badge { background: var(--mat-sys-primary); color: var(--mat-sys-on-primary); }
    .badge mat-icon { font-size: 1rem; width: 1rem; height: 1rem; line-height: 1rem; margin: 0; }
    @media (max-width: 600px) {
      .step-label { display: none; }
      .current .step-label { display: inline; }
      .stepper li:has(.current) { flex: 3; }
    }
  `,
  template: `
    <a class="skip" href="#main">Skip to content</a>
    <header class="page-header">
      <h1>Regional analysis assistant</h1>
      <nav aria-label="Progress">
        <ol class="stepper">
          @for (s of steps; track s.id; let i = $index) {
            <li>
              <button
                mat-stroked-button
                type="button"
                [class.current]="store.step() === s.id"
                [attr.aria-current]="store.step() === s.id ? 'step' : null"
                [disabled]="!reachable(s.id)"
                (click)="store.goTo(s.id)"
              >
                <span class="tab">
                  <span class="badge" aria-hidden="true">
                    @if (done(s.id)) { <mat-icon>check</mat-icon> } @else { {{ i + 1 }} }
                  </span>
                  <span class="step-label">{{ s.label }}</span>
                </span>
              </button>
            </li>
          }
        </ol>
      </nav>
    </header>

    <main id="main" class="page">
      @switch (store.step()) {
        @case ('briefing') { <app-briefing-step /> }
        @case ('priorities') { <app-priorities-step /> }
        @case ('recommendations') { <app-recommendations-step /> }
      }
    </main>
  `,
})
export class App {
  protected readonly store = inject(WorkflowStore);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly steps: { id: WorkflowStep; label: string }[] = [
    { id: 'briefing', label: 'Briefing' },
    { id: 'priorities', label: 'Priorities' },
    { id: 'recommendations', label: 'Recommendations' },
  ];

  constructor() {
    inject(DestroyRef).onDestroy(() => this.store.destroy());

    // Move focus to the new step's heading so keyboard and screen-reader users land in the right place.
    let first = true;
    effect(() => {
      this.store.scrollRequest();
      if (first) {
        first = false;
        return;
      }
      untracked(() =>
        setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('.step-title')?.focus()),
      );
    });
  }

  protected reachable(step: WorkflowStep): boolean {
    const order: WorkflowStep[] = ['briefing', 'priorities', 'recommendations'];
    return order.indexOf(step) <= order.indexOf(this.store.maxStep());
  }

  protected done(step: WorkflowStep): boolean {
    if (step === 'briefing') return this.store.hasAnalysis();
    if (step === 'priorities') return this.store.turns().length > 0;
    return false;
  }
}
