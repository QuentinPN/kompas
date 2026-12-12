<script lang="ts">
  // Sort dépliable : son bouton (coût, portée…) et, ouvert, ses effets.
  import type { Spell } from '../../lib/tools/grimoire';
  import SpellButton from './SpellButton.svelte';
  import SpellDetails from './SpellDetails.svelte';

  let {
    spell,
    detailsId,
    expanded,
    subtitle,
    ontoggle,
  }: {
    spell: Spell;
    detailsId: string;
    expanded: boolean;
    subtitle?: string;
    ontoggle: () => void;
  } = $props();
</script>

<SpellButton {spell} {subtitle} {expanded} {detailsId} onclick={ontoggle} />
{#if expanded}
  <SpellDetails {spell} id={detailsId} />
{/if}
