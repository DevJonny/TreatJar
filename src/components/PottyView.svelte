<script lang="ts">
  /**
   * The potty chart, designed to be held up to a child who cannot read yet:
   * the slots, the stars and the prizes carry the whole story as pictures. The
   * same story is written out beside them for everyone else.
   */
  import { untrack } from 'svelte';
  import Celebration from './Celebration.svelte';
  import PottyGlyph from './PottyGlyph.svelte';
  import { describeRow, lastEntry, liveEntries, nextPrizeId, pottyProgress } from '../lib/potty.ts';
  import type { PottyChart, PottyEntry, StickerKind } from '../lib/types.ts';

  interface Props {
    chart: PottyChart;
    entries: PottyEntry[];
    reducedMotion: boolean;
    onadd: (kind: StickerKind) => void;
    onprize: () => void;
    onundo: () => void;
    onedit: () => void;
    onback: () => void;
  }
  let { chart, entries, reducedMotion, onadd, onprize, onundo, onedit, onback }: Props = $props();

  const ACCENT = '#0f766e';
  const LABELS = { wee: 'Wee', poo: 'Poo', small: 'Small prize given', big: 'Big prize given' } as const;

  const p = $derived(pottyProgress(chart, entries));
  const last = $derived(lastEntry(chart, entries));
  const log = $derived(liveEntries(chart, entries).reverse());
  const smallPrize = $derived(chart.smallPrize || 'Small prize');
  const bigPrize = $derived(chart.bigPrize || 'Big prize');
  const toGo = $derived(chart.smallGoal - p.row.length);

  /** The prize whose celebration was put off with "Not yet". */
  let putOff = $state<string | null>(null);
  const readyId = $derived(p.ready ? nextPrizeId(chart, entries, p.ready) : null);
  const celebrating = $derived(readyId !== null && readyId !== putOff);

  // Stickers already here when the chart opened do not pop; only new ones do.
  const settled = untrack(() => new Set(entries.map((e) => e.id)));

  // Derived for the reason JarView's is: props have not updated when onadd returns.
  let lastAction = $state('');
  const rowText = $derived(`${p.row.length} of ${chart.smallGoal}`);
  const starText = $derived(`${p.stars} of ${chart.bigGoal} stars`);
  const announcement = $derived(
    lastAction === '' ? '' : `${lastAction} Now ${rowText} stickers and ${starText}.`,
  );

  // Few stickers are drawn big and many small, so either fills the card.
  const columns = $derived(
    chart.smallGoal <= 3 ? chart.smallGoal : chart.smallGoal === 4 ? 2 : chart.smallGoal <= 6 ? 3 : chart.smallGoal <= 12 ? 4 : 5,
  );

  function add(kind: StickerKind) {
    onadd(kind);
    lastAction = `${LABELS[kind]} added.`;
  }
  function prize() {
    lastAction = `${LABELS[p.ready ?? 'small']}.`;
    onprize();
  }
  function undo() {
    if (!last) return;
    // Taking back a prize makes it ready again; do not throw the party twice.
    if (last.kind === 'small' || last.kind === 'big') putOff = last.id;
    lastAction = `${LABELS[last.kind]}: undone.`;
    onundo();
  }

  const when = (iso: string): string =>
    new Date(iso).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
</script>

<section>
  <header>
    <button class="icon" onclick={onback} aria-label="All jars and charts">←</button>
    <h1>{chart.name}</h1>
    <button class="icon" onclick={onedit} aria-label="Edit this chart">⚙</button>
  </header>

  <div class="card">
    <div class="slots" style:--columns={columns} role="img" aria-label="{rowText} stickers: {describeRow(p.row)}">
      {#each { length: chart.smallGoal } as _, i (p.row[i]?.id ?? `empty-${i}`)}
        {const sticker = $derived(p.row[i])}
        <span class={['slot', { filled: sticker, pop: sticker && !reducedMotion && !settled.has(sticker.id) }]}>
          {#if sticker}<PottyGlyph kind={sticker.kind} size="78%" />{:else}{i + 1}{/if}
        </span>
      {/each}
    </div>
    <div class="goal">
      <PottyGlyph kind="gift" size={52} />
      <p>
        <strong>{smallPrize}</strong>
        <span>{toGo > 0 ? `${toGo} more to go` : 'You did it!'}{p.extra > 0 ? ` (and ${p.extra} for the next one)` : ''}</span>
      </p>
      <span class="tally">{rowText}</span>
    </div>
  </div>

  <div class="card">
    <div class="stars" role="img" aria-label={starText}>
      {#each { length: chart.bigGoal } as _, i (i)}
        <span class={['star', { earned: i < p.stars }]}><PottyGlyph kind="star" size="100%" /></span>
      {/each}
    </div>
    <div class="goal">
      <PottyGlyph kind="trophy" size={52} />
      <p>
        <strong>{bigPrize}</strong>
        <span>A star for every {smallPrize === 'Small prize' ? 'small prize' : 'full row'}</span>
      </p>
      <span class="tally">{p.stars} of {chart.bigGoal}</span>
    </div>
  </div>

  <p class="visually-hidden" aria-live="polite">{announcement}</p>

  <div class="controls">
    {#if p.ready}
      <button class="ready" onclick={() => (putOff = null)}>
        {p.ready === 'big' ? `🏆 ${bigPrize} is ready!` : `🎁 ${smallPrize} is ready!`}
      </button>
    {/if}
    <button class="add wee" onclick={() => add('wee')} aria-label="Add a wee"><PottyGlyph kind="wee" size={48} />Wee!</button>
    <button class="add poo" onclick={() => add('poo')} aria-label="Add a poo"><PottyGlyph kind="poo" size={48} />Poo!</button>
    <button class="undo" onclick={undo} disabled={!last}>Undo</button>
  </div>

  <details>
    <summary>History ({log.length})</summary>
    {#if log.length === 0}
      <p>Nothing yet. Add the first wee or poo!</p>
    {:else}
      <ol>
        {#each log.slice(0, 40) as e (e.id)}
          <li>
            <PottyGlyph kind={e.kind === 'small' ? 'gift' : e.kind === 'big' ? 'trophy' : e.kind} />
            <span>{LABELS[e.kind]}</span>
            <time datetime={e.at}>{when(e.at)}</time>
          </li>
        {/each}
      </ol>
    {/if}
  </details>
</section>

{#if celebrating}
  <Celebration
    title={p.ready === 'big' ? `${chart.name} won the big prize!` : `${chart.name} filled the row!`}
    message={p.ready === 'big'
      ? `Time for the big one${chart.bigPrize ? `: ${chart.bigPrize}` : ''}. Then the stars start again.`
      : `Time for the small prize${chart.smallPrize ? `: ${chart.smallPrize}` : ''}. This row turns into a star.`}
    icon={p.ready === 'big' ? '🏆' : '🎁'}
    accent={ACCENT}
    actionLabel="Prize given"
    {reducedMotion}
    onaction={prize}
    onlater={() => (putOff = readyId)}
  />
{/if}

<style>
  section { min-height: 100dvh; display: flex; flex-direction: column; gap: 12px; padding: 12px 12px calc(12px + env(safe-area-inset-bottom)); background: #dff2f1; color: #123a40; }
  header { display: flex; align-items: center; gap: 4px; }
  h1 { flex: 1; margin: 0; font-size: 1.2rem; text-align: center; overflow-wrap: anywhere; }
  .icon { min-width: var(--tap); min-height: var(--tap); border: none; background: transparent; border-radius: 50%; font-size: 1.1rem; color: inherit; }

  .card { width: 100%; max-width: 440px; margin: 0 auto; padding: 14px; border-radius: 22px; background: #fff; display: flex; flex-direction: column; gap: 12px; }
  .slots { --gap: 10px; display: flex; flex-wrap: wrap; justify-content: center; gap: var(--gap); }
  .slot {
    width: min(112px, calc((100% - (var(--columns) - 1) * var(--gap)) / var(--columns) - 0.1px));
    aspect-ratio: 1; display: grid; place-items: center; border-radius: 50%;
    border: 3px dashed #7fb5b3; color: #4b7476; font-size: 1.3rem; font-weight: 700;
  }
  .slot.filled { border: 3px solid #0f766e; background: #e9f8ee; }
  .pop { animation: pop 480ms cubic-bezier(0.3, 1.7, 0.5, 1); }
  @keyframes pop { from { transform: scale(0.2) rotate(-25deg); } }

  .stars { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
  .star { width: 42px; height: 42px; filter: grayscale(1); opacity: 0.28; }
  .star.earned { filter: none; opacity: 1; }

  .goal { display: flex; align-items: center; gap: 12px; }
  .goal p { flex: 1; min-width: 0; margin: 0; display: flex; flex-direction: column; overflow-wrap: anywhere; }
  .goal p span { font-size: 0.85rem; color: #3f6064; }
  .tally { font-weight: 700; white-space: nowrap; font-variant-numeric: tabular-nums; }

  .controls { width: 100%; max-width: 440px; margin: auto auto 0; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .controls button { min-height: var(--tap); border-radius: 18px; border: 1px solid rgba(0, 0, 0, 0.16); background: rgba(255, 255, 255, 0.7); color: #123a40; }
  .controls button:disabled { opacity: 0.45; }
  .controls .add { display: flex; align-items: center; justify-content: center; gap: 10px; min-height: 76px; font-size: 1.25rem; font-weight: 700; }
  .controls .wee { background: #fff0b8; color: #3b2f00; }
  .controls .poo { background: #ecd3bd; color: #3d2414; }
  .controls .ready { grid-column: 1 / -1; background: #0f766e; color: #fff; border: none; font-weight: 700; }
  .undo { grid-column: 1 / -1; }

  details { background: rgba(255, 255, 255, 0.6); border-radius: var(--radius); padding: 8px 12px; }
  summary { min-height: var(--tap); display: flex; align-items: center; font-weight: 600; cursor: pointer; }
  ol { list-style: none; margin: 0; padding: 0; }
  li { display: flex; align-items: center; gap: 10px; padding: 6px 0; }
  time { margin-left: auto; font-size: 0.8rem; }
  @media (prefers-reduced-motion: reduce) { .pop { animation: none; } }
</style>
