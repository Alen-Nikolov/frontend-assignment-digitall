import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';
import { TextFieldModule } from '@angular/cdk/text-field';
import { StepHeader, type StepState } from '../shared/step-header';
import type { Priority } from '../core/models';
import { MAX_PRIORITIES, WorkflowStore } from '../state/workflow.store';

@Component({
  selector: 'app-priorities-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule, MatCardModule, MatFormFieldModule, MatIconModule, MatInputModule,
    MatTooltipModule, TextFieldModule, ReactiveFormsModule, StepHeader,
  ],
  template: `
    <mat-card appearance="outlined" class="step" id="section-priorities" aria-labelledby="priorities-title">
      <app-step-header [index]="2" title="Review priorities" headingId="priorities-title" [state]="state()" />
      <div class="step-body">
        <p class="muted">Edit, reorder, add or remove priorities. The recommendations will be based on this list.</p>

        <ol class="priorities">
          @for (p of store.priorities(); track p.id; let i = $index; let first = $first; let last = $last) {
            <li>
              <span class="num" aria-hidden="true">{{ i + 1 }}</span>
              <mat-form-field appearance="outline" subscriptSizing="dynamic">
                <mat-label>Priority {{ i + 1 }}</mat-label>
                <textarea
                  matInput
                  cdkTextareaAutosize
                  cdkAutosizeMinRows="1"
                  [formControl]="controlFor(p)"
                  [errorStateMatcher]="matcher"
                ></textarea>
                <mat-error>Field cannot be empty. Fill it in or remove it</mat-error>
              </mat-form-field>
              <div class="row-actions">
                <button mat-icon-button type="button" (click)="store.movePriority(p.id, -1)" [disabled]="first"
                  [attr.aria-label]="'Move priority ' + (i + 1) + ' up'" matTooltip="Move up">
                  <mat-icon>arrow_upward</mat-icon>
                </button>
                <button mat-icon-button type="button" (click)="store.movePriority(p.id, 1)" [disabled]="last"
                  [attr.aria-label]="'Move priority ' + (i + 1) + ' down'" matTooltip="Move down">
                  <mat-icon>arrow_downward</mat-icon>
                </button>
                <button mat-icon-button type="button" (click)="store.removePriority(p.id)"
                  [attr.aria-label]="'Remove priority ' + (i + 1)" matTooltip="Remove">
                  <mat-icon>delete</mat-icon>
                </button>
              </div>
            </li>
          }
        </ol>

        @if (store.priorities().length === 0) {
          <p class="hint error" role="alert">Add at least one priority to continue.</p>
        } @else if (!store.prioritiesValid()) {
          <p class="hint error" role="alert">Fill in or remove empty priorities to continue.</p>
        }

        <div class="actions">
          <button mat-stroked-button type="button" (click)="store.addPriority()" [disabled]="store.priorities().length >= max">
            <mat-icon>add</mat-icon> Add priority
          </button>
          <button mat-flat-button type="button" (click)="store.approvePriorities()" [disabled]="!store.prioritiesValid()">
            {{ store.turns().length ? 'Continue' : 'Approve & generate' }}
          </button>
        </div>
      </div>
    </mat-card>
  `,
})
export class PrioritiesStep {
  protected readonly store = inject(WorkflowStore);
  protected readonly max = MAX_PRIORITIES;

  private readonly destroyRef = inject(DestroyRef);

  /**
   * Material only re-evaluates a field's error state when the input is bound to a form control,
   * so each priority gets a FormControl (keyed by id). The store stays the source of truth: the
   * control's value is pushed into it on every change.
   */
  private readonly controls = new Map<string, FormControl<string>>();

  /** Show the error whenever the field is invalid, not only after it was touched. */
  protected readonly matcher: ErrorStateMatcher = { isErrorState: (control) => !!control?.invalid };

  protected controlFor(priority: Priority): FormControl<string> {
    let control = this.controls.get(priority.id);
    if (!control) {
      control = new FormControl(priority.text, {
        nonNullable: true,
        validators: (c) => (c.value.trim() ? null : { required: true }),
      });
      control.valueChanges
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe((text) => this.store.updatePriority(priority.id, text));
      this.controls.set(priority.id, control);
    }
    return control;
  }
  protected readonly state = computed<StepState>(() => (this.store.turns().length > 0 ? 'done' : 'active'));
}
