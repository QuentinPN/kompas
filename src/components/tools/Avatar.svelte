<script lang="ts">
  // Image d'un élément du jeu (boss, classe, sort…), ou ses initiales si elle manque. `img` : URL
  // distante ou chemin dans `images.tar` du jeu de données.
  import { imageSource } from '../../lib/game_data/state.svelte';

  let {
    item,
    size,
    color = '#6b2f2f',
  }: {
    item: { name: string; img: string | null };
    size: 'xs' | 'sm' | 'lg';
    /** Fond des initiales. */
    color?: string;
  } = $props();

  let failed = $state(false);
  const BOX = {
    xs: 'size-6 rounded-md text-[9px]',
    sm: 'size-8 rounded-lg text-[11px]',
    lg: 'size-12 rounded-lg text-[11px]',
  };
  const box = $derived(BOX[size]);
  const src = $derived(imageSource(item.img));
</script>

{#if src && !failed}
  <img
    {src}
    alt=""
    loading="lazy"
    class="{box} shrink-0 bg-white/[0.04] object-contain"
    onerror={() => (failed = true)}
  />
{:else}
  <span
    class="{box} grid shrink-0 place-items-center font-bold"
    style:background={color}
    aria-hidden="true"
  >
    {item.name.slice(0, 2).toUpperCase()}
  </span>
{/if}
