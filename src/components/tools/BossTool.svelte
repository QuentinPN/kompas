<script module lang="ts">
  import { loadBosses, type Boss } from '../../lib/tools/bosses';

  type ListState = { status: 'loading' } | { status: 'error' } | { status: 'ok'; bosses: Boss[] };

  // Liste et boss affiché : survivent à la fermeture de l'outil et au changement d'onglet.
  let list = $state<ListState>({ status: 'loading' });
  let selectedId = $state<number | null>(null);
  let query = $state('');
  let requested = false;

  function load(): void {
    requested = true;
    list = { status: 'loading' };
    loadBosses({ onUpdate: (bosses) => (list = { status: 'ok', bosses }) }).then(
      (bosses) => (list = { status: 'ok', bosses }),
      (error: unknown) => {
        console.error(error);
        list = { status: 'error' };
      },
    );
  }
</script>

<script lang="ts">
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import Search from '@lucide/svelte/icons/search';
  import { t } from '../../lib/i18n';
  import { filterBosses } from '../../lib/tools/bosses';
  import BossAvatar from './BossAvatar.svelte';
  import BossSheet from './BossSheet.svelte';

  if (!requested) load();

  const bosses = $derived(list.status === 'ok' ? list.bosses : []);
  const selected = $derived(bosses.find((b) => b.id === selectedId));
  const results = $derived(filterBosses(bosses, query));
  const firstLevel = (boss: Boss) => boss.grades[0]?.level;
</script>

{#if selected}
  {#key selected.id}
    <BossSheet boss={selected} onBack={() => (selectedId = null)} />
  {/key}
{:else}
  <label class="flex items-center gap-2 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[12px]">
    <Search size={14} class="shrink-0 text-text/50" />
    <input
      type="search"
      bind:value={query}
      placeholder={t('boss.search')}
      aria-label={t('boss.search')}
      class="min-w-0 flex-1 bg-transparent outline-none placeholder:text-text/50 select-text"
    />
  </label>

  {#if list.status === 'loading'}
    <div class="flex animate-pulse flex-col gap-1.5" role="status" aria-label={t('boss.loading')}>
      {#each [0, 1, 2, 3] as i (i)}
        <div class="h-11 rounded-lg bg-white/[0.06]"></div>
      {/each}
    </div>
  {:else if list.status === 'error'}
    <div class="flex flex-col items-start gap-2">
      <p class="text-[12px] text-text/70" role="alert">{t('boss.error')}</p>
      <button
        type="button"
        class="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-semibold text-accent-ink hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        onclick={load}
      >
        <RotateCw size={14} />
        {t('boss.retry')}
      </button>
    </div>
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
            <BossAvatar {boss} size="sm" />
            <span class="min-w-0 flex-1 truncate text-[12.5px] font-medium">{boss.name}</span>
            {#if firstLevel(boss) != null}
              <span class="shrink-0 text-[11px] text-text/55">
                {t('boss.level', { level: firstLevel(boss) ?? '' })}
              </span>
            {/if}
          </button>
        </li>
      {/each}
    </ul>
  {/if}
{/if}
