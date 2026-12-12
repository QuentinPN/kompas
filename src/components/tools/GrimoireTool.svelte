<script module lang="ts">
  import {
    loadBreeds,
    loadClassSpells,
    type Breed,
    type SpellPair,
  } from '../../lib/tools/grimoire';
  import type { Element } from '../../lib/tools/boss_calc';

  type Loadable<T> = { status: 'loading' } | { status: 'error' } | { status: 'ok'; data: T };

  // Classes, sorts chargés, classe choisie et filtres : survivent à la fermeture de l'outil et au
  // changement d'onglet, pour toute la session.
  let breeds = $state<Loadable<Breed[]>>({ status: 'loading' });
  let classes = $state<Record<number, Loadable<SpellPair[]>>>({});
  let selectedId = $state<number | null>(null);
  let query = $state('');
  let element = $state<Element | null>(null);
  let openSpell = $state<string | null>(null);
  let searchRunning = $state(false);
  let searchStarted = false;
  const pending = new Map<number, Promise<void>>();

  function loadBreedList(): void {
    breeds = { status: 'loading' };
    loadBreeds({ onUpdate: (data) => (breeds = { status: 'ok', data }) }).then(
      (data) => (breeds = { status: 'ok', data }),
      (error: unknown) => {
        console.error(error);
        breeds = { status: 'error' };
      },
    );
  }

  /** Sorts d'une classe ; un chargement déjà en cours est partagé. */
  function loadClass(breedId: number): Promise<void> {
    if (classes[breedId]?.status === 'ok') return Promise.resolve();
    const running = pending.get(breedId);
    if (running) return running;
    classes[breedId] = { status: 'loading' };
    const set = (data: SpellPair[]): void => {
      classes[breedId] = { status: 'ok', data };
    };
    const done = loadClassSpells(breedId, { onUpdate: set })
      .then(set, (error: unknown) => {
        console.error(error);
        classes[breedId] = { status: 'error' };
      })
      .finally(() => pending.delete(breedId));
    pending.set(breedId, done);
    return done;
  }

  /**
   * Toutes les classes, une à la fois : la file DofusDB étant FIFO, une classe choisie pendant ce
   * chargement passe après la seule requête en cours. Une classe en échec n'arrête pas les autres.
   */
  async function loadAllClasses(list: readonly Breed[]): Promise<void> {
    searchRunning = true;
    for (const breed of list) await loadClass(breed.id);
    searchRunning = false;
  }

  function selectClass(breedId: number): void {
    selectedId = breedId;
    openSpell = null;
    void loadClass(breedId);
  }
</script>

<script lang="ts">
  import RotateCw from '@lucide/svelte/icons/rotate-cw';
  import Search from '@lucide/svelte/icons/search';
  import { t } from '../../lib/i18n';
  import { fold } from '../../lib/library';
  import { ELEMENTS } from '../../lib/tools/boss_calc';
  import { filterPairs, searchSpells, type Spell } from '../../lib/tools/grimoire';
  import Avatar from './Avatar.svelte';
  import SpellButton from './SpellButton.svelte';
  import SpellDetails from './SpellDetails.svelte';

  const MAX_RESULTS = 50;
  const CHIPS: readonly (Element | null)[] = [null, ...ELEMENTS.map((e) => e.id)];

  if (breeds.status !== 'ok') loadBreedList();

  const breedList = $derived(breeds.status === 'ok' ? breeds.data : []);
  const breedById = $derived(new Map(breedList.map((b) => [b.id, b])));
  const searching = $derived(fold(query.trim()).length >= 2);
  const selected = $derived(selectedId === null ? undefined : classes[selectedId]);
  const pairs = $derived(selected?.status === 'ok' ? filterPairs(selected.data, element) : []);
  const loadedCount = $derived(breedList.filter((b) => classes[b.id]?.status === 'ok').length);
  const failedCount = $derived(breedList.filter((b) => classes[b.id]?.status === 'error').length);
  const hits = $derived.by(() => {
    if (!searching) return [];
    const loaded = breedList.flatMap((b) => {
      const entry = classes[b.id];
      return entry?.status === 'ok' ? [[b.id, entry.data] as const] : [];
    });
    return searchSpells(loaded, query, element);
  });

  // La recherche porte sur toutes les classes : on charge les autres à la première requête.
  $effect(() => {
    if (searching && !searchStarted && breeds.status === 'ok') {
      searchStarted = true;
      void loadAllClasses(breeds.data);
    }
  });

  const detailsId = (key: string) => `grimoire-spell-${key}`;
  const toggle = (key: string) => (openSpell = openSpell === key ? null : key);
</script>

{#snippet retry(onclick: () => void)}
  <button
    type="button"
    class="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-[12px] font-semibold text-accent-ink hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    {onclick}
  >
    <RotateCw size={14} />
    {t('grimoire.retry')}
  </button>
{/snippet}

{#snippet skeleton(label: string, rows: number, height: string)}
  <div class="flex animate-pulse flex-col gap-1.5" role="status" aria-label={label}>
    {#each Array.from({ length: rows }, (_, i) => i) as i (i)}
      <div class="{height} rounded-lg bg-white/[0.06]"></div>
    {/each}
  </div>
{/snippet}

{#snippet spellItem(spell: Spell, key: string, subtitle?: string)}
  <SpellButton
    {spell}
    {subtitle}
    expanded={openSpell === key}
    detailsId={detailsId(key)}
    onclick={() => toggle(key)}
  />
{/snippet}

<label class="flex items-center gap-2 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[12px]">
  <Search size={14} class="shrink-0 text-text/50" />
  <input
    type="search"
    bind:value={query}
    placeholder={t('grimoire.search')}
    aria-label={t('grimoire.search')}
    class="min-w-0 flex-1 bg-transparent outline-none placeholder:text-text/50 select-text"
  />
</label>

{#if breeds.status === 'loading'}
  {@render skeleton(t('grimoire.loadingClasses'), 2, 'h-10')}
{:else if breeds.status === 'error'}
  <div class="flex flex-col items-start gap-2">
    <p class="text-[12px] text-text/70" role="alert">{t('grimoire.error')}</p>
    {@render retry(loadBreedList)}
  </div>
{:else}
  {#if !searching}
    <ul class="grid grid-cols-5 gap-1" aria-label={t('grimoire.classes')}>
      {#each breeds.data as breed (breed.id)}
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
    {#if searchRunning}
      <p class="px-0.5 text-[11px] text-text/60" role="status">
        {t('grimoire.searching', { n: loadedCount, m: breeds.data.length })}
      </p>
    {:else if failedCount > 0}
      <div class="flex items-center justify-between gap-2 px-0.5">
        <p class="text-[11px] text-text/60" role="alert">
          {t('grimoire.searchIncomplete', { n: failedCount })}
        </p>
        {@render retry(() => void loadAllClasses(breedList))}
      </div>
    {/if}
    {#if hits.length === 0 && !searchRunning}
      <p class="px-0.5 text-[12px] text-text/60">{t('grimoire.noResults')}</p>
    {:else}
      <ul class="flex flex-col gap-1">
        {#each hits.slice(0, MAX_RESULTS) as hit (`${hit.breedId}:${hit.spell.id}`)}
          {@const key = `${hit.breedId}:${hit.spell.id}`}
          <li class="rounded-lg bg-white/[0.05] p-1">
            {@render spellItem(hit.spell, key, breedById.get(hit.breedId)?.name)}
            {#if openSpell === key}
              <SpellDetails spell={hit.spell} id={detailsId(key)} />
            {/if}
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
  {:else if !selected || selected.status === 'loading'}
    {@render skeleton(t('grimoire.loadingSpells'), 4, 'h-12')}
  {:else if selected.status === 'error'}
    <div class="flex flex-col items-start gap-2">
      <p class="text-[12px] text-text/70" role="alert">{t('grimoire.spellsError')}</p>
      {@render retry(() => selectedId !== null && selectClass(selectedId))}
    </div>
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
