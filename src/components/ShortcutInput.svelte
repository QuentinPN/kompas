<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { t } from '../lib/i18n';
  import { comboFromKeyboardEvent } from '../lib/shortcut_format';

  let {
    label,
    value,
    failed = false,
    onChange,
  }: {
    label: string;
    /** Combinaison au format accélérateur Tauri, `null` = désactivé. */
    value: string | null;
    /** Le système a refusé cette combinaison. */
    failed?: boolean;
    onChange: (combo: string | null) => void;
  } = $props();

  let capturing = $state(false);

  function onKeydown(e: KeyboardEvent) {
    if (!capturing) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.repeat) return;
    const plainEscape = e.code === 'Escape' && !(e.ctrlKey || e.altKey || e.shiftKey || e.metaKey);
    if (plainEscape) {
      capturing = false;
      return;
    }
    const combo = comboFromKeyboardEvent(e);
    if (combo === null) return;
    capturing = false;
    onChange(combo);
  }
</script>

<div class="flex items-center gap-1">
  <button
    type="button"
    class="h-7 min-w-0 flex-1 truncate rounded-md border px-2 text-left text-xs transition-colors focus-visible:outline-2 focus-visible:outline-accent {capturing
      ? 'border-accent bg-accent/10 text-accent'
      : failed
        ? 'border-red-400/60 bg-white/5 text-red-300'
        : 'border-white/10 bg-white/5 hover:bg-white/10'}"
    aria-label={t('settings.shortcut.edit', { label })}
    onclick={() => (capturing = true)}
    onkeydown={onKeydown}
    onblur={() => (capturing = false)}
  >
    {#if capturing}
      {t('settings.shortcut.capture')}
    {:else if value}
      <kbd class="font-sans">{value}</kbd>
    {:else}
      <span class="text-text/50">{t('settings.shortcut.none')}</span>
    {/if}
  </button>
  <button
    type="button"
    class="grid size-7 shrink-0 place-items-center rounded-md text-text/60 transition-colors hover:bg-white/10 hover:text-text focus-visible:outline-2 focus-visible:outline-accent disabled:invisible"
    aria-label={t('settings.shortcut.clear', { label })}
    title={t('settings.shortcut.clear', { label })}
    disabled={value === null}
    onclick={() => onChange(null)}
  >
    <X size={14} />
  </button>
</div>
