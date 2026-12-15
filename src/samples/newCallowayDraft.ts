import type { DraftItem } from '../engine';
import { fieldItem, finish, ruleItem, stepItem, toStep } from './draftHelpers';

const DONE = 'Renewal ready to submit. Nice work!';

/** Pre-written "AI draft" for the fictional New Calloway license renewal rule. */
export const newCallowayItems: DraftItem[] = [
  stepItem('nc-license', 'Your current license', 'Let’s find your license and check the timing.', toStep('nc-changes'), {
    clauses: ['s7-4-1a', 's7-4-2a'],
    confidence: 0.9,
    rationale: 'Eligibility to renew depends on where you are relative to the expiration date (§ 7.4.1, § 7.4.2).',
  }),
  fieldItem('nc-license', { id: 'nc-license-no', label: 'License number', type: 'text', required: true }, {
    clauses: ['s7-4-1a'],
    confidence: 0.88,
    rationale: 'Identifies which license is being renewed.',
  }),
  fieldItem('nc-license', { id: 'nc-expiry', label: 'Expiration date', type: 'date', required: true }, {
    clauses: ['s7-4-1a'],
    confidence: 0.9,
    rationale: 'Licenses expire on the anniversary of issue (§ 7.4.1(a)).',
  }),
  fieldItem('nc-license', { id: 'nc-expired', label: 'Has your license already expired?', type: 'yesno', required: true }, {
    clauses: ['s7-4-2a'],
    confidence: 0.86,
    rationale: 'Late renewals follow a different path (§ 7.4.2).',
  }),
  fieldItem(
    'nc-license',
    { id: 'nc-days-expired', label: 'How many days ago did it expire?', type: 'number', min: 0, helpText: 'Leave blank if it hasn’t expired.' },
    { clauses: ['s7-4-2a', 's7-4-2b'], confidence: 0.8, rationale: 'The 30-day cutoff decides late fee vs. new application.' },
  ),
  fieldItem(
    'nc-license',
    { id: 'nc-days-until', label: 'How many days until it expires?', type: 'number', min: 0, helpText: 'Leave blank if it has already expired.' },
    {
      clauses: ['s7-4-1b'],
      confidence: 0.62,
      rationale: 'Renewals open 60 days before expiration (§ 7.4.1(b)).',
      uncertainty:
        'The 60-day window really depends on today’s date. Branchling compares answers to fixed values, so I asked people to count the days themselves. A date-aware check would be more reliable.',
    },
  ),
  ruleItem(
    'nc-license',
    {
      id: 'nc-r-too-late',
      label: 'Expired more than 30 days ago',
      conditions: [
        { fieldId: 'nc-expired', operator: 'isTrue' },
        { fieldId: 'nc-days-expired', operator: 'gt', value: 30 },
      ],
      goTo: finish('Your license expired more than 30 days ago, so it can’t be renewed. You’ll need to apply for a new license under Rule 7.2.'),
    },
    { clauses: ['s7-4-2b'], confidence: 0.91, rationale: '§ 7.4.2(b) bars renewal after 30 days.' },
  ),
  ruleItem(
    'nc-license',
    {
      id: 'nc-r-late',
      label: 'Expired within 30 days',
      conditions: [{ fieldId: 'nc-expired', operator: 'isTrue' }],
      goTo: toStep('nc-late-fee'),
    },
    { clauses: ['s7-4-2a'], confidence: 0.89, rationale: 'Runs after the 30-day check, so anything left is a late (but allowed) renewal.' },
  ),
  ruleItem(
    'nc-license',
    {
      id: 'nc-r-too-early',
      label: 'More than 60 days early',
      conditions: [{ fieldId: 'nc-days-until', operator: 'gt', value: 60 }],
      goTo: finish('A little early! You can renew starting 60 days before your expiration date.'),
    },
    { clauses: ['s7-4-1b'], confidence: 0.64, rationale: 'Renewal applications are not accepted earlier than 60 days out.' },
  ),

  stepItem('nc-late-fee', 'Late renewal fee', 'Your license expired recently, so a late fee applies.', toStep('nc-changes'), {
    clauses: ['s7-4-2a'],
    confidence: 0.88,
    rationale: '§ 7.4.2(a) requires a $50 late fee.',
  }),
  fieldItem('nc-late-fee', { id: 'nc-late-ack', label: 'I understand a $50 late fee applies', type: 'yesno', required: true }, {
    clauses: ['s7-4-2a'],
    confidence: 0.87,
    rationale: 'Makes the fee explicit before payment.',
  }),

  stepItem('nc-changes', 'Changes since your last renewal', 'Anything different about the business?', toStep('nc-finances'), {
    clauses: ['s7-4-3a', 's7-4-3b'],
    confidence: 0.85,
    rationale: 'Changes must be reported on the renewal (§ 7.4.3(a)).',
  }),
  fieldItem(
    'nc-changes',
    { id: 'nc-changed', label: 'Has your legal name, mailing address, or business location changed?', type: 'yesno', required: true },
    { clauses: ['s7-4-3a'], confidence: 0.88, rationale: 'These are the three changes listed in § 7.4.3(a).' },
  ),
  fieldItem('nc-changes', { id: 'nc-change-details', label: 'If so, what changed?', type: 'text' }, {
    clauses: ['s7-4-3a'],
    confidence: 0.78,
    rationale: 'Captures the detail the Department needs.',
  }),
  fieldItem(
    'nc-changes',
    { id: 'nc-ownership', label: 'Has a controlling interest (more than 50%) in the business changed hands?', type: 'yesno', required: true },
    {
      clauses: ['s7-4-3b'],
      confidence: 0.5,
      rationale: 'A substantial ownership change requires a new license (§ 7.4.3(b)).',
      uncertainty:
        '“Substantial change in ownership, including but not limited to…” is open-ended. I used “more than 50%” as the threshold, which the rule does not actually state. Confirm with the Department.',
    },
  ),
  ruleItem(
    'nc-changes',
    {
      id: 'nc-r-ownership',
      label: 'Ownership changed',
      conditions: [{ fieldId: 'nc-ownership', operator: 'isTrue' }],
      goTo: finish('A substantial ownership change needs a new license instead of a renewal.'),
    },
    {
      clauses: ['s7-4-3b'],
      confidence: 0.57,
      rationale: 'Ends the renewal when a new license is required.',
      uncertainty: 'Depends on the ownership threshold in the question above.',
    },
  ),

  stepItem('nc-finances', 'Revenue & staff', 'Two numbers from last calendar year.', toStep('nc-home'), {
    clauses: ['s7-4-4a', 's7-4-6a'],
    confidence: 0.86,
    rationale: 'Receipts trigger tax clearance (§ 7.4.4) and staff count sets the fee (§ 7.4.6).',
  }),
  fieldItem('nc-finances', { id: 'nc-receipts', label: 'Gross receipts last calendar year ($)', type: 'number', required: true, min: 0 }, {
    clauses: ['s7-4-4a'],
    confidence: 0.92,
    rationale: 'The $250,000 threshold comes from § 7.4.4(a).',
  }),
  fieldItem('nc-finances', { id: 'nc-employees', label: 'Number of employees', type: 'number', required: true, min: 0 }, {
    clauses: ['s7-4-6a'],
    confidence: 0.84,
    rationale: 'Determines the renewal fee tier.',
  }),
  fieldItem(
    'nc-finances',
    {
      id: 'nc-fee-tier',
      label: 'Renewal fee tier',
      type: 'select',
      options: [
        { value: '75', label: '$75 (fewer than 10 employees)' },
        { value: '150', label: '$150 (10 to 49 employees)' },
        { value: '300', label: '$300 (50 or more employees)' },
      ],
    },
    {
      clauses: ['s7-4-6a'],
      confidence: 0.55,
      rationale: 'Shows the fee schedule from § 7.4.6(a).',
      uncertainty:
        'The fee is calculated from employee count, not chosen. Branchling can’t compute values yet, so I drafted a picker. You may prefer to reject this and calculate the fee downstream.',
    },
  ),
  ruleItem(
    'nc-finances',
    {
      id: 'nc-r-tax',
      label: 'Receipts over $250,000',
      conditions: [{ fieldId: 'nc-receipts', operator: 'gt', value: 250000 }],
      goTo: toStep('nc-tax'),
    },
    { clauses: ['s7-4-4a'], confidence: 0.94, rationale: '“Exceeded $250,000” maps to strictly greater than.' },
  ),

  stepItem('nc-tax', 'Tax clearance certificate', 'Required for businesses over $250,000 in receipts.', toStep('nc-home'), {
    clauses: ['s7-4-4a', 's7-4-4b'],
    confidence: 0.9,
    rationale: '§ 7.4.4 requires a current certificate.',
  }),
  fieldItem('nc-tax', { id: 'nc-cert-no', label: 'Certificate number', type: 'text', required: true }, {
    clauses: ['s7-4-4a'],
    confidence: 0.85,
    rationale: 'Identifies the attached certificate.',
  }),
  fieldItem(
    'nc-tax',
    { id: 'nc-cert-date', label: 'Certificate issue date', type: 'date', required: true, helpText: 'Must be within the last 90 days.' },
    { clauses: ['s7-4-4b'], confidence: 0.83, rationale: 'A certificate is current only if issued within 90 days (§ 7.4.4(b)).' },
  ),

  stepItem('nc-home', 'Where you operate', 'Home-based businesses have one extra question.', finish(DONE), {
    clauses: ['s7-4-5a'],
    confidence: 0.87,
    rationale: '§ 7.4.5(a) asks licensees to identify home-based businesses.',
  }),
  fieldItem('nc-home', { id: 'nc-home-based', label: 'Do you run the business mainly from a residence?', type: 'yesno', required: true }, {
    clauses: ['s7-4-5a'],
    confidence: 0.9,
    rationale: '“Operates principally from a residence” in plain language.',
  }),
  ruleItem(
    'nc-home',
    {
      id: 'nc-r-home',
      label: 'Home-based business',
      conditions: [{ fieldId: 'nc-home-based', operator: 'isTrue' }],
      goTo: toStep('nc-zoning'),
    },
    { clauses: ['s7-4-5a', 's7-4-5b'], confidence: 0.9, rationale: 'Home-based licensees must attest to zoning compliance.' },
  ),

  stepItem('nc-zoning', 'Home occupation zoning', 'One quick attestation.', finish(DONE), {
    clauses: ['s7-4-5b'],
    confidence: 0.86,
    rationale: '§ 7.4.5(b) requires the attestation.',
  }),
  fieldItem(
    'nc-zoning',
    { id: 'nc-zoning-ok', label: 'I attest that my home business complies with local zoning for home occupations', type: 'yesno', required: true },
    { clauses: ['s7-4-5b'], confidence: 0.85, rationale: 'Mirrors the attestation language in § 7.4.5(b).' },
  ),
];
