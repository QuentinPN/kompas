<script module lang="ts">
  import { SvelteMap, SvelteSet } from 'svelte/reactivity';
  import { fetchGuides } from '../lib/api';
  import type { StatusFilter } from '../lib/library';
  import type { GuideStatus, GuideSummary } from '../lib/types';

  type RemoteStatus = Exclude<GuideStatus, 'draft'>;

  // Filtre d'avancement de « Mes guides » : gardé en mémoire pour la session, jamais persisté.
  let statusFilter = $state<StatusFilter>('all');

  // Listes distantes : chargées à la première demande de chaque catégorie, gardées en mémoire
  // pour la session (elles survivent au changement d'onglet). Un échec n'est jamais rejoué tout
  // seul : seul le bouton « Réessayer » relance.
  const remote = new SvelteMap<RemoteStatus, GuideSummary[]>();
  const loading = new SvelteSet<RemoteStatus>();
  const failed = new SvelteSet<RemoteStatus>();

  function loadStatus(status: RemoteStatus, force = false): void {
    if (loading.has(status) || (!force && (remote.has(status) || failed.has(status)))) return;
    loading.add(status);
    failed.delete(status);
    fetchGuides(status)
      .then((list) => remote.set(status, list))
      .catch(() => failed.add(status))
      .finally(() => loading.delete(status));
  }
</script>

<script lang="ts">
  import { onMount } from 'svelte';
  import Search from '@lucide/svelte/icons/search';
  import WifiOff from '@lucide/svelte/icons/wifi-off';
  import Play from '@lucide/svelte/icons/play';
  import BookOpen from '@lucide/svelte/icons/book-open';
  import GuideRow, { type GuideRowModel } from '../components/GuideRow.svelte';
  import { t } from '../lib/i18n';
  import {
    avatarGradient,
    continueEntry,
    filterByStatus,
    filterGuides,
    profileGuides,
    stepProgress,
  } from '../lib/library';
  import {
    activeProfile,
    deleteGuide,
    downloadGuide,
    forgetGuide,
    guides,
    hasUpdate,
    openGuide,
    progressOf,
    refreshCachedGuides,
    settings,
    showToast,
    updateGuide,
  } from '../lib/state';

  type Chip = 'mine' | RemoteStatus;
  type Entry = GuideRowModel & { lang: string };

  const CHIPS: readonly Chip[] = ['mine', 'gp', 'certified', 'public'];
  const STATUS_FILTERS: readonly StatusFilter[] = ['all', 'in_progress', 'done'];

  let chip = $state<Chip>('mine');
  let query = $state('');
  // « Mes guides » : guides du profil actif, ou tous les guides téléchargés.
  let showAll = $state(false);

  const cachedIds = $derived(new Set(guides.cached.map((g) => g.id)));
  const stepCounts = $derived(new Map(guides.cached.map((g) => [g.id, g.stepCount])));

  // Catégories à interroger : celle affichée, et celles des guides téléchargés (pour repérer
  // les mises à jour sans que l'utilisateur ait à les visiter).
  const needed = $derived.by(() => {
    const statuses = new Set<RemoteStatus>();
    if (chip !== 'mine') statuses.add(chip);
    for (const g of guides.cached) if (g.status !== 'draft') statuses.add(g.status);
    return [...statuses];
  });

  $effect(() => {
    for (const status of needed) loadStatus(status);
  });

  onMount(() => {
    void refreshCachedGuides().catch((error: unknown) => console.error(error));
  });

  const remoteUpdatedAt = $derived.by(() => {
    const dates = new Map<number, string>();
    for (const list of remote.values()) for (const g of list) dates.set(g.id, g.updatedAt);
    return dates;
  });

  const mineGuides = $derived(profileGuides(guides.cached, activeProfile()));
  const allView = $derived(chip === 'mine' && showAll);
  const source = $derived<Entry[]>(
    chip === 'mine' ? (showAll ? guides.cached : mineGuides) : (remote.get(chip) ?? []),
  );
  const resume = $derived(
    query.trim() === '' && !allView ? continueEntry(activeProfile(), guides.cached) : null,
  );

  // Les guides déjà téléchargés restent affichés quelle que soit leur langue.
  // Dans « Mes guides », le guide à reprendre n'est pas répété sous la carte « Continuer ».
  const searched = $derived(
    filterGuides(source, { query, lang: chip === 'mine' ? '' : settings().guideLang }),
  );
  // Le filtre d'avancement ne vaut que pour « Mes guides » ; ses effectifs suivent la recherche.
  const byStatus = $derived(
    chip === 'mine'
      ? filterByStatus(searched, statusFilter, activeProfile(), stepCounts)
      : searched,
  );
  const entries = $derived(
    byStatus.filter((guide) => chip !== 'mine' || guide.id !== resume?.guide.id),
  );
  const statusCounts = $derived(
    Object.fromEntries(
      STATUS_FILTERS.map((f) => [
        f,
        filterByStatus(searched, f, activeProfile(), stepCounts).length,
      ]),
    ) as Record<StatusFilter, number>,
  );
  const statusEmpty = $derived(chip === 'mine' && statusFilter !== 'all' && byStatus.length === 0);
  const linkClass =
    'self-center rounded-md px-1.5 py-1 text-[11px] text-text/60 underline-offset-2 hover:text-text hover:underline focus-visible:outline-2 focus-visible:outline-accent';

  const chipLoading = $derived(chip !== 'mine' && loading.has(chip) && !remote.has(chip));
  const offline = $derived(needed.some((status) => failed.has(status)));
  const failedStatuses = $derived(needed.filter((status) => failed.has(status)));

  function retry() {
    for (const status of failedStatuses) loadStatus(status, true);
  }

  async function run(action: () => Promise<unknown>, failure: string) {
    try {
      await action();
    } catch (error) {
      console.error(error);
      showToast(failure);
    }
  }

  const rowUpdate = (id: number) => {
    const remoteDate = remoteUpdatedAt.get(id);
    return remoteDate !== undefined && cachedIds.has(id) && hasUpdate(id, remoteDate);
  };

  const chipClass = (on: boolean) =>
    `rounded-full px-2.5 py-0.5 text-[11px] focus-visible:outline-2 focus-visible:outline-accent ${
      on ? 'bg-accent/20 text-[#5eead4]' : 'bg-white/[0.06] text-text/80 hover:bg-white/10'
    }`;
</script>

<section class="flex flex-col gap-2 p-2.5">
  <label class="flex items-center gap-2 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[12px]">
    <Search size={14} class="shrink-0 text-text/50" />
    <input
      type="search"
      bind:value={query}
      placeholder={t('library.search')}
      aria-label={t('library.search')}
      class="min-w-0 flex-1 bg-transparent outline-none placeholder:text-text/50 select-text"
    />
  </label>

  <div class="flex flex-wrap gap-1.5" role="group" aria-label={t('library.filters')}>
    {#each CHIPS as c (c)}
      <button
        type="button"
        class={chipClass(chip === c)}
        aria-pressed={chip === c}
        onclick={() => {
          chip = c;
          showAll = false;
        }}
      >
        {t(`library.chip.${c}`)}
      </button>
    {/each}
  </div>

  {#if chip === 'mine' && source.length > 0}
    <div
      class="flex gap-0.5 rounded-lg border border-white/10 bg-white/[0.04] p-0.5"
      role="group"
      aria-label={t('library.status.label')}
    >
      {#each STATUS_FILTERS as f (f)}
        <button
          type="button"
          class="min-w-0 flex-1 rounded-md px-2 py-1 text-[11px] focus-visible:outline-2 focus-visible:outline-accent {statusFilter ===
          f
            ? 'bg-accent/20 text-[#5eead4]'
            : 'text-text/70 hover:bg-white/10'}"
          aria-pressed={statusFilter === f}
          onclick={() => (statusFilter = f)}
        >
          {t(`library.status.${f}`, { n: statusCounts[f] })}
        </button>
      {/each}
    </div>
  {/if}

  {#if offline}
    <div
      class="flex items-center gap-2 rounded-lg border border-white/10 bg-tag/10 p-2 text-[11.5px]"
      role="alert"
    >
      <WifiOff size={15} class="shrink-0 text-tag" />
      <span class="min-w-0 flex-1">{t('library.offline')}</span>
      <button
        type="button"
        class="shrink-0 rounded-md bg-accent px-2 py-1 text-[11px] font-semibold text-accent-ink hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        onclick={retry}
      >
        {t('library.retry')}
      </button>
    </div>
  {/if}

  {#if allView}
    <div class="flex items-center justify-between gap-2 px-0.5">
      <h2 class="text-[10px] tracking-wider text-text/50 uppercase">{t('library.allTitle')}</h2>
      <button type="button" class={linkClass} onclick={() => (showAll = false)}>
        {t('library.backToMine')}
      </button>
    </div>
  {/if}

  {#if resume}
    {@const total = resume.guide.stepCount}
    {@const progress = stepProgress(resume.progress.currentStep, total)}
    <h2 class="mt-1 px-0.5 text-[10px] tracking-wider text-text/50 uppercase">
      {t('library.continue')}
    </h2>
    <button
      type="button"
      class="group flex w-full items-center gap-2 rounded-[9px] bg-accent/10 p-2 text-left hover:bg-accent/15 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
      onclick={() => openGuide(resume.guide.id)}
    >
      <div
        class="size-[30px] shrink-0 overflow-hidden rounded-[7px]"
        style:background={resume.guide.nodeImage ? undefined : avatarGradient(resume.guide.id)}
      >
        {#if resume.guide.nodeImage}
          <img src={resume.guide.nodeImage} alt="" class="size-full object-cover" />
        {/if}
      </div>
      <div class="min-w-0 flex-1">
        <div class="truncate text-[12.5px] font-semibold">{resume.guide.name}</div>
        {#if progress}
          <div class="text-[10.5px] text-text/60">
            {t('library.step', { n: progress.step, m: total })}
          </div>
          <div class="mt-1 h-[3px] rounded-sm bg-white/10">
            <div class="h-full rounded-sm bg-accent" style:width="{progress.percent}%"></div>
          </div>
        {/if}
      </div>
      <span
        class="inline-flex shrink-0 items-center gap-1 rounded-md bg-accent px-2.5 py-1.5 text-[11px] font-semibold text-accent-ink group-hover:brightness-110"
      >
        <Play size={12} />
        {t('library.resume')}
      </span>
    </button>
  {/if}

  {#if chipLoading}
    <ul class="flex animate-pulse flex-col gap-1.5" role="status" aria-label={t('library.loading')}>
      {#each [0, 1, 2, 3] as n (n)}
        <li class="h-[46px] rounded-[9px] bg-white/[0.05]"></li>
      {/each}
    </ul>
  {:else if entries.length > 0}
    <!-- Une liste par catégorie : un menu ouvert ne survit pas au changement de catégorie. -->
    {#key `${chip}:${showAll}`}
      <ul class="flex flex-col gap-1.5">
        {#each entries as guide (guide.id)}
          {@const cached = cachedIds.has(guide.id)}
          {@const progress = progressOf(guide.id)}
          <GuideRow
            {guide}
            {cached}
            stepCount={stepCounts.get(guide.id) ?? null}
            currentStep={progress?.currentStep ?? null}
            hasUpdate={rowUpdate(guide.id)}
            busy={guides.downloading.has(guide.id)}
            onOpen={() => openGuide(guide.id)}
            onDownload={() => run(() => downloadGuide(guide.id), t('library.downloadFailed'))}
            onUpdate={() => run(() => updateGuide(guide.id), t('library.updateFailed'))}
            onDelete={() => run(() => deleteGuide(guide.id), t('library.deleteFailed'))}
            onForget={chip === 'mine' && progress ? () => forgetGuide(guide.id) : undefined}
          />
        {/each}
      </ul>
    {/key}
  {:else if query.trim() !== ''}
    <p class="p-4 text-center text-[12px] text-text/60">{t('library.noResults')}</p>
  {:else if statusEmpty}
    <p class="p-4 text-center text-[12px] text-text/60">
      {t(`library.status.empty.${statusFilter}`)}
    </p>
  {:else if chip === 'mine' && resume}
    <!-- Seul guide du profil : déjà affiché dans « Continuer ». -->
  {:else if chip === 'mine' && !allView}
    <div class="flex flex-col items-center gap-2 p-4 text-center">
      <span class="text-accent"><BookOpen size={28} /></span>
      <p class="text-[13px] font-semibold">{t('library.emptyMine')}</p>
      <p class="text-[12px] text-text/60">{t('library.emptyMineHint')}</p>
      <button
        type="button"
        class="rounded-lg bg-accent px-3 py-1.5 text-[12px] font-semibold text-accent-ink hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        onclick={() => (chip = 'gp')}
      >
        {t('library.browse')}
      </button>
    </div>
  {:else if chip !== 'mine' && !failed.has(chip)}
    <p class="p-4 text-center text-[12px] text-text/60">{t('library.emptyRemote')}</p>
  {/if}

  {#if chip === 'mine' && !showAll && guides.cached.length > 0}
    <button type="button" class={linkClass} onclick={() => (showAll = true)}>
      {t('library.showAll', { n: guides.cached.length })}
    </button>
  {/if}
</section>
