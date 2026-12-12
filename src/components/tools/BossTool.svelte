<script module lang="ts">
  import { gameData } from '../../lib/game_data/state.svelte';
  import type { Boss, BossKind } from '../../lib/tools/bosses';
  import { loadBosses } from './game_files';
  import type { Loadable } from './loadable';

  // Liste, filtres et boss affiché : survivent à la fermeture de l'outil et au changement d'onglet.
  let list = $state<Loadable<Boss[]>>({ status: 'loading' });
  let selectedId = $state<number | null>(null);
  let query = $state('');
  let kind = $state<BossKind | null>(null);
  let loadedRevision = -1;

  function load(): void {
    loadedRevision = gameData.revision;
    list = { status: 'loading' };
    loadBosses().then(
      (data) => (list = { status: 'ok', data }),
      (error: unknown) => {
        console.error(error);
        list = { status: 'error' };
      },
    );
  }
</script>

<script lang="ts">
  import { t } from '../../lib/i18n';
  import { BOSS_KINDS, filterBosses } from '../../lib/tools/bosses';
  import Avatar from './Avatar.svelte';
  import BossSheet from './BossSheet.svelte';
  import LoadError from './LoadError.svelte';
  import SearchInput from './SearchInput.svelte';
  import Skeleton from './Skeleton.svelte';

  const CHIPS: readonly (BossKind | null)[] = [null, ...BOSS_KINDS];

  // Nouvelle version des données : la liste est relue.
  $effect(() => {
    if (gameData.revision !== loadedRevision) load();
  });

  const bosses = $derived(list.status === 'ok' ? list.data : []);
  const selected = $derived(bosses.find((b) => b.id === selectedId));
  const results = $derived(filterBosses(bosses, query, kind));
  const firstLevel = (boss: Boss) => boss.grades[0]?.level;
</script>

{#if selected}
  {#key selected.id}
    <BossSheet boss={selected} onBack={() => (selectedId = null)} />
  {/key}
{:else}
  <SearchInput bind:value={query} placeholder={t('boss.search')} />
  <div class="flex flex-wrap gap-1" role="group" aria-label={t('boss.kinds')}>
    {#each CHIPS as chip (chip ?? 'all')}
      <button
        type="button"
        class="rounded-full px-2 py-0.5 text-[10.5px] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent {chip ===
        kind
          ? 'bg-accent font-bold text-accent-ink'
          : 'bg-white/[0.07] text-text/80 hover:bg-white/[0.12]'}"
        aria-pressed={chip === kind}
        onclick={() => (kind = chip)}
      >
        {chip === null ? t('boss.allKinds') : t(`boss.kinds.${chip}`)}
      </button>
    {/each}
  </div>

  {#if list.status === 'loading'}
    <Skeleton label={t('boss.loading')} rows={4} height="h-11" />
  {:else if list.status === 'error'}
    <LoadError message={t('boss.error')} onretry={load} />
  {:else if results.length === 0}
    <p class="px-0.5 text-[12px] text-text/60">{t('boss.noResults')}</p>
  {:else}
    <ul class="flex flex-col gap-1">
      {#each results as boss (boss.id)}
        <li>
          <button
            type="button"
            class="flex w-full items-center gap-2.5 rounded-lg bg-white/[0.035] px-2 py-1.5 text-left hover:bg-white/[0.07] focus-visible:outline-2 focus-visible:outline-accent"
            onclick={() => (selectedId = boss.id)}
          >
            <Avatar item={boss} size="sm" />
            <span class="min-w-0 flex-1 truncate text-[12.5px] font-medium">{boss.name}</span>
            {#if firstLevel(boss) != null}
              <span class="shrink-0 text-[11px] text-text/55">
                {t('boss.level', {
                  kind: t(`boss.kind.${boss.kind}`),
                  level: firstLevel(boss) ?? '',
                })}
              </span>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
{/if}
