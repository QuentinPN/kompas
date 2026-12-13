<script lang="ts">
  // Fantôme d'un onglet glissé hors de la fenêtre (voir platform/window.ts) : même aspect que l'onglet
  // actif de TabStrip, un peu translucide. Fenêtre transparente aux clics, sans état d'application.
  let { title }: { title: string } = $props();
</script>

<svelte:head><title>{title}</title></svelte:head>

<div
  class="flex h-full items-center rounded-lg border border-white/10 bg-[rgb(17_20_28)] px-2.5 text-[11px] text-text opacity-85 shadow-[inset_0_2px_0_var(--accent)]"
>
  <span class="truncate">{title}</span>
</div>
