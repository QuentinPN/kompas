<script lang="ts">
  // En-tête d'une fiche (boss, compagnon) : retour à la liste, image, nom et sous-titre.
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import Avatar from './Avatar.svelte';

  let {
    item,
    subtitle,
    color,
    backLabel,
    onBack,
  }: {
    item: { name: string; img: string | null };
    subtitle?: string;
    /** Fond des initiales quand l'image manque. */
    color?: string;
    backLabel: string;
    onBack: () => void;
  } = $props();
</script>

<header class="flex items-center gap-2.5 rounded-xl bg-white/[0.05] p-2">
  <button
    type="button"
    class="grid size-7 shrink-0 place-items-center rounded-md text-text/70 hover:bg-white/10 hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
    aria-label={backLabel}
    title={backLabel}
    onclick={onBack}
  >
    <ChevronLeft size={16} />
  </button>
  <Avatar {item} size="lg" {color} />
  <div class="min-w-0 flex-1">
    <h2 class="text-[13px] leading-tight font-semibold">{item.name}</h2>
    {#if subtitle}
      <p class="text-[11px] text-text/55">{subtitle}</p>
    {/if}
  </div>
</header>
