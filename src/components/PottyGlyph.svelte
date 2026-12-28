<script lang="ts">
  import type { StickerKind } from '../lib/types.ts';

  /** Decorative: whatever shows one must also say what it is in text. */
  interface Props { kind: StickerKind | 'star' | 'gift' | 'trophy'; size?: number | string; }
  let { kind, size = 24 }: Props = $props();
</script>

{#snippet face(y: number)}
  <circle cx="39" cy={y} r="6.5" fill="#fff" /><circle cx="61" cy={y} r="6.5" fill="#fff" />
  <circle cx="40" cy={y + 1} r="3.4" fill="#2b1a10" /><circle cx="60" cy={y + 1} r="3.4" fill="#2b1a10" />
  <path d="M40 {y + 11} Q50 {y + 21} 60 {y + 11}" fill="none" stroke="#2b1a10" stroke-width="3.6" stroke-linecap="round" />
{/snippet}

<svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true">
  {#if kind === 'wee'}
    <path d="M50 6 C50 6 17 44 17 63 a33 32 0 0 0 66 0 C83 44 50 6 50 6Z" fill="#ffd23f" stroke="#a87800" stroke-width="4" stroke-linejoin="round" />
    {@render face(58)}
  {:else if kind === 'poo'}
    <path
      d="M52 6 C58 14 70 20 66 33 C78 35 82 46 75 54 C90 56 95 70 90 80 C86 90 76 93 50 93 C24 93 14 90 10 80 C5 70 10 56 25 54 C18 46 22 35 34 33 C31 20 52 20 52 6Z"
      fill="#9a6338" stroke="#5a3418" stroke-width="4" stroke-linejoin="round"
    />
    {@render face(60)}
  {:else if kind === 'star'}
    <path d="M50 7 L63 36 L94 39 L71 60 L78 91 L50 75 L22 91 L29 60 L6 39 L37 36Z" fill="#ffc62b" stroke="#a87800" stroke-width="4" stroke-linejoin="round" />
  {:else if kind === 'gift'}
    <path d="M50 30 C30 30 24 8 38 8 C48 8 50 30 50 30 C50 30 52 8 62 8 C76 8 70 30 50 30Z" fill="none" stroke="#b8275a" stroke-width="6" stroke-linejoin="round" />
    <rect x="16" y="46" width="68" height="46" rx="5" fill="#ff7fa5" stroke="#8d1c45" stroke-width="4" />
    <rect x="9" y="30" width="82" height="19" rx="5" fill="#ff9dba" stroke="#8d1c45" stroke-width="4" />
    <rect x="43" y="31" width="14" height="60" fill="#b8275a" />
  {:else}
    <path d="M27 18 H9 C9 42 20 50 34 52 M73 18 H91 C91 42 80 50 66 52" fill="none" stroke="#a87800" stroke-width="6" stroke-linecap="round" />
    <path d="M25 9 H75 V34 C75 54 64 62 50 62 C36 62 25 54 25 34Z" fill="#ffc62b" stroke="#a87800" stroke-width="4" stroke-linejoin="round" />
    <path d="M45 62 H55 V76 H70 V91 H30 V76 H45Z" fill="#ffc62b" stroke="#a87800" stroke-width="4" stroke-linejoin="round" />
    <path d="M50 18 L54 28 L65 29 L57 36 L59 47 L50 41 L41 47 L43 36 L35 29 L46 28Z" fill="#fff" />
  {/if}
</svg>

<style>
  svg { display: block; flex: none; }
</style>
