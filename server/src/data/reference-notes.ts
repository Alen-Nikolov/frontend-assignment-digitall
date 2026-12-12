/** Fictional local reference data for the Solana sample briefing. */
export interface ReferenceNote {
  id: string;
  topic: string;
  keywords: string[];
  note: string;
  priority: string;
}

export const REFERENCE_NOTES: ReferenceNote[] = [
  {
    id: 'jobs',
    topic: 'Jobs',
    keywords: ['unemploy', 'youth', 'job', 'skill', 'employ'],
    note: 'Employers report skills gaps. Small apprenticeship pilots could connect young people with local businesses.',
    priority: 'Launch small apprenticeship pilots linking young people with local employers',
  },
  {
    id: 'transport',
    topic: 'Transport',
    keywords: ['transport', 'road', 'market', 'rural', 'route'],
    note: 'Seasonal road closures delay access to markets. Maintaining existing routes may be more feasible than building new ones.',
    priority: 'Maintain and make existing rural-to-market routes resilient to seasonal closures',
  },
  {
    id: 'flooding',
    topic: 'Flooding',
    keywords: ['flood', 'drain', 'storm', 'coastal', 'weather'],
    note: 'Drainage maintenance and early warnings could reduce disruption. Local delivery capacity is limited.',
    priority: 'Prioritise drainage maintenance and community early-warning for seasonal flooding',
  },
];

export const GENERIC_PRIORITIES = [
  'Clarify the two or three problems with the greatest impact on residents',
  'Focus on low-cost actions that local authorities can deliver within two years',
  'Set up a simple way to track progress and adjust course',
];
