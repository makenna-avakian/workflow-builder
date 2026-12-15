import type { Workflow } from '../engine';

/**
 * A small hand-built workflow so the builder isn't empty on first visit.
 * Fictional: a sidewalk café seating permit in the City of Maple Hollow.
 */
export const starterWorkflow: Workflow = {
  schemaVersion: 1,
  id: 'starter-cafe-seating',
  name: 'Sidewalk café seating permit',
  description: 'A tiny example with a few branches. Poke at it, break it, watch the checks react.',
  startStepId: 'cafe',
  steps: [
    {
      id: 'cafe',
      title: 'Your café',
      description: 'The basics about your business.',
      fields: [
        { id: 'cafe-name', label: 'Café name', type: 'text', required: true },
        { id: 'seats', label: 'How many outdoor seats?', type: 'number', required: true, min: 1, max: 80 },
        { id: 'alcohol', label: 'Will you serve alcohol outdoors?', type: 'yesno', required: true },
        { id: 'employees', label: 'Number of employees', type: 'number', required: true, min: 0 },
      ],
      rules: [
        {
          id: 'r-alcohol',
          label: 'Serves alcohol',
          when: { match: 'all', conditions: [{ id: 'c-alcohol', fieldId: 'alcohol', operator: 'isTrue' }] },
          goTo: { kind: 'step', stepId: 'liquor' },
        },
        {
          id: 'r-large',
          label: '50+ employees',
          when: { match: 'all', conditions: [{ id: 'c-large', fieldId: 'employees', operator: 'gte', value: 50 }] },
          goTo: { kind: 'step', stepId: 'access' },
        },
      ],
      defaultNext: { kind: 'step', stepId: 'layout' },
    },
    {
      id: 'liquor',
      title: 'Liquor license',
      fields: [{ id: 'liquor-no', label: 'Liquor license number', type: 'text', required: true }],
      rules: [
        {
          id: 'r-large-2',
          label: '50+ employees',
          when: { match: 'all', conditions: [{ id: 'c-large-2', fieldId: 'employees', operator: 'gte', value: 50 }] },
          goTo: { kind: 'step', stepId: 'access' },
        },
      ],
      defaultNext: { kind: 'step', stepId: 'layout' },
    },
    {
      id: 'access',
      title: 'Accessibility plan',
      description: 'Larger employers share how the seating keeps the sidewalk passable.',
      fields: [
        {
          id: 'path-width',
          label: 'Clear walking path width (inches)',
          type: 'number',
          required: true,
          min: 0,
          helpText: 'Measure from the edge of your seating to the curb.',
        },
      ],
      rules: [],
      defaultNext: { kind: 'step', stepId: 'layout' },
    },
    {
      id: 'layout',
      title: 'Sidewalk & schedule',
      fields: [
        { id: 'sidewalk-width', label: 'Sidewalk width (feet)', type: 'number', required: true, min: 0 },
        {
          id: 'season',
          label: 'Seating season',
          type: 'select',
          required: true,
          options: [
            { value: 'year-round', label: 'Year-round' },
            { value: 'summer', label: 'May to September' },
          ],
        },
        { id: 'start-date', label: 'First day of outdoor seating', type: 'date', required: true },
      ],
      rules: [
        {
          id: 'r-narrow',
          label: 'Sidewalk too narrow',
          when: { match: 'all', conditions: [{ id: 'c-narrow', fieldId: 'sidewalk-width', operator: 'lt', value: 6 }] },
          goTo: { kind: 'end', outcome: 'Sorry, sidewalks narrower than 6 feet can’t host seating. Maybe a parklet?' },
        },
      ],
      defaultNext: { kind: 'end', outcome: 'Application complete! Grab a coffee, you earned it.' },
    },
  ],
};
