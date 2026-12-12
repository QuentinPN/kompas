<script module lang="ts">
  import { gameData } from '../../lib/game_data/state.svelte';
  import { companionSpells, type Companion } from '../../lib/tools/companions';
  import type { Grimoire } from '../../lib/tools/grimoire';
  import { loadCompanions, loadGrimoire } from './game_files';
  import type { Loadable } from './loadable';

  // Compagnons (et grimoire pour leurs sorts), compagnon affiché et recherche : survivent à la
  // fermeture de l'outil et au changement d'onglet, pour toute la session.
  let list = $state.raw<Loadable<{ companions: Companion[]; grimoire: Grimoire }>>({
    status: 'loading',
  });
  let selectedId = $state<number | null>(null);
  let query = $state('');
  let loadedRevision = -1;

  function loadList(): void {
    loadedRevision = gameData.revision;
    list = { status: 'loading' };
    Promise.all([loadCompanions(), loadGrimoire()]).then(
      ([companions, grimoire]) => (list = { status: 'ok', data: { companions, grimoire } }),
      (error: unknown) => {
        console.error(error);
        list = { status: 'error' };
      },
    );
  }
</script>

<script lang="ts">
  import { t } from '../../lib/i18n';
  import { filterByName } from '../../lib/library';
  import Avatar from './Avatar.svelte';
  import CompanionSheet from './CompanionSheet.svelte';
  import LoadError from './LoadError.svelte';
  import SearchInput from './SearchInput.svelte';
  import Skeleton from './Skeleton.svelte';

  const COLOR = '#6b5a2f';

  // Nouvelle version des données : la liste est relue.
  $effect(() => {
    if (gameData.revision !== loadedRevision) loadList();
  });

  const companions = $derived(list.status === 'ok' ? list.data.companions : []);
  const selected = $derived(companions.find((c) => c.id === selectedId));
  const results = $derived(filterByName(companions, query));
</script>

{#if selected && list.status === 'ok'}
  {#key selected.id}
    <CompanionSheet
      companion={selected}
      spells={companionSpells(list.data.grimoire, selected)}
      color={COLOR}
      onBack={() => (selectedId = null)}
    />
  {/key}
{:else}
  <SearchInput bind:value={query} placeholder={t('companions.search')} />

  {#if list.status === 'loading'}
    <Skeleton label={t('companions.loading')} rows={3} height="h-16" />
  {:else if list.status === 'error'}
    <LoadError message={t('companions.error')} onretry={loadList} />
  {:else if results.length === 0}
    <p class="px-0.5 text-[12px] text-text/60">{t('companions.noResults')}</p>
  {:else}
    <ul class="grid grid-cols-4 gap-1" aria-label={t('companions.list')}>
      {#each results as companion (companion.id)}
        <li>
          <button
            type="button"
            class="flex w-full flex-col items-center gap-1 rounded-lg bg-white/[0.05] px-0.5 py-1.5 hover:bg-white/[0.09] focus-visible:outline-2 focus-visible:outline-accent"
            onclick={() => (selectedId = companion.id)}
          >
            <Avatar item={companion} size="lg" color={COLOR} />
            <span class="w-full truncate text-center text-[10px] leading-tight text-text/80">
              {companion.name}
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
{/if}
