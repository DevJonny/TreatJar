/**
 * Potty chart behaviour, as pure functions over plain data.
 *
 * Two goals stacked on each other: `smallGoal` stickers (wees and poos count
 * the same) fill a row and earn the small prize, and `bigGoal` filled rows earn
 * the big one.
 *
 * The central idea: **the chart is a ledger, and progress is a balance.**
 * A sticker pays one in; handing over a prize records what it cost. Nothing is
 * ever reset, which buys three things:
 *
 * - Changing a goal cannot take back a prize already given, because each prize
 *   remembers the goal it was won at.
 * - A wee that arrives while a full row is waiting for its prize is not lost;
 *   it is still there, already in the next row, once the prize is given.
 * - Every write mints or edits one entry, so it merges per entity like a token
 *   does. There is no "current row" pointer for two phones to disagree about.
 */

import { newId, nowIso } from './jar.ts';
import type { PottyChart, PottyEntry, PottyPrize, PottySticker, PrizeSize, StickerKind } from './types.ts';

/** Twenty is the most slots that still read as one row of stickers on a phone. */
export const GOAL_MAX = 20;

export const isValidGoal = (n: number | null): n is number =>
  n !== null && Number.isInteger(n) && n >= 1 && n <= GOAL_MAX;

export interface PottyChartInput {
  name: string;
  smallGoal: number;
  bigGoal: number;
  /** What the prizes are. Optional: empty means just "small prize"/"big prize". */
  smallPrize: string;
  bigPrize: string;
}

const tidy = (input: PottyChartInput): PottyChartInput => ({
  name: input.name.trim(),
  smallGoal: input.smallGoal,
  bigGoal: input.bigGoal,
  smallPrize: input.smallPrize.trim(),
  bigPrize: input.bigPrize.trim(),
});

export function createChart(input: PottyChartInput): PottyChart {
  const at = nowIso();
  return { id: newId(), ...tidy(input), createdUtc: at, lastModified: at };
}

export function editChart(chart: PottyChart, input: PottyChartInput): PottyChart {
  return { ...chart, ...tidy(input), lastModified: nowIso() };
}

export function newSticker(chart: PottyChart, kind: StickerKind): PottySticker {
  const at = nowIso();
  return { id: newId(), chartId: chart.id, kind, at, lastModified: at };
}

const isPrize = (e: PottyEntry): e is PottyPrize => e.kind === 'small' || e.kind === 'big';

/**
 * This chart's surviving entries, oldest first.
 *
 * A prize sorts after a sticker from the same millisecond: it can only have
 * been won by stickers that were already there.
 */
export function liveEntries(chart: PottyChart, entries: readonly PottyEntry[]): PottyEntry[] {
  return entries
    .filter((e) => e.chartId === chart.id && !e.isDeleted)
    .sort((a, b) =>
      a.at.localeCompare(b.at) || Number(isPrize(a)) - Number(isPrize(b)) || a.id.localeCompare(b.id));
}

export interface PottyProgress {
  /** Stickers in the row on show, oldest first. Never more than `smallGoal`. */
  row: PottySticker[];
  /** Stickers earned beyond a full row; they open the next one. */
  extra: number;
  /** Filled rows counting towards the big prize. Never more than `bigGoal`. */
  stars: number;
  /** The prize waiting to be handed over. The big one goes first. */
  ready: PrizeSize | null;
}

export function pottyProgress(chart: PottyChart, entries: readonly PottyEntry[]): PottyProgress {
  const live = liveEntries(chart, entries);
  const stickers = live.filter((e): e is PottySticker => !isPrize(e));
  const prizes = live.filter(isPrize);
  const spent = (size: PrizeSize) =>
    prizes.filter((p) => p.kind === size).reduce((sum, p) => sum + p.cost, 0);

  const unspent = stickers.slice(spent('small'));
  // Clamped because one phone can undo a prize while another spends the star.
  const stars = Math.max(0, prizes.filter((p) => p.kind === 'small').length - spent('big'));

  return {
    row: unspent.slice(0, chart.smallGoal),
    extra: Math.max(0, unspent.length - chart.smallGoal),
    stars: Math.min(stars, chart.bigGoal),
    ready: stars >= chart.bigGoal ? 'big' : unspent.length >= chart.smallGoal ? 'small' : null,
  };
}

/**
 * The id the next prize of this size will have.
 *
 * Derived rather than random, unlike every other id in the app, and on purpose:
 * when both parents press "prize given" for the same row on their own phones,
 * the two records have the same id and `mergeById` keeps one. With random ids
 * both would survive, and the row would be paid for twice out of stickers the
 * child has yet to earn.
 */
export function nextPrizeId(chart: PottyChart, entries: readonly PottyEntry[], size: PrizeSize): string {
  return `${chart.id}-${size}-${nextIndex(chart, entries, size)}`;
}

// Highest plus one, not a count: after a merge the numbers can have gaps, and a
// count would then land on an id that is already in use.
const nextIndex = (chart: PottyChart, entries: readonly PottyEntry[], size: PrizeSize): number =>
  liveEntries(chart, entries).reduce((max, e) => (e.kind === size ? Math.max(max, e.index) : max), 0) + 1;

/** Hand over whichever prize is ready. Unchanged when none is. */
export function givePrize(chart: PottyChart, entries: readonly PottyEntry[]): PottyEntry[] {
  const { ready } = pottyProgress(chart, entries);
  if (!ready) return [...entries];
  const at = nowIso();
  const prize: PottyPrize = {
    id: nextPrizeId(chart, entries, ready),
    chartId: chart.id,
    kind: ready,
    index: nextIndex(chart, entries, ready),
    cost: ready === 'small' ? chart.smallGoal : chart.bigGoal,
    at,
    lastModified: at,
  };
  // Replaces the tombstone of an undone prize, which has the same id.
  return [...entries.filter((e) => e.id !== prize.id), prize];
}

/**
 * What "undo" acts on: the newest entry, sticker or prize.
 *
 * Strictly last-in-first-out, so a sticker that has already paid for a prize
 * cannot be pulled out from under it.
 */
export function lastEntry(chart: PottyChart, entries: readonly PottyEntry[]): PottyEntry | null {
  return liveEntries(chart, entries).at(-1) ?? null;
}

/** Tombstoned, never spliced out: see `mergeById`. */
export function removeEntries(entries: readonly PottyEntry[], drop: (e: PottyEntry) => boolean): PottyEntry[] {
  const at = nowIso();
  return entries.map((e) => (!e.isDeleted && drop(e) ? { ...e, isDeleted: true, lastModified: at } : e));
}

const plural = (n: number, one: string): string => `${n} ${one}${n === 1 ? '' : 's'}`;

/** "2 wees and 1 poo" — the row in words, for anyone who cannot see it. */
export function describeRow(row: readonly PottySticker[]): string {
  const wees = row.filter((s) => s.kind === 'wee').length;
  const poos = row.length - wees;
  const parts = [...(wees ? [plural(wees, 'wee')] : []), ...(poos ? [plural(poos, 'poo')] : [])];
  return parts.length ? parts.join(' and ') : 'no stickers yet';
}
