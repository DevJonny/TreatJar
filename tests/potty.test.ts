import { describe, expect, it, vi } from 'vitest';
import {
  createChart, describeRow, editChart, givePrize, isValidGoal, lastEntry, newSticker, pottyProgress, removeEntries,
} from '../src/lib/potty.ts';
import { mergeById } from '../src/lib/sync/mergeEngine.ts';
import { revive } from '../src/lib/storage.ts';
import type { PottyChart, PottyEntry, StickerKind } from '../src/lib/types.ts';

const input = { name: 'Ellie', smallGoal: 3, bigGoal: 2, smallPrize: 'A sticker', bigPrize: 'The zoo' };
const chart = createChart(input);

const add = (entries: PottyEntry[], n: number, kind: StickerKind = 'wee', c: PottyChart = chart): PottyEntry[] =>
  [...entries, ...Array.from({ length: n }, () => newSticker(c, kind))];
const undo = (entries: PottyEntry[]): PottyEntry[] => {
  const last = lastEntry(chart, entries)!;
  return removeEntries(entries, (e) => e.id === last.id);
};

describe('the two goals', () => {
  it('counts wees and poos together towards the small prize', () => {
    const two = add(add([], 1, 'wee'), 1, 'poo');
    expect(pottyProgress(chart, two)).toMatchObject({ extra: 0, stars: 0, ready: null });
    expect(describeRow(pottyProgress(chart, two).row)).toBe('1 wee and 1 poo');
    expect(pottyProgress(chart, add(two, 1)).ready).toBe('small');
  });

  it('turns a full row into a star, and enough stars into the big prize', () => {
    let e = givePrize(chart, add([], 3));
    expect(pottyProgress(chart, e)).toMatchObject({ row: [], stars: 1, ready: null });
    e = givePrize(chart, add(e, 3));
    expect(pottyProgress(chart, e)).toMatchObject({ row: [], stars: 2, ready: 'big' });
    e = givePrize(chart, e);
    expect(pottyProgress(chart, e)).toMatchObject({ row: [], stars: 0, ready: null });
  });

  it('carries stickers earned while a prize was waiting into the next row', () => {
    const e = add([], 4);
    expect(pottyProgress(chart, e)).toMatchObject({ extra: 1, ready: 'small' });
    expect(pottyProgress(chart, givePrize(chart, e)).row).toHaveLength(1);
  });

  it('gives nothing when nothing has been earned', () => {
    expect(givePrize(chart, add([], 2))).toHaveLength(2);
  });

  it('ignores another child\'s chart', () => {
    const other = createChart({ ...input, name: 'Sam' });
    expect(pottyProgress(chart, add([], 3, 'wee', other)).row).toEqual([]);
  });
});

describe('changing the goals part way through', () => {
  it('never takes back a prize or a sticker', () => {
    const e = add(givePrize(chart, add([], 3)), 2);
    const harder = editChart(chart, { ...input, smallGoal: 10, bigGoal: 5 });
    const p = pottyProgress(harder, e);
    expect(p.stars).toBe(1);
    expect(p.row).toHaveLength(2);
  });

  it('accepts whole numbers from 1 to 20 only', () => {
    expect([1, 20].every(isValidGoal)).toBe(true);
    expect([0, 21, 2.5, -1, NaN, null].some(isValidGoal)).toBe(false);
  });
});

describe('undo', () => {
  it('takes back the newest thing, prize included', () => {
    const given = givePrize(chart, add([], 3));
    const back = undo(given);
    expect(pottyProgress(chart, back)).toMatchObject({ stars: 0, ready: 'small' });
    expect(pottyProgress(chart, undo(back)).row).toHaveLength(2);
  });

  it('can give an undone prize again', () => {
    const again = givePrize(chart, undo(givePrize(chart, add([], 3))));
    expect(pottyProgress(chart, again)).toMatchObject({ row: [], stars: 1 });
    expect(new Set(again.map((e) => e.id)).size).toBe(again.length);
  });
});

describe('two phones', () => {
  it('keeps a sticker added on each', () => {
    const { merged } = mergeById(add([], 1), add([], 1, 'poo'));
    expect(pottyProgress(chart, merged).row).toHaveLength(2);
  });

  it('counts one prize when both hand over the same one', () => {
    const shared = add([], 3);
    const { merged } = mergeById(givePrize(chart, shared), givePrize(chart, shared));
    expect(pottyProgress(chart, merged)).toMatchObject({ row: [], stars: 1 });
    expect(pottyProgress(chart, add(merged, 1)).row).toHaveLength(1);
  });

  it('can still give prizes after a merge leaves a gap in the numbering', () => {
    const one = givePrize(chart, add([], 3));
    const two = givePrize(chart, add(one, 3)).filter((e) => e.id !== `${chart.id}-small-1`);
    const next = givePrize({ ...chart, bigGoal: 9 }, add(two, 3));
    expect(next.filter((e) => e.kind === 'small').map((e) => e.id)).toEqual([
      `${chart.id}-small-2`, `${chart.id}-small-3`,
    ]);
  });
});

describe('loading from storage', () => {
  it('round-trips a chart and its entries unchanged', () => {
    const e = undo(givePrize(chart, add([], 3)));
    expect(revive.revivePottyChart(JSON.parse(JSON.stringify(chart)))).toEqual(chart);
    expect(JSON.parse(JSON.stringify(e)).map(revive.revivePottyEntry)).toEqual(e);
  });

  it('repairs a bad field and rejects what it cannot place', () => {
    expect(revive.revivePottyChart({ id: 'c', smallGoal: 'lots', bigGoal: 900 })).toMatchObject({ smallGoal: 5, bigGoal: 20 });
    expect(revive.revivePottyEntry({ id: 'e', chartId: 'c', kind: 'hiccup' })).toBeNull();
    expect(revive.revivePottyEntry({ id: 'e', kind: 'wee' })).toBeNull();
  });
});

const drive = vi.hoisted(() => ({ file: null as string | null, during: null as (() => void) | null }));
vi.mock('../src/lib/sync/googleAuth.ts', () => ({ googleAuth: { isSignedIn: () => true } }));
vi.mock('../src/lib/sync/googleDrive.ts', () => ({
  DriveHttpError: class extends Error {},
  findSyncFile: async () => (drive.file ? { id: 'f', etag: null } : null),
  downloadSyncFile: async () => { const file = JSON.parse(drive.file!); drive.during?.(); return file; },
  uploadSyncFile: async (envelope: unknown) => { drive.file = JSON.stringify(envelope); },
}));

describe('syncing through Drive', () => {
  it('joins a file written before potty charts existed, and reaches a second device', async () => {
    const { SyncService } = await import('../src/lib/sync/syncService.ts');
    const jar = { id: 'j1', name: 'Old jar', lastModified: '2026-01-01T00:00:00.000Z' };
    drive.file = JSON.stringify({ version: 1, lastSyncedUtc: '', jars: [jar], rounds: [], tokens: [] });

    const device = (pottyCharts: PottyChart[], pottyEntries: PottyEntry[]) => {
      const d = { state: { jars: [], rounds: [], tokens: [], pottyCharts, pottyEntries } as import('../src/lib/sync/syncService.ts').LocalState };
      const sync = new SyncService({
        getState: () => d.state,
        onMerged: (s) => { d.state = s; },
        onStatusChange: () => {},
      });
      return { d, sync };
    };

    const entries = givePrize(chart, add([], 4));
    const mum = device([chart], entries);
    await mum.sync.syncNow();
    const dad = device([], []);
    await dad.sync.syncNow();

    expect(mum.d.state.jars).toEqual([jar]);
    expect(dad.d.state.jars).toEqual([jar]);
    expect(dad.d.state.pottyCharts).toEqual([chart]);
    expect(pottyProgress(chart, dad.d.state.pottyEntries)).toMatchObject({ stars: 1, extra: 0 });
  });

  it('keeps and uploads a wee added while a sync is running', async () => {
    const { SyncService } = await import('../src/lib/sync/syncService.ts');
    const [remote, late] = [newSticker(chart, 'poo'), newSticker(chart, 'wee')];
    drive.file = JSON.stringify({ version: 1, lastSyncedUtc: '', jars: [], rounds: [], tokens: [], pottyCharts: [chart], pottyEntries: [remote] });
    let state: import('../src/lib/sync/syncService.ts').LocalState =
      { jars: [], rounds: [], tokens: [], pottyCharts: [chart], pottyEntries: [] };
    drive.during = () => {
      drive.during = null;
      state = { ...state, pottyEntries: [...state.pottyEntries, late] };
    };
    await new SyncService({
      getState: () => state,
      onMerged: (s) => { state = s; },
      onStatusChange: () => {},
    }).syncNow();

    const ids = (entries: PottyEntry[]) => entries.map((e) => e.id).sort();
    const both = [remote.id, late.id].sort();
    expect(ids(state.pottyEntries)).toEqual(both);
    expect(ids(JSON.parse(drive.file!).pottyEntries)).toEqual(both);
  });
});
