<script lang="ts">
  import BookOpen from '@lucide/svelte/icons/book-open';
  import CalendarDays from '@lucide/svelte/icons/calendar-days';
  import MapPinned from '@lucide/svelte/icons/map-pinned';
  import Settings from '@lucide/svelte/icons/settings';
  import Wrench from '@lucide/svelte/icons/wrench';
  import type { Component } from 'svelte';
  import { t } from '../lib/i18n';
  import { navigate, router, type View } from '../lib/router.svelte';

  const tabs: { view: View; label: string; icon: Component<{ size?: number }> }[] = [
    { view: 'guides', label: 'nav.guides', icon: BookOpen },
    { view: 'tools', label: 'nav.tools', icon: Wrench },
    { view: 'almanax', label: 'nav.almanax', icon: CalendarDays },
    { view: 'hunt', label: 'nav.hunt', icon: MapPinned },
    { view: 'settings', label: 'nav.settings', icon: Settings },
  ];
</script>

<nav class="flex shrink-0 border-t border-white/10" aria-label={t('nav.label')}>
  {#each tabs as tab (tab.view)}
    <!-- Le lecteur s'ouvre depuis Guides : l'onglet reste allumé pendant la lecture. -->
    {@const active =
      router.view === tab.view || (tab.view === 'guides' && router.view === 'reader')}
    <button
      type="button"
      class="flex flex-1 flex-col items-center gap-0.5 py-1.5 text-[11px] transition-colors hover:bg-white/5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-accent {active
        ? 'text-accent'
        : 'text-text/60'}"
      aria-current={active ? 'page' : undefined}
      onclick={() => navigate(tab.view)}
    >
      <tab.icon size={18} />
      {t(tab.label)}
    </button>
  {/each}
</nav>
