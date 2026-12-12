<script lang="ts">
  import { t } from '../lib/i18n';
  import { installAvailableUpdate, updater } from '../lib/state/updater.svelte';

  const visible = $derived(
    (updater.status === 'available' || updater.status === 'installing') && !updater.dismissed,
  );
</script>

{#if visible}
  <div
    class="flex items-center gap-2 border-t border-white/10 bg-accent/15 px-3 py-1.5 text-xs"
    role="status"
  >
    <span class="min-w-0 flex-1 truncate">
      {#if updater.status === 'installing'}
        {updater.percent === null
          ? t('update.installing')
          : t('update.downloading', { percent: updater.percent })}
      {:else}
        {t('update.available', { version: updater.version ?? '' })}
      {/if}
    </span>
    {#if updater.status === 'available'}
      <button
        type="button"
        class="h-6 rounded-md bg-accent px-2 font-semibold text-accent-ink hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
        onclick={installAvailableUpdate}
      >
        {t('update.install')}
      </button>
      <button
        type="button"
        class="h-6 rounded-md px-1.5 text-text/60 hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
        onclick={() => (updater.dismissed = true)}
      >
        {t('update.later')}
      </button>
    {/if}
  </div>
{/if}
