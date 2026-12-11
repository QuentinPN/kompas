<script lang="ts">
  import ChevronLeft from '@lucide/svelte/icons/chevron-left';
  import ChevronRight from '@lucide/svelte/icons/chevron-right';
  import { t } from '../lib/i18n';

  // Gros boutons Préc. / Suiv. en pied de lecteur ; `compact` : icônes seules (fenêtre détachée).
  let {
    index,
    count,
    compact = false,
    onPrevious,
    onNext,
  }: {
    index: number;
    count: number;
    compact?: boolean;
    onPrevious: () => void;
    onNext: () => void;
  } = $props();

  const base =
    'flex flex-1 items-center justify-center gap-1 rounded-lg font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-40';
  const size = $derived(compact ? 'py-1.5' : 'py-2.5');
</script>

<nav class="flex shrink-0 gap-2 border-t border-white/5 p-2">
  <button
    type="button"
    class="{base} {size} bg-white/5 hover:bg-white/10 disabled:hover:bg-white/5"
    aria-label={t('reader.previousStep')}
    disabled={index <= 0}
    onclick={onPrevious}
  >
    <ChevronLeft size={18} />{#if !compact}{t('reader.previous')}{/if}
  </button>
  <button
    type="button"
    class="{base} {size} bg-accent text-accent-ink hover:brightness-110"
    aria-label={t('reader.nextStep')}
    disabled={index >= count - 1}
    onclick={onNext}
  >
    {#if !compact}{t('reader.next')}{/if}<ChevronRight size={18} />
  </button>
</nav>
