<script lang="ts">
  import { untrack } from 'svelte';
  import { GOAL_MAX, isValidGoal, type PottyChartInput } from '../lib/potty.ts';
  import type { PottyChart } from '../lib/types.ts';

  interface Props {
    /** Existing chart to edit, or null to create a new one. */
    chart?: PottyChart | null;
    onsave: (input: PottyChartInput) => void;
    onremove?: () => void;
    oncancel: () => void;
  }
  let { chart = null, onsave, onremove, oncancel }: Props = $props();

  // Seeded once, on purpose: see JarConfigForm.
  let name = $state(untrack(() => chart?.name ?? ''));
  let smallGoal = $state<number | null>(untrack(() => chart?.smallGoal ?? 5));
  let bigGoal = $state<number | null>(untrack(() => chart?.bigGoal ?? 5));
  let smallPrize = $state(untrack(() => chart?.smallPrize ?? ''));
  let bigPrize = $state(untrack(() => chart?.bigPrize ?? ''));

  const goalsOk = $derived(isValidGoal(smallGoal) && isValidGoal(bigGoal));
  const canSave = $derived(name.trim().length > 0 && goalsOk);

  function save() {
    if (!canSave || smallGoal === null || bigGoal === null) return;
    onsave({ name, smallGoal, bigGoal, smallPrize, bigPrize });
  }
</script>

{#snippet presets(current: number | null, pick: (n: number) => void)}
  <div class="presets">
    {#each [3, 5, 10] as n (n)}
      <button type="button" class={{ selected: current === n }} aria-pressed={current === n} onclick={() => pick(n)}>{n}</button>
    {/each}
  </div>
{/snippet}

<form onsubmit={(e) => { e.preventDefault(); save(); }}>
  <label class="field">
    <span>Whose chart is it?</span>
    <input bind:value={name} placeholder="e.g. Ellie" maxlength="40" required />
  </label>

  <fieldset>
    <legend>Small prize</legend>
    <p class="hint">How many wees or poos earn it? They count the same.</p>
    {@render presets(smallGoal, (n) => (smallGoal = n))}
    <label class="field">
      <span>Or a number</span>
      <input type="number" bind:value={smallGoal} min="1" max={GOAL_MAX} step="1" />
    </label>
    <label class="field">
      <span>What is it? (optional)</span>
      <input bind:value={smallPrize} placeholder="e.g. A sticker" maxlength="40" />
    </label>
  </fieldset>

  <fieldset>
    <legend>Big prize</legend>
    <p class="hint">How many small prizes earn it?</p>
    {@render presets(bigGoal, (n) => (bigGoal = n))}
    <label class="field">
      <span>Or a number</span>
      <input type="number" bind:value={bigGoal} min="1" max={GOAL_MAX} step="1" />
    </label>
    <label class="field">
      <span>What is it? (optional)</span>
      <input bind:value={bigPrize} placeholder="e.g. A trip to the zoo" maxlength="40" />
    </label>
  </fieldset>

  {#if goalsOk}
    <p class="hint">That is {smallGoal! * bigGoal!} wees or poos to reach the big prize.</p>
  {:else}
    <p class="hint error">Both numbers need to be whole numbers from 1 to {GOAL_MAX}.</p>
  {/if}

  <div class="actions">
    <button type="submit" class="primary" disabled={!canSave}>{chart ? 'Save changes' : 'Create chart'}</button>
    {#if onremove}
      <button type="button" class="danger" onclick={onremove}>Delete chart</button>
    {/if}
    <button type="button" onclick={oncancel}>Cancel</button>
  </div>
</form>

<style>
  form { display: flex; flex-direction: column; gap: 18px; }
  fieldset { border: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
  legend { font-weight: 650; font-size: 0.92rem; padding: 0; margin-bottom: 4px; }
  .field { display: flex; flex-direction: column; gap: 6px; font-size: 0.85rem; color: var(--text-secondary); }
  input { min-height: var(--tap); padding: 0 12px; border-radius: var(--radius); border: 1px solid var(--border); background: var(--surface-1); color: var(--text-primary); font: inherit; }
  .presets { display: flex; gap: 8px; }
  .presets button { flex: 1; min-height: var(--tap); border: 2px solid var(--border); border-radius: var(--radius); background: var(--surface-2); }
  .presets .selected { border-color: var(--text-primary); font-weight: 650; }
  .hint { margin: 0; font-size: 0.82rem; color: var(--text-secondary); }
  .error { color: var(--danger); }
  .actions { display: flex; flex-direction: column; gap: 8px; }
  .actions button { min-height: var(--tap); border-radius: var(--radius); border: 1px solid var(--border); background: var(--surface-2); }
  .actions .primary { background: #0f766e; color: #fff; border: none; font-weight: 650; }
  .primary:disabled { opacity: 0.45; }
  .actions .danger { color: var(--danger); border-color: currentColor; }
</style>
