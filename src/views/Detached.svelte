<script lang="ts">
  import ArrowDownToLine from '@lucide/svelte/icons/arrow-down-to-line';
  import Pin from '@lucide/svelte/icons/pin';
  import PinOff from '@lucide/svelte/icons/pin-off';
  import X from '@lucide/svelte/icons/x';
  import GuideView from '../components/GuideView.svelte';
  import Toast from '../components/Toast.svelte';
  import { t } from '../lib/i18n';
  import {
    app,
    attachTab,
    closeTab,
    guideName,
    interact,
    settings,
    tabRef,
    updateSettings,
  } from '../lib/state';

  // Fenêtre d'un guide détaché : barre compacte (titre, badge, 📌, ⤓, ✕) et lecteur compact.
  let { tabId }: { tabId: string } = $props();

  const tab = $derived(app.state.tabs.detached.find((t) => t.id === tabId));
  const ref = $derived(tabRef(tabId));
  const pinned = $derived(settings().alwaysOnTop);
  const title = $derived(
    tab ? (guideName(tab.guideId) ?? t('reader.guideFallback', { id: tab.guideId })) : '',
  );

  const button =
    'grid size-6 shrink-0 place-items-center rounded-md transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-accent';
</script>

<svelte:head><title>{title || t('app.title')}</title></svelte:head>

<div
  class="flex h-full flex-col overflow-hidden rounded-app border border-white/10 bg-surface text-text"
>
  {#if app.ready && tab}
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <header
      data-tauri-drag-region
      class="flex h-8 shrink-0 items-center gap-0.5 bg-white/[0.03] pr-1 pl-2.5"
      onpointerdown={() => interact(ref)}
    >
      <span data-tauri-drag-region class="min-w-0 flex-1 truncate text-xs font-semibold">
        {title}
      </span>
      <button
        type="button"
        class="{button} {pinned ? 'bg-accent text-accent-ink' : 'text-text/70 hover:text-text'}"
        aria-pressed={pinned}
        aria-label={pinned ? t('titlebar.unpin') : t('titlebar.pin')}
        title={pinned ? t('titlebar.unpin') : t('titlebar.pin')}
        onclick={() => updateSettings({ alwaysOnTop: !pinned })}
      >
        {#if pinned}<Pin size={13} />{:else}<PinOff size={13} />{/if}
      </button>
      <button
        type="button"
        class="{button} text-text/70 hover:text-text"
        aria-label={t('reader.attach')}
        title={t('reader.attach')}
        onclick={() => attachTab(tabId)}
      >
        <ArrowDownToLine size={13} />
      </button>
      <button
        type="button"
        class="{button} text-text/70 hover:bg-red-500/80! hover:text-text"
        aria-label={t('reader.closeTab')}
        title={t('reader.closeTab')}
        onclick={() => closeTab(tabId)}
      >
        <X size={13} />
      </button>
    </header>
    <GuideView {tabId} compact />
  {/if}
</div>
<Toast />
