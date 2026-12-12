<script module lang="ts">
  import { gameData } from '../../lib/game_data/state.svelte';
  import type { ListId, TourList } from '../../lib/tools/world_tour';
  import { loadTourLists } from './game_files';
  import type { Loadable } from './loadable';

  type Filter = 'all' | 'todo' | 'done';

  // Listes, liste affichée et filtre : survivent à la fermeture de l'outil et au changement d'onglet.
  let lists = $state.raw<Loadable<TourList[]>>({ status: 'loading' });
  let listId = $state<ListId>('metag');
  let filter = $state<Filter>('all');
  let loadedRevision = -1;

  function load(): void {
    loadedRevision = gameData.revision;
    lists = { status: 'loading' };
    loadTourLists().then(
      (data) => (lists = { status: 'ok', data }),
      (error: unknown) => {
        console.error(error);
        lists = { status: 'error' };
      },
    );
  }
</script>

<script lang="ts">
  import Check from '@lucide/svelte/icons/check';
  import { t } from '../../lib/i18n';
  import { travelCommand } from '../../lib/positions';
  import {
    activeProfile,
    copyWithToast,
    guides,
    loadGuide,
    openGuide,
    setChecklistItems,
  } from '../../lib/state';
  import { checklistOverrides } from '../../lib/storage/profiles';
  import {
    SUGGESTING_LISTS,
    indexGuide,
    itemStatus,
    type GuideHit,
    type IndexedGuide,
    type ItemStatus,
    type TourItem,
  } from '../../lib/tools/world_tour';
  import type { Guide, Pos } from '../../lib/types';
  import LoadError from './LoadError.svelte';
  import Skeleton from './Skeleton.svelte';

  const FILTERS: readonly Filter[] = ['all', 'todo', 'done'];

  // Nouvelle version des données : les listes sont relues.
  $effect(() => {
    if (gameData.revision !== loadedRevision) load();
  });

  // Guides téléchargés, relus à chaque changement du cache local.
  let downloaded = $state.raw<Guide[]>([]);
  $effect(() => {
    const ids = guides.cached.map((g) => g.id);
    void guides.version;
    let stale = false;
    Promise.all(ids.map((id) => loadGuide(id).catch(() => null))).then((loaded) => {
      if (!stale) downloaded = loaded.filter((g): g is Guide => g !== null);
    });
    return () => (stale = true);
  });

  const available = $derived(lists.status === 'ok' ? lists.data : []);
  const current = $derived(available.find((l) => l.id === listId) ?? available[0]);
  const profile = $derived(activeProfile());
  const indexed = $derived<IndexedGuide[]>(
    downloaded.map((g) => ({
      id: g.id,
      name: g.name,
      index: indexGuide(g),
      progress: profile.progress[g.id],
    })),
  );
  const statuses = $derived.by(() => {
    const overrides = current ? checklistOverrides(profile, current.id) : {};
    const suggest = current ? SUGGESTING_LISTS.has(current.id) : false;
    return new Map<string, ItemStatus>(
      (current?.items ?? []).map((item) => [
        item.key,
        itemStatus(item, indexed, overrides[item.key], suggest),
      ]),
    );
  });
  const doneCount = $derived([...statuses.values()].filter((s) => s.done).length);
  const total = $derived(current?.items.length ?? 0);
  const suggestedKeys = $derived(
    [...statuses].filter(([, s]) => !s.done && s.suggested).map(([key]) => key),
  );

  const statusOf = (item: TourItem) => statuses.get(item.key) as ItemStatus;
  const shown = (item: TourItem) => filter === 'all' || (filter === 'done') === statusOf(item).done;
  const sections = $derived.by(() => {
    if (!current) return [];
    const byKey = new Map(current.items.map((i) => [i.key, i]));
    const groups = current.groups ?? [{ id: '', name: '', keys: current.items.map((i) => i.key) }];
    return groups
      .map((g) => ({
        ...g,
        items: g.keys.flatMap((k) => byKey.get(k) ?? []).filter(shown),
      }))
      .filter((g) => g.items.length > 0);
  });

  function toggle(item: TourItem): void {
    if (current) setChecklistItems(current.id, [item.key], statusOf(item).done ? null : true);
  }

  function validateSuggested(): void {
    if (current) setChecklistItems(current.id, suggestedKeys, true);
  }

  function copyTravel(pos: Pos): void {
    const text = travelCommand(pos);
    void copyWithToast(text, t('reader.copied', { text }));
  }

  const openHit = (hit: GuideHit) =>
    openGuide(hit.guideId, { stepId: hit.stepId, step: hit.step + 1 });

  function details(item: TourItem): string {
    const parts = [
      item.dungeon,
      item.minLevel !== null ? t('worldTour.level', { level: item.minLevel }) : null,
      item.stone,
    ];
    return parts.filter((p) => p !== null).join(' · ');
  }
</script>

{#if lists.status === 'loading'}
  <Skeleton label={t('worldTour.loading')} rows={5} height="h-11" />
{:else if lists.status === 'error'}
  <LoadError message={t('worldTour.error')} onretry={load} />
{:else if !current}
  <p class="px-0.5 text-[12px] text-text/60" role="status">{t('worldTour.updating')}</p>
{:else}
  <div class="flex rounded-lg bg-white/[0.06] p-0.5" role="group" aria-label={t('worldTour.lists')}>
    {#each available as list (list.id)}
      <button
        type="button"
        class="min-w-0 flex-1 truncate rounded-md px-1 py-1 text-[11px] focus-visible:outline-2 focus-visible:outline-accent {list.id ===
        current.id
          ? 'bg-white/[0.14] font-semibold text-text'
          : 'text-text/65 hover:text-text'}"
        aria-pressed={list.id === current.id}
        onclick={() => (listId = list.id)}
      >
        {t(`worldTour.list.${list.id}`)}
      </button>
    {/each}
  </div>

  <div class="flex items-center gap-2 px-0.5">
    <span
      class="shrink-0 text-[13px] font-semibold tabular-nums"
      aria-label={t('worldTour.progressLabel', { done: doneCount, total })}
    >
      {t('worldTour.progress', { done: doneCount, total })}
    </span>
    <div class="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
      <div
        class="h-full rounded-full bg-accent transition-[width]"
        style:width="{total > 0 ? (doneCount / total) * 100 : 0}%"
      ></div>
    </div>
  </div>

  <div class="flex flex-wrap items-center gap-1" role="group" aria-label={t('worldTour.filters')}>
    {#each FILTERS as f (f)}
      <button
        type="button"
        class="rounded-full px-2 py-0.5 text-[10.5px] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent {f ===
        filter
          ? 'bg-accent font-bold text-accent-ink'
          : 'bg-white/[0.07] text-text/80 hover:bg-white/[0.12]'}"
        aria-pressed={f === filter}
        onclick={() => (filter = f)}
      >
        {t(`worldTour.filter.${f}`)}
      </button>
    {/each}
    {#if suggestedKeys.length > 0}
      <button
        type="button"
        class="ml-auto rounded-full border border-dashed border-accent px-2 py-0.5 text-[10.5px] text-accent hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent"
        onclick={validateSuggested}
      >
        {t('worldTour.validateAll', { n: suggestedKeys.length })}
      </button>
    {/if}
  </div>

  {#if sections.length === 0}
    <p class="px-0.5 text-[12px] text-text/60">
      {t(filter === 'done' ? 'worldTour.empty.done' : 'worldTour.empty.todo')}
    </p>
  {/if}

  {#each sections as section (section.id)}
    {#if section.name}
      <h3 class="mt-1 px-0.5 text-[10px] tracking-wider text-text/50 uppercase">
        {section.name}
      </h3>
    {/if}
    <ul class="flex flex-col gap-1">
      {#each section.items as item (item.key)}
        {@const status = statusOf(item)}
        <li class="flex items-center gap-2 rounded-lg bg-white/[0.035] px-2 py-1.5">
          <button
            type="button"
            role="checkbox"
            aria-checked={status.done}
            aria-label={item.name}
            class="grid size-4 shrink-0 place-items-center rounded border-[1.5px] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent {status.done
              ? 'border-accent bg-accent text-accent-ink'
              : status.suggested
                ? 'border-dashed border-accent/60 bg-accent/10 hover:border-accent'
                : 'border-white/35 hover:border-white/60'}"
            onclick={() => toggle(item)}
          >
            {#if status.done}<Check size={11} strokeWidth={3} />{/if}
          </button>
          <div class="min-w-0 flex-1">
            <p class="truncate text-[12px] font-semibold">{item.name}</p>
            <p class="truncate text-[10.5px] text-text/55">{details(item)}</p>
            {#if !status.done}
              {#if status.suggested}
                {@render guideLink(status.suggested, 'worldTour.suggested')}
              {:else if status.next}
                {@render guideLink(status.next, 'worldTour.next')}
              {/if}
            {/if}
          </div>
          {#if item.pos}
            {@const pos = item.pos}
            <button
              type="button"
              class="shrink-0 rounded px-1 text-[10.5px] whitespace-nowrap text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent"
              title={t('worldTour.copyTravel', { x: pos.x, y: pos.y })}
              onclick={() => copyTravel(pos)}
            >
              [{pos.x},{pos.y}]
            </button>
          {:else}
            <span class="shrink-0 text-[10.5px] text-text/45" title={t('worldTour.instanceHint')}>
              {t('worldTour.instance')}
            </span>
          {/if}
        </li>
      {/each}
    </ul>
  {/each}

  {#if current.noCapture.length > 0}
    <p class="px-0.5 text-[10.5px] leading-snug text-text/50">
      {t('worldTour.noCapture', { names: current.noCapture.join(', ') })}
    </p>
  {/if}
  <p class="px-0.5 text-center text-[10px] text-text/45">{t('worldTour.hint')}</p>
{/if}

{#snippet guideLink(hit: GuideHit, key: 'worldTour.suggested' | 'worldTour.next')}
  <button
    type="button"
    class="block max-w-full truncate text-left text-[10px] text-text/55 hover:text-text hover:underline focus-visible:outline-2 focus-visible:outline-accent"
    title={t('worldTour.openStep', { guide: hit.guideName, n: hit.step + 1 })}
    onclick={() => openHit(hit)}
  >
    {t(key, { guide: hit.guideName, n: hit.step + 1 })}
  </button>
{/snippet}
