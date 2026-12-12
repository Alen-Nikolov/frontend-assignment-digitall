import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSnackBar } from '@angular/material/snack-bar';
import { MarkdownView } from '../shared/markdown-view';
import { StepHeader, type StepState } from '../shared/step-header';
import { WorkflowStore, type Turn } from '../state/workflow.store';

@Component({
  selector: 'app-recommendations-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule, MatCardModule, MatFormFieldModule, MatIconModule, MatInputModule,
    MatProgressSpinnerModule, MarkdownView, StepHeader,
  ],
  template: `
    <mat-card appearance="outlined" class="step" id="section-recommendations" aria-labelledby="recs-title">
      <app-step-header [index]="3" title="Recommendations" headingId="recs-title" [state]="state()" />
      <div class="step-body">
        @for (turn of store.turns(); track turn.id) {
          @if (turn.showPrompt) {
            <p class="question"><span class="sr-only">You asked: </span>{{ turn.prompt }}</p>
          }
          <article class="answer" [attr.aria-busy]="turn.status === 'streaming'">
            @if (turn.response) {
              <app-markdown-view [source]="turn.response" />
            } @else if (turn.status === 'streaming') {
              <p class="muted waiting">
                <mat-progress-spinner mode="indeterminate" diameter="18" aria-label="Waiting" />
                Waiting for the first words…
              </p>
            }

            @if (turn.status === 'streaming') {
              <div class="answer-actions">
                <button mat-stroked-button type="button" (click)="store.stop()">
                  <mat-icon>stop</mat-icon> Stop
                </button>
              </div>
            } @else {
              @if (turn.status === 'stopped') {
                <p class="notice">Stopped. {{ turn.response ? 'Partial response shown.' : 'No text was received.' }}</p>
              }
              @if (turn.status === 'failed' || turn.status === 'interrupted') {
                <div class="alert" role="alert">
                  <mat-icon aria-hidden="true">error</mat-icon>
                  <span>
                    <strong>{{ turn.status === 'failed' ? 'Something went wrong.' : 'Connection lost.' }}</strong>
                    {{ turn.error?.message }}
                    @if (turn.response) { A partial response is shown above. }
                  </span>
                </div>
              }
              <div class="answer-actions">
                @if (turn.response) {
                  <button mat-stroked-button type="button" (click)="copy(turn)">
                    <mat-icon>content_copy</mat-icon> Copy
                  </button>
                }
                @if (turn.id === store.lastTurn()?.id && (turn.status !== 'failed' || turn.error?.retryable !== false)) {
                  <button mat-stroked-button type="button" (click)="store.retryLast()">
                    <mat-icon>refresh</mat-icon> {{ turn.status === 'done' ? 'Regenerate' : 'Retry' }}
                  </button>
                }
              </div>
            }
          </article>
        }

        <p class="sr-only" role="status">
          @if (store.isStreaming()) { Generating recommendations }
          @else if (store.lastTurn()?.status === 'done') { Recommendations ready }
        </p>

        <form (submit)="$event.preventDefault(); ask(question)">
          <div class="followup-row">
            <mat-form-field appearance="outline" subscriptSizing="dynamic">
              <mat-label>Ask a follow-up</mat-label>
              <textarea
                matInput
                #question
                rows="2"
                [disabled]="!store.canAskFollowUp()"
                (keydown.control.enter)="ask(question)"
                (keydown.meta.enter)="ask(question)"
                placeholder="e.g. Which of these can start in the first six months?"
              ></textarea>
              <mat-hint>Ctrl+Enter to send</mat-hint>
            </mat-form-field>
            <button mat-flat-button type="submit" [disabled]="!store.canAskFollowUp() || !question.value.trim()">
              <mat-icon>send</mat-icon> Send
            </button>
          </div>
          @if (!store.canAskFollowUp() && store.lastTurn()?.status !== 'streaming') {
            <p class="hint">Retry the last response to continue the conversation.</p>
          }
        </form>

        <div class="actions">
          <button mat-button type="button" (click)="store.reset()">Start over</button>
        </div>
      </div>
    </mat-card>
  `,
  styles: `.waiting { display: flex; align-items: center; gap: 0.5rem; }`,
})
export class RecommendationsStep {
  protected readonly store = inject(WorkflowStore);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly state = computed<StepState>(() => {
    const s = this.store.lastTurn()?.status;
    return s === 'done' || s === 'stopped' ? 'done' : 'active';
  });

  protected async ask(field: HTMLTextAreaElement): Promise<void> {
    const text = field.value;
    if (!text.trim() || !this.store.canAskFollowUp()) return;
    field.value = '';
    await this.store.askFollowUp(text);
  }

  protected async copy(turn: Turn): Promise<void> {
    try {
      await navigator.clipboard.writeText(turn.response);
      this.snackBar.open('Copied to clipboard', undefined, { duration: 3000 });
    } catch {
      this.snackBar.open('Copy failed. Select the text and copy manually.', 'OK', { duration: 5000 });
    }
  }
}
