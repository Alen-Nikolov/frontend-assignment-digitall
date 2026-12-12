import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { StepHeader, type StepState } from '../shared/step-header';
import { WorkflowStore } from '../state/workflow.store';

@Component({
  selector: 'app-briefing-step',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule, MatCardModule, MatFormFieldModule, MatIconModule, MatInputModule,
    MatProgressBarModule, MatProgressSpinnerModule, StepHeader,
  ],
  template: `
    <mat-card appearance="outlined" class="step" id="section-briefing" aria-labelledby="briefing-title">
      <app-step-header [index]="1" title="Enter a briefing" headingId="briefing-title" [state]="state()" />
      <div class="step-body">
        <p class="muted">Describe the country or region, its challenges and constraints.</p>

        <mat-form-field appearance="outline" class="full" subscriptSizing="dynamic">
          <mat-label>Briefing</mat-label>
          <textarea
            matInput
            rows="7"
            [value]="store.briefing()"
            (input)="store.setBriefing($any($event.target).value)"
            [disabled]="store.isAnalyzing()"
            placeholder="e.g. Solana is a fictional coastal region with…"
          ></textarea>
          @if (store.briefingChanged()) {
            <mat-hint>Changing the briefing means re-analysing it. Priorities and recommendations will be replaced.</mat-hint>
          }
        </mat-form-field>

        @if (store.analysisStatus() === 'failed' || store.analysisStatus() === 'interrupted') {
          <div class="alert" role="alert">
            <mat-icon aria-hidden="true">error</mat-icon>
            <span>
              <strong>{{ store.analysisStatus() === 'failed' ? 'Analysis failed.' : 'Analysis was interrupted.' }}</strong>
              {{ store.analysisError()?.message ?? 'The connection closed before the analysis finished.' }}
            </span>
          </div>
        }

        @if (store.isAnalyzing()) {
          <mat-progress-bar mode="indeterminate" aria-label="Analysing briefing" class="bar" />
        }
        @if (store.analysisSteps().length) {
          <ol class="progress" aria-label="Analysis progress">
            @for (s of store.analysisSteps(); track s.id) {
              <li>
                @if (s.done) {
                  <mat-icon aria-hidden="true">check_circle</mat-icon>
                } @else {
                  <mat-progress-spinner mode="indeterminate" diameter="22" aria-label="In progress" />
                }
                <span>
                  {{ s.label }}
                  @if (s.summary) { <span class="muted"> — {{ s.summary }}</span> }
                </span>
              </li>
            }
          </ol>
        }
        <p class="sr-only" role="status">
          @if (store.isAnalyzing()) { Analysing briefing }
        </p>

        <div class="actions">
          <button mat-button class="spacer" type="button" (click)="store.loadExample()" [disabled]="store.isAnalyzing()">
            <mat-icon>auto_fix_high</mat-icon> Load example
          </button>
          @if (store.isAnalyzing()) {
            <button mat-stroked-button type="button" (click)="store.cancelAnalysis()">Cancel</button>
          } @else {
            <button mat-flat-button type="button" (click)="store.submitBriefing()" [disabled]="!store.briefingValid()">
              @if (store.analysisStatus() === 'failed' || store.analysisStatus() === 'interrupted') { Retry analysis }
              @else if (store.hasAnalysis() && !store.briefingChanged()) { Continue }
              @else if (store.briefingChanged()) { Re-analyse briefing }
              @else { Analyse briefing }
            </button>
          }
        </div>
      </div>
    </mat-card>
  `,
  styles: `.bar { margin-top: 1rem; }`,
})
export class BriefingStep {
  protected readonly store = inject(WorkflowStore);
  protected readonly state = computed<StepState>(() => (this.store.hasAnalysis() ? 'done' : 'active'));
}
