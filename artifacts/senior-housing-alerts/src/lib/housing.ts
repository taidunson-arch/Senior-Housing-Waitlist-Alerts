import type { Opportunity } from '@workspace/api-client-react';
import { format, isToday, isYesterday } from 'date-fns';

export type Stage = Opportunity['stage'];

export const COUNTIES = [
  'Alameda',
  'Contra Costa',
  'Marin',
  'Napa',
  'San Francisco',
  'San Mateo',
  'Santa Clara',
  'Solano',
  'Sonoma',
  'Sacramento',
  'Yolo',
];

export const STAGES: { id: Stage; label: string; meaning: string }[] = [
  {
    id: 'open',
    label: 'Open now',
    meaning: 'Taking applications or waitlist names.',
  },
  {
    id: 'opening_soon',
    label: 'Opening soon',
    meaning: 'Not open yet, but application timing is announced.',
  },
  {
    id: 'ask',
    label: 'Call to ask',
    meaning: 'We cannot tell if they are taking names.',
  },
  {
    id: 'funded',
    label: 'Funded or being built',
    meaning: 'Not taking applications yet.',
  },
  {
    id: 'planned',
    label: 'Planned',
    meaning: 'Not taking applications yet. Plans can change.',
  },
  {
    id: 'waitlist_closed',
    label: 'Waitlist closed',
    meaning: 'Not taking new names at the moment.',
  },
];

export function stageLabel(stage: Stage) {
  return STAGES.find((s) => s.id === stage)?.label ?? stage;
}

export function applyLabel(stage: Stage) {
  if (stage === 'open') return 'Go to the application';
  if (stage === 'ask') return 'View the listing';
  if (stage === 'waitlist_closed') return 'Application page (waitlist closed)';
  return 'Application page (not open yet)';
}

/** "today at 9:12 am", "yesterday at 4:05 pm" or "March 4, 2025" */
export function formatWhen(iso: string) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  if (isToday(date)) return `today at ${format(date, 'h:mm aaa')}`;
  if (isYesterday(date)) return `yesterday at ${format(date, 'h:mm aaa')}`;
  return format(date, 'MMMM d, yyyy');
}

/** Deadlines may be a date or plain words, so only format real dates. */
export function formatDeadline(value: string) {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(value);
  if (!match) return { text: value, passed: false };
  const date = new Date(+match[1], +match[2] - 1, +match[3], 23, 59, 59);
  return {
    text: format(date, 'EEEE, MMMM d, yyyy'),
    passed: date.getTime() < Date.now(),
  };
}

export function countOf(n: number, one: string, many: string) {
  return `${n} ${n === 1 ? one : many}`;
}
