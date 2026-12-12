<script lang="ts">
  // Lignes grisées pulsantes pendant un chargement.
  let { label, rows, height }: { label: string; rows: number; height: string } = $props();
</script>

<div class="flex animate-pulse flex-col gap-1.5" role="status" aria-label={label}>
  {#each Array.from({ length: rows }, (_, i) => i) as i (i)}
    <div class="{height} rounded-lg bg-white/[0.06]"></div>
  {/each}
</div>
