<script module lang="ts">
  import { gameData } from '../../lib/game_data/state.svelte';
  import type { Element } from '../../lib/tools/boss_calc';
  import { classSpells, type Grimoire, type SpellPair } from '../../lib/tools/grimoire';
  import { loadGrimoire } from './game_files';
  import type { Loadable } from './loadable';

  // Grimoire chargé, classe choisie et filtres : survivent à la fermeture de l'outil et au
  // changement d'onglet, pour toute la session.
  let grimoire = $state.raw<Loadable<Grimoire>>({ status: 'loading' });
  let selectedId = $state<number | null>(null);
  let query = $state('');
  let element = $state<Element | null>(null);
  let openSpell = $state<string | null>(null);
  let loadedRevision = -1;
  /** Sorts rendus par classe, pour le grimoire chargé. */
  let rendered = new Map<number, SpellPair[]>();

  function load(): void {
    loadedRevision = gameData.revision;
    grimoire = { status: 'loading' };
    rendered = new Map();
    loadGrimoire().then(
      (data) => (grimoire = { status: 'ok', data }),
      (error: unknown) => {
        console.error(error);
        grimoire = { status: 'error' };
      },
    );
  }

  function spellsOf(data: Grimoire, breedId: number): SpellPair[] {
    let pairs = rendered.get(breedId);
    if (!pairs) {
      pairs = classSpells(data, breedId);
      rendered.set(breedId, pairs);
    }
    return pairs;
  }

  function selectClass(breedId: number): void {
    selectedId = breedId;
    openSpell = null;
  }
</script>

<script lang="ts">
  import { t } from '../../lib/i18n';
  import { fold } from '../../lib/library';
  import { ELEMENTS } from '../../lib/tools/boss_calc';
  import { filterPairs, searchSpells, type Spell } from '../../lib/tools/grimoire';
  import Avatar from './Avatar.svelte';
  import LoadError from './LoadError.svelte';
  import SearchInput from './SearchInput.svelte';
  import Skeleton from './Skeleton.svelte';
  import SpellButton from './SpellButton.svelte';
  import SpellDetails from './SpellDetails.svelte';
  import SpellEntry from './SpellEntry.svelte';

  const MAX_RESULTS = 50;
  const CHIPS: readonly (Element | null)[] = [null, ...ELEMENTS.map((e) => e.id)];

  // Nouvelle version des données : le grimoire est relu.
  $effect(() => {
    if (gameData.revision !== loadedRevision) load();
  });

  const data = $derived(grimoire.status === 'ok' ? grimoire.data : null);
  const breedList = $derived(data?.breeds ?? []);
  const breedById = $derived(new Map(breedList.map((b) => [b.id, b])));
  const searching = $derived(fold(query.trim()).length >= 2);
  const pairs = $derived(
    data && selectedId !== null ? filterPairs(spellsOf(data, selectedId), element) : [],
  );
  const hits = $derived.by(() => {
    if (!searching || !data) return [];
    const all = breedList.map((b) => [b.id, spellsOf(data, b.id)] as const);
    return searchSpells(all, query, element);
  });

  const detailsId = (key: string) => `grimoire-spell-${key}`;
  const toggle = (key: string) => (openSpell = openSpell === key ? null : key);
</script>

{#snippet spellItem(spell: Spell, key: string)}
  <SpellButton
    {spell}
    expanded={openSpell === key}
    detailsId={detailsId(key)}
    onclick={() => toggle(key)}
  />
{/snippet}

<SearchInput bind:value={query} placeholder={t('grimoire.search')} />

{#if grimoire.status === 'loading'}
  <Skeleton label={t('grimoire.loadingClasses')} rows={2} height="h-10" />
{:else if grimoire.status === 'error'}
  <LoadError message={t('grimoire.error')} onretry={load} />
{:else}
  {#if !searching}
    <ul class="grid grid-cols-5 gap-1" aria-label={t('grimoire.classes')}>
      {#each breedList as breed (breed.id)}
        <li>
          <button
            type="button"
            class="flex w-full flex-col items-center gap-0.5 rounded-lg bg-white/[0.05] px-0.5 py-1 hover:bg-white/[0.09] focus-visible:outline-2 focus-visible:outline-accent {breed.id ===
            selectedId
              ? 'bg-white/[0.1] outline-2 outline-accent'
              : ''}"
            aria-pressed={breed.id === selectedId}
            onclick={() => selectClass(breed.id)}
          >
            <Avatar item={breed} size="xs" color="#3b2f6b" />
            <span class="w-full truncate text-center text-[9px] leading-tight text-text/80">
              {breed.name}
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}

  <div class="flex flex-wrap gap-1" role="group" aria-label={t('grimoire.elements')}>
    {#each CHIPS as chip (chip ?? 'all')}
      <button
        type="button"
        class="rounded-full px-2 py-0.5 text-[10.5px] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent {chip ===
        element
          ? 'bg-accent font-bold text-accent-ink'
          : 'bg-white/[0.07] text-text/80 hover:bg-white/[0.12]'}"
        aria-pressed={chip === element}
        onclick={() => (element = chip)}
      >
        {chip === null ? t('grimoire.allElements') : t(`boss.element.${chip}`)}
      </button>
    {/each}
  </div>

  {#if searching}
    {#if hits.length === 0}
      <p class="px-0.5 text-[12px] text-text/60">{t('grimoire.noResults')}</p>
    {:else}
      <ul class="flex flex-col gap-1">
        {#each hits.slice(0, MAX_RESULTS) as hit (`${hit.breedId}:${hit.spell.id}`)}
          {@const key = `${hit.breedId}:${hit.spell.id}`}
          <li class="rounded-lg bg-white/[0.05] p-1">
            <SpellEntry
              spell={hit.spell}
              subtitle={breedById.get(hit.breedId)?.name}
              expanded={openSpell === key}
              detailsId={detailsId(key)}
              ontoggle={() => toggle(key)}
            />
          </li>
        {/each}
      </ul>
      {#if hits.length > MAX_RESULTS}
        <p class="px-0.5 text-[11px] text-text/55">
          {t('grimoire.moreResults', { n: hits.length - MAX_RESULTS })}
        </p>
      {/if}
    {/if}
  {:else if selectedId === null}
    <p class="px-0.5 text-[12px] text-text/60">{t('grimoire.pickClass')}</p>
  {:else if pairs.length === 0}
    <p class="px-0.5 text-[12px] text-text/60">{t('grimoire.noResults')}</p>
  {:else}
    <ul class="flex flex-col gap-1">
      {#each pairs as pair (pair.id)}
        <li class="rounded-lg bg-white/[0.05] p-1">
          <div class="grid grid-cols-2 gap-1">
            {#each pair.spells as spell (spell.id)}
              {@render spellItem(spell, `${selectedId}:${spell.id}`)}
            {/each}
          </div>
          {#each pair.spells as spell (spell.id)}
            {#if openSpell === `${selectedId}:${spell.id}`}
              <SpellDetails {spell} id={detailsId(`${selectedId}:${spell.id}`)} />
            {/if}
          {/each}
        </li>
      {/each}
    </ul>
  {/if}
{/if}
