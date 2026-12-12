<script lang="ts">
  import type { Boss } from '../../lib/tools/bosses';

  let { boss, size }: { boss: Pick<Boss, 'name' | 'img'>; size: 'sm' | 'lg' } = $props();

  let failed = $state(false);
  const box = $derived(size === 'sm' ? 'size-8' : 'size-12');
</script>

{#if boss.img && !failed}
  <img
    src={boss.img}
    alt=""
    loading="lazy"
    class="{box} shrink-0 rounded-lg bg-white/[0.04] object-contain"
    onerror={() => (failed = true)}
  />
{:else}
  <span
    class="{box} grid shrink-0 place-items-center rounded-lg bg-[#6b2f2f] text-[11px] font-bold"
    aria-hidden="true"
  >
    {boss.name.slice(0, 2).toUpperCase()}
  </span>
{/if}
