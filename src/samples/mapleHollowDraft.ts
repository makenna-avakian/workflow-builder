import type { DraftItem } from '../engine';
import { fieldItem, finish, ruleItem, stepItem, toStep } from './draftHelpers';

/**
 * Pre-written "AI draft" for the fictional Maple Hollow recycling ordinance.
 * Item order mimics how a model would stream: each step, then its fields and
 * rules. Confidence and uncertainty notes are intentionally varied.
 */
export const mapleHollowItems: DraftItem[] = [
  stepItem('mh-business', 'About your business', 'A few basics so we can tell whether the ordinance applies to you.', toStep('mh-service'), {
    clauses: ['s2a', 's3a'],
    confidence: 0.93,
    rationale: 'Coverage depends on waste volume and business type (§ 2(a), § 3(a)), so the workflow starts by collecting both.',
  }),
  fieldItem('mh-business', { id: 'mh-name', label: 'Business name', type: 'text', required: true }, {
    clauses: ['s3a'],
    confidence: 0.9,
    rationale: 'Every submission needs to identify the covered business.',
  }),
  fieldItem(
    'mh-business',
    {
      id: 'mh-type',
      label: 'What kind of business is it?',
      type: 'select',
      required: true,
      options: [
        { value: 'restaurant', label: 'Restaurant or café' },
        { value: 'grocery', label: 'Grocery store' },
        { value: 'caterer', label: 'Caterer' },
        { value: 'multifamily', label: 'Multifamily property (5+ units)' },
        { value: 'office', label: 'Office or retail' },
        { value: 'other', label: 'Something else' },
      ],
    },
    {
      clauses: ['s2b', 's2c'],
      confidence: 0.88,
      rationale: 'Multifamily properties are always covered (§ 2(b)) and food service establishments have extra duties (§ 2(c)).',
    },
  ),
  fieldItem(
    'mh-business',
    {
      id: 'mh-volume',
      label: 'About how many cubic yards of trash do you generate per week?',
      type: 'number',
      required: true,
      min: 0,
      helpText: 'A standard 2-yard dumpster emptied twice a week is 4 cubic yards.',
    },
    { clauses: ['s2a'], confidence: 0.95, rationale: '§ 2(a) sets the coverage threshold at four cubic yards per week.' },
  ),
  fieldItem('mh-business', { id: 'mh-employees', label: 'How many employees work on site?', type: 'number', required: true, min: 0 }, {
    clauses: ['s4b'],
    confidence: 0.9,
    rationale: 'Businesses with 50+ employees must designate a recycling coordinator (§ 4(b)).',
  }),
  ruleItem(
    'mh-business',
    {
      id: 'mh-r-under-threshold',
      label: 'Below the 4 cubic yard threshold',
      conditions: [
        { fieldId: 'mh-volume', operator: 'lt', value: 4 },
        { fieldId: 'mh-type', operator: 'notEquals', value: 'multifamily' },
      ],
      goTo: toStep('mh-voluntary'),
    },
    {
      clauses: ['s2a', 's3b'],
      confidence: 0.86,
      rationale: 'Non-multifamily businesses under 4 cubic yards are not covered but may enroll voluntarily (§ 3(b)).',
    },
  ),

  stepItem('mh-voluntary', 'Voluntary enrollment', 'You’re under the threshold, so this is optional.', toStep('mh-service'), {
    clauses: ['s3b'],
    confidence: 0.82,
    rationale: '§ 3(b) lets businesses that are not covered opt in.',
  }),
  fieldItem('mh-voluntary', { id: 'mh-enroll', label: 'Would you like to enroll voluntarily?', type: 'yesno', required: true }, {
    clauses: ['s3b'],
    confidence: 0.84,
    rationale: 'Enrollment is a choice, so a yes/no question fits.',
  }),
  ruleItem(
    'mh-voluntary',
    {
      id: 'mh-r-opt-out',
      label: 'Chose not to enroll',
      conditions: [{ fieldId: 'mh-enroll', operator: 'isFalse' }],
      goTo: finish('You’re not required to participate. Thanks for checking!'),
    },
    { clauses: ['s3a', 's3b'], confidence: 0.8, rationale: 'If they decline, nothing else in the ordinance applies to them.' },
  ),

  stepItem('mh-service', 'Recycling service', 'Tell us about your weekly recycling pickup.', toStep('mh-containers'), {
    clauses: ['s4a'],
    confidence: 0.94,
    rationale: '§ 4(a) requires weekly recycling service from a permitted hauler.',
  }),
  fieldItem('mh-service', { id: 'mh-hauler', label: 'Permitted hauler name', type: 'text', required: true }, {
    clauses: ['s4a', 's7b'],
    confidence: 0.92,
    rationale: 'The hauler must be permitted (§ 4(a)) and is reported annually (§ 7(b)).',
  }),
  fieldItem('mh-service', { id: 'mh-pickups', label: 'Recycling pickups per week', type: 'number', required: true, min: 1 }, {
    clauses: ['s4a'],
    confidence: 0.9,
    rationale: '“Not less than once per week” translates to a minimum of 1.',
  }),
  ruleItem(
    'mh-service',
    {
      id: 'mh-r-food',
      label: 'Food service establishments',
      match: 'any',
      conditions: [
        { fieldId: 'mh-type', operator: 'equals', value: 'restaurant' },
        { fieldId: 'mh-type', operator: 'equals', value: 'grocery' },
        { fieldId: 'mh-type', operator: 'equals', value: 'caterer' },
      ],
      goTo: toStep('mh-organics'),
    },
    { clauses: ['s5a', 's2c'], confidence: 0.9, rationale: 'Food service establishments must also separate organics (§ 5(a)).' },
  ),
  ruleItem(
    'mh-service',
    {
      id: 'mh-r-large',
      label: '50 or more employees',
      conditions: [{ fieldId: 'mh-employees', operator: 'gte', value: 50 }],
      goTo: toStep('mh-coordinator'),
    },
    { clauses: ['s4b'], confidence: 0.93, rationale: '§ 4(b): 50+ employees means designating a coordinator.' },
  ),

  stepItem('mh-organics', 'Organic waste', 'Food scraps and food-soiled paper need their own pickup.', toStep('mh-containers'), {
    clauses: ['s5a'],
    confidence: 0.9,
    rationale: 'Only food service establishments reach this step (§ 5(a)).',
  }),
  fieldItem(
    'mh-organics',
    { id: 'mh-gallons', label: 'About how many gallons of organic waste do you produce in a typical week?', type: 'number', min: 0 },
    {
      clauses: ['s5b'],
      confidence: 0.58,
      rationale: 'The de minimis exemption hinges on volume (§ 5(b)).',
      uncertainty:
        '“Generally produces less than 20 gallons” is ambiguous: a weekly average, a typical week, or a maximum? I asked for a typical week. Please confirm the intended measure.',
    },
  ),
  fieldItem(
    'mh-organics',
    {
      id: 'mh-deminimis',
      label: 'Would you like to request a de minimis exemption?',
      type: 'yesno',
      helpText: 'Only available if you produce less than 20 gallons of organic waste a week.',
    },
    { clauses: ['s5b'], confidence: 0.66, rationale: '§ 5(b) lets small producers request an exemption from § 5(a).' },
  ),
  fieldItem('mh-organics', { id: 'mh-organics-hauler', label: 'Organics hauler (if different from your recycling hauler)', type: 'text' }, {
    clauses: ['s5a', 's7b'],
    confidence: 0.74,
    rationale: 'Organics collection must be arranged and is part of the annual report.',
  }),
  ruleItem(
    'mh-organics',
    {
      id: 'mh-r-large-2',
      label: '50 or more employees',
      conditions: [{ fieldId: 'mh-employees', operator: 'gte', value: 50 }],
      goTo: toStep('mh-coordinator'),
    },
    { clauses: ['s4b'], confidence: 0.91, rationale: 'Large food businesses still need a coordinator after the organics step.' },
  ),

  stepItem('mh-coordinator', 'Recycling coordinator', 'Businesses with 50+ employees need an on-site coordinator.', toStep('mh-containers'), {
    clauses: ['s4b'],
    confidence: 0.91,
    rationale: '§ 4(b) requires naming a coordinator and sharing their contact info.',
  }),
  fieldItem('mh-coordinator', { id: 'mh-coord-name', label: 'Coordinator name', type: 'text', required: true }, {
    clauses: ['s4b'],
    confidence: 0.9,
    rationale: 'The City needs to know who the coordinator is.',
  }),
  fieldItem('mh-coordinator', { id: 'mh-coord-contact', label: 'Coordinator email or phone', type: 'text', required: true }, {
    clauses: ['s4b'],
    confidence: 0.87,
    rationale: '“Contact information” is required by § 4(b).',
  }),

  stepItem('mh-containers', 'Container space', 'Quick check on room for bins.', toStep('mh-report'), {
    clauses: ['s6a'],
    confidence: 0.72,
    rationale: 'Asking about space lets people who qualify for a waiver find it (§ 6(a)).',
  }),
  fieldItem(
    'mh-containers',
    { id: 'mh-space', label: 'Do you have adequate space for recycling and organics containers?', type: 'yesno', required: true },
    {
      clauses: ['s6a'],
      confidence: 0.52,
      rationale: 'The waiver applies when a business “lacks adequate space”.',
      uncertainty:
        'The ordinance never defines “adequate space.” A yes/no question lets people self-assess, but you may want measurable criteria (for example, square footage) instead.',
    },
  ),
  ruleItem(
    'mh-containers',
    {
      id: 'mh-r-waiver',
      label: 'Not enough space',
      conditions: [{ fieldId: 'mh-space', operator: 'isFalse' }],
      goTo: toStep('mh-waiver'),
    },
    { clauses: ['s6a'], confidence: 0.7, rationale: 'Businesses without room can apply for a space-constraint waiver.' },
  ),

  stepItem('mh-waiver', 'Space-constraint waiver', 'Describe the limitation and how you’ll document it.', toStep('mh-report'), {
    clauses: ['s6a', 's6b'],
    confidence: 0.8,
    rationale: '§ 6(b) lists what a waiver application must include.',
  }),
  fieldItem('mh-waiver', { id: 'mh-waiver-desc', label: 'Describe the space limitation', type: 'text', required: true }, {
    clauses: ['s6b'],
    confidence: 0.88,
    rationale: 'A description is explicitly required.',
  }),
  fieldItem(
    'mh-waiver',
    {
      id: 'mh-waiver-evidence',
      label: 'What will you attach?',
      type: 'select',
      required: true,
      options: [
        { value: 'photos', label: 'Photographs' },
        { value: 'site-plan', label: 'A site plan' },
        { value: 'both', label: 'Both' },
      ],
    },
    { clauses: ['s6b'], confidence: 0.76, rationale: '§ 6(b) accepts photographs or a site plan.' },
  ),

  stepItem('mh-report', 'Annual compliance report', 'Last step! When will you file your report?', finish('All set! Your compliance packet is ready.'), {
    clauses: ['s7a', 's7b'],
    confidence: 0.87,
    rationale: 'Covered businesses report annually by March 1 (§ 7(a)).',
  }),
  fieldItem(
    'mh-report',
    { id: 'mh-report-date', label: 'Planned report submission date', type: 'date', required: true, helpText: 'Reports are due by March 1.' },
    { clauses: ['s7a'], confidence: 0.8, rationale: 'Captures the reporting commitment from § 7(a).' },
  ),

  stepItem('mh-enforcement', 'Acknowledge enforcement terms', 'Understand what happens if requirements aren’t met.', finish('Thanks for acknowledging.'), {
    clauses: ['s8a', 's8b'],
    confidence: 0.41,
    rationale: 'Included in case you want applicants to acknowledge penalties.',
    uncertainty:
      'Enforcement clauses describe what the City does, not what applicants answer. Nothing links to this step yet, so it will show up as unreachable if accepted. Likely safe to reject.',
  }),
  fieldItem(
    'mh-enforcement',
    { id: 'mh-ack', label: 'I understand violations may lead to fines of up to $250 per month', type: 'yesno' },
    { clauses: ['s8b'], confidence: 0.45, rationale: 'Mirrors the penalty in § 8(b).', uncertainty: 'Only useful if you keep the enforcement step.' },
  ),
];
