import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SyncEnvelope, SyncStatus, Token } from '../src/lib/types.ts';

const auth = vi.hoisted(() => ({ signedIn: true }));
vi.mock('../src/lib/sync/googleAuth.ts', () => ({
  googleAuth: {
    isConfigured: () => true,
    isSignedIn: () => auth.signedIn,
    hasPreviousSession: () => auth.signedIn,
    signOut: () => {
      auth.signedIn = false;
    },
  },
}));

const drive = vi.hoisted(() => ({
  findSyncFile: vi.fn(),
  downloadSyncFile: vi.fn(),
  uploadSyncFile: vi.fn(),
}));
vi.mock('../src/lib/sync/googleDrive.ts', async (original) => ({
  ...(await original<typeof import('../src/lib/sync/googleDrive.ts')>()),
  ...drive,
}));

import { SyncService, type LocalState } from '../src/lib/sync/syncService.ts';

const token = (id: string): Token => ({
  id,
  jarId: 'jar',
  roundId: 'round',
  tokenTypeId: 'trex',
  reasonId: null,
  note: null,
  seed: 1,
  addedUtc: '2026-12-27T10:00:00.000Z',
  lastModified: '2026-12-27T10:00:00.000Z',
});

const envelope = (...ids: string[]): SyncEnvelope => ({
  version: 1,
  lastSyncedUtc: '2026-12-27T10:00:00.000Z',
  jars: [],
  rounds: [],
  tokens: ids.map(token),
});

const ids = (s: { tokens: Token[] }): string[] => s.tokens.map((t) => t.id).sort();

/** One phone: a store that replaces its state wholesale on merge, as the real one does. */
function phone(...start: string[]) {
  let state: LocalState = { jars: [], rounds: [], tokens: start.map(token), pottyCharts: [], pottyEntries: [] };
  const statuses: SyncStatus[] = [];
  const service = new SyncService({
    getState: () => state,
    onMerged: (merged) => {
      state = merged;
    },
    onStatusChange: (status) => {
      statuses.push(status);
    },
  });
  return {
    service,
    statuses,
    held: () => ids(state),
    add(id: string) {
      state = { ...state, tokens: [...state.tokens, token(id)] };
      service.scheduleSync();
    },
  };
}

describe('editing while a sync is running', () => {
  let remote: SyncEnvelope;

  beforeEach(() => {
    vi.useFakeTimers();
    auth.signedIn = true;
    drive.findSyncFile.mockReset().mockResolvedValue({ id: 'file', etag: null });
    drive.downloadSyncFile.mockReset().mockImplementation(async () => remote);
    drive.uploadSyncFile.mockReset().mockImplementation(async (next: SyncEnvelope) => {
      remote = next;
      return { id: 'file', etag: null };
    });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('keeps a treat added mid-download when the other phone also added one', async () => {
    remote = envelope('a', 'dad');
    const mum = phone('a');
    drive.downloadSyncFile.mockImplementationOnce(async () => {
      mum.add('mum');
      return remote;
    });

    await mum.service.syncNow();

    expect(mum.held()).toEqual(['a', 'dad', 'mum']);
    expect(ids(remote)).toEqual(['a', 'dad', 'mum']);
  });

  /** An upload slow enough for the debounce of an edit made during it to fire. */
  const slowUpload = (during: () => void) =>
    drive.uploadSyncFile.mockImplementationOnce(async (next: SyncEnvelope) => {
      during();
      await new Promise((resolve) => setTimeout(resolve, 5000));
      remote = next;
      return { id: 'file', etag: null };
    });

  it('uploads a treat added during a slow upload before reporting synced', async () => {
    remote = envelope('a');
    const mum = phone('a', 'b');
    slowUpload(() => mum.add('late'));

    const done = mum.service.syncNow();
    await vi.advanceTimersByTimeAsync(5000);
    await done;

    expect(ids(remote)).toEqual(['a', 'b', 'late']);
    expect(mum.statuses).toEqual(['syncing', 'synced']);
    expect(drive.uploadSyncFile).toHaveBeenCalledTimes(2);
  });

  it('does not go round again after signing out mid-sync', async () => {
    remote = envelope('a');
    const mum = phone('a', 'b');
    slowUpload(() => {
      mum.add('late');
      mum.service.signOut();
    });

    const done = mum.service.syncNow();
    await vi.advanceTimersByTimeAsync(5000);
    await done;

    expect(drive.findSyncFile).toHaveBeenCalledTimes(1);
    expect(mum.held()).toContain('late');
  });

  it('syncs once when nothing changes meanwhile', async () => {
    remote = envelope('a');
    const mum = phone('a');

    await mum.service.syncNow();
    await vi.advanceTimersByTimeAsync(10_000);

    expect(drive.findSyncFile).toHaveBeenCalledTimes(1);
    expect(drive.uploadSyncFile).not.toHaveBeenCalled();
  });
});
