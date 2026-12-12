<script module lang="ts">
  import { gameData } from '../../lib/game_data/state.svelte';
  import type { ForgeData, ForgeItem, WorkLine } from '../../lib/tools/forge';
  import { loadForge } from './game_files';
  import type { Loadable } from './loadable';

  // Données, objet en cours et saisies : gardés pendant la session (fermeture de l'outil,
  // changement d'onglet), jamais enregistrés.
  let data = $state.raw<Loadable<ForgeData | null>>({ status: 'loading' });
  let query = $state('');
  let item = $state.raw<ForgeItem | null>(null);
  let lines = $state<WorkLine[]>([]);
  /** Champ du reliquat (`null` quand il est vide). */
  let reliquatInput = $state<number | null>(0);
  let selected = $state<number | null>(null);
  let runeId = $state<number | null>(null);
  /** Dernier résultat appliqué : reliquat estimé sans les pertes sur d'autres lignes. */
  let applied = $state<{ estimate: boolean } | null>(null);
  let loadedRevision = -1;

  function load(): void {
    loadedRevision = gameData.revision;
    data = { status: 'loading' };
    loadForge().then(
      (value) => (data = { status: 'ok', data: value }),
      (error: unknown) => {
        console.error(error);
        data = { status: 'error' };
      },
    );
  }
</script>

<script lang="ts">
  import X from '@lucide/svelte/icons/x';
  import { t } from '../../lib/i18n';
  import {
    applyOutcome,
    availablePool,
    clampInput,
    exoChoices,
    fillPercent,
    reliquatAfterFailure,
    runeOdds,
    runeWarnings,
    runeWeight,
    searchItems,
    toPercents,
    workLines,
    type ForgeWarning,
    type Outcome,
  } from '../../lib/tools/forge';
  import { ITEM_ICON } from '../../lib/tools/lexicon';
  import { dash } from './format';
  import LoadError from './LoadError.svelte';
  import SearchInput from './SearchInput.svelte';
  import Skeleton from './Skeleton.svelte';

  const OUTCOMES: readonly Outcome[] = ['sc', 'sn', 'ec'];
  const OUTCOME_STYLE: Record<Outcome, string> = {
    sc: 'bg-[rgba(80,200,120,0.2)]',
    sn: 'bg-white/[0.08]',
    ec: 'bg-[rgba(220,80,60,0.22)]',
  };
  const MAX_RESULTS = 30;

  // Nouvelle version des données : objets et runes sont relus.
  $effect(() => {
    if (gameData.revision !== loadedRevision) load();
  });

  const forge = $derived(data.status === 'ok' ? data.data : null);
  const reliquat = $derived(Math.max(0, clampInput(reliquatInput ?? 0)));
  const results = $derived(forge ? searchItems(forge.items, query, MAX_RESULTS) : []);
  const label = (c: number) => forge?.labels.get(c) ?? `#${c}`;

  const line = $derived(selected === null ? undefined : lines[selected]);
  const runes = $derived(forge && line ? forge.runes.filter((r) => r.c === line.c) : []);
  const rune = $derived(runes.find((r) => r.id === runeId) ?? runes[0]);
  const weight = $derived(rune ? runeWeight(rune.c, rune.bonus) : null);
  const estimate = $derived(
    line && rune && line.value !== null ? runeOdds(line, rune.bonus) : null,
  );
  const percents = $derived(estimate ? toPercents(estimate.odds) : null);
  const warnings = $derived(
    selected !== null && rune && line?.value !== null
      ? runeWarnings(lines, selected, rune.bonus, reliquat)
      : [],
  );
  const pool = $derived(availablePool(reliquat, lines));
  const afterFailure = $derived(weight === null ? null : reliquatAfterFailure(reliquat, weight));
  const addable = $derived(exoChoices(lines));

  function pick(next: ForgeItem): void {
    item = next;
    lines = workLines(next);
    selected = null;
    runeId = null;
    query = '';
  }

  function select(index: number): void {
    if (selected !== index) {
      runeId = null;
      applied = null;
    }
    selected = index;
  }

  function addExo(raw: string): void {
    const c = Number(raw);
    if (!Number.isInteger(c) || c <= 0) return;
    lines.push({ c, min: null, max: null, value: 0, exo: true });
    select(lines.length - 1);
  }

  function removeExo(index: number): void {
    lines.splice(index, 1);
    if (selected === index) selected = null;
    else if (selected !== null && selected > index) selected--;
  }

  function apply(outcome: Outcome): void {
    if (selected === null || !rune) return;
    const next = applyOutcome(lines, selected, rune.bonus, reliquat, outcome);
    if (!next) return;
    lines = next.lines;
    reliquatInput = next.reliquat;
    applied = { estimate: next.estimate };
  }

  function explanation(): string {
    if (!line || !estimate || !rune) return '';
    const name = label(line.c);
    if (line.exo) {
      return t(estimate.odds.sn === 0 ? 'forge.bucket.exo' : 'forge.bucket.sansMax', { name });
    }
    if (estimate.bucket === 'depasse') {
      return t('forge.bucket.depasse', { name, max: dash(line.max) });
    }
    const percent = fillPercent(line.value ?? 0, line.max);
    return percent === null
      ? t('forge.bucket.sansMax', { name })
      : t('forge.bucket.fill', { name, percent });
  }

  function reliquatText(): string {
    if (!afterFailure) return '';
    return afterFailure.min === afterFailure.max
      ? t('forge.reliquatAfterOne', { value: dash(afterFailure.min) })
      : t('forge.reliquatAfter', { min: dash(afterFailure.min), max: dash(afterFailure.max) });
  }

  function warningText(w: ForgeWarning): string {
    switch (w.kind) {
      case 'overStat':
        return t('forge.warn.overStat', { overMax: w.overMax });
      case 'overCap':
        return t('forge.warn.overCap', { weight: dash(w.weight), cap: w.cap });
      case 'linesAtRisk':
        return t('forge.warn.linesAtRisk', { missing: dash(w.missing) });
      case 'exoUnknown':
        return t('forge.warn.exoUnknown');
    }
  }

  const range = (l: WorkLine) =>
    l.min === null || l.max === null
      ? ''
      : l.min === l.max
        ? String(l.max)
        : t('forge.range', { min: l.min, max: l.max });
</script>

<p class="px-0.5 text-[10px] leading-snug text-text/45">{t('forge.credits')}</p>

{#if data.status === 'loading'}
  <Skeleton label={t('forge.loading')} rows={5} height="h-9" />
{:else if data.status === 'error'}
  <LoadError message={t('forge.error')} onretry={load} />
{:else if !forge}
  <p class="px-0.5 text-[12px] text-text/60" role="status">{t('forge.updating')}</p>
{:else if !item}
  <SearchInput bind:value={query} placeholder={t('forge.search')} />
  {#if query.trim() === ''}
    <p class="px-0.5 text-[12px] text-text/60">{t('forge.hint')}</p>
  {:else if results.length === 0}
    <p class="px-0.5 text-[12px] text-text/60">{t('forge.noResults')}</p>
  {:else}
    <ul class="flex flex-col gap-1">
      {#each results as result (result.id)}
        <li>
          <button
            type="button"
            class="flex w-full items-center gap-2.5 rounded-lg bg-white/[0.035] px-2 py-1.5 text-left hover:bg-white/[0.07] focus-visible:outline-2 focus-visible:outline-accent"
            onclick={() => pick(result)}
          >
            <img src={ITEM_ICON(result.icon)} alt="" class="size-7 shrink-0" loading="lazy" />
            <span class="min-w-0 flex-1 truncate text-[12.5px] font-medium">
              {result.names.fr}
            </span>
            <span class="shrink-0 text-[11px] text-text/55">
              {t('forge.level', { level: result.level })}
            </span>
          </button>
        </li>
      {/each}
    </ul>
  {/if}
{:else}
  <div class="flex items-center gap-2 rounded-lg bg-white/[0.06] px-2 py-1.5">
    <img src={ITEM_ICON(item.icon)} alt="" class="size-7 shrink-0" />
    <div class="min-w-0 flex-1">
      <p class="truncate text-[12.5px] font-semibold">{item.names.fr}</p>
      <p class="text-[10.5px] text-text/55">{t('forge.level', { level: item.level })}</p>
    </div>
    <button
      type="button"
      class="shrink-0 rounded px-1 text-[11px] text-accent hover:underline focus-visible:outline-2 focus-visible:outline-accent"
      onclick={() => (item = null)}
    >
      {t('forge.change')}
    </button>
  </div>

  <label class="flex items-center justify-between rounded-md bg-white/[0.06] px-2 py-1 text-[12px]">
    <span>{t('forge.reliquat')}</span>
    <input
      type="number"
      min="0"
      step="any"
      class="w-16 bg-transparent text-right font-semibold tabular-nums outline-none select-text"
      bind:value={reliquatInput}
    />
  </label>
  {#if pool !== reliquat}
    <p class="px-0.5 text-[10.5px] text-text/55">{t('forge.pool', { pool: dash(pool) })}</p>
  {/if}

  <h3 class="mt-1 px-0.5 text-[10px] tracking-wider text-text/50 uppercase">
    {t('forge.lines')}
  </h3>
  <ul class="flex flex-col gap-1">
    {#each lines as l, i (i)}
      <li
        class="flex items-center gap-1.5 rounded-md bg-white/[0.06] px-2 py-0.5 text-[12px] {selected ===
        i
          ? 'outline-1 outline-accent'
          : ''}"
      >
        <button
          type="button"
          class="min-w-0 flex-1 truncate py-0.5 text-left focus-visible:outline-2 focus-visible:outline-accent"
          aria-pressed={selected === i}
          onclick={() => select(i)}
        >
          {label(l.c)}
          {#if l.exo}<span class="ml-1 text-[10px] text-accent">{t('forge.exo')}</span>{/if}
        </button>
        <input
          type="number"
          step="1"
          class="w-12 bg-transparent text-right tabular-nums outline-none select-text placeholder:text-text/35"
          placeholder={l.max === null ? '0' : String(l.max)}
          aria-label={t('forge.value', { name: label(l.c) })}
          bind:value={l.value}
          onfocus={() => select(i)}
        />
        {#if l.exo}
          <button
            type="button"
            class="shrink-0 rounded p-0.5 text-text/55 hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
            aria-label={t('forge.removeExo', { name: label(l.c) })}
            onclick={() => removeExo(i)}
          >
            <X size={12} />
          </button>
        {:else}
          <span
            class="min-w-14 shrink-0 text-right text-[10.5px] whitespace-nowrap text-text/50 tabular-nums"
          >
            / {range(l)}
          </span>
        {/if}
      </li>
    {/each}
  </ul>
  {#if addable.length > 0}
    <select
      class="self-start rounded-md bg-white/[0.06] px-1.5 py-0.5 text-[11px] text-text/75 outline-none focus-visible:outline-2 focus-visible:outline-accent"
      aria-label={t('forge.addExo')}
      value=""
      onchange={(e) => {
        addExo(e.currentTarget.value);
        e.currentTarget.value = '';
      }}
    >
      <option value="" disabled>{t('forge.addExo')}</option>
      {#each addable as c (c)}
        <option value={String(c)}>{label(c)}</option>
      {/each}
    </select>
  {/if}

  {#if !line}
    <p class="px-0.5 text-[12px] text-text/60">{t('forge.pickLine')}</p>
  {:else if runes.length === 0}
    <p class="px-0.5 text-[12px] text-text/60">{t('forge.noRune')}</p>
  {:else}
    <div
      class="flex flex-wrap gap-1"
      role="group"
      aria-label={t('forge.runes', { name: label(line.c) })}
    >
      {#each runes as r (r.id)}
        <button
          type="button"
          class="rounded-full px-2 py-0.5 text-[10.5px] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent {r.id ===
          rune?.id
            ? 'bg-accent font-bold text-accent-ink'
            : 'bg-white/[0.07] text-text/80 hover:bg-white/[0.12]'}"
          aria-pressed={r.id === rune?.id}
          title={r.name}
          onclick={() => (runeId = r.id)}
        >
          {r.size === 'ba' ? 'Ba' : r.size === 'pa' ? 'Pa' : 'Ra'} +{r.bonus}
        </button>
      {/each}
    </div>
    {#if rune}
      <h3 class="px-0.5 text-[10px] tracking-wider text-text/50 uppercase">
        {t('forge.rune', {
          name: rune.name.replace(/^Rune /, ''),
          bonus: rune.bonus,
          weight: dash(weight),
        })}
      </h3>
      {#if !estimate || !percents}
        <p class="px-0.5 text-[12px] text-text/60">{t('forge.enterValue')}</p>
      {:else}
        <div class="grid grid-cols-3 gap-1 text-center">
          {#each OUTCOMES as o (o)}
            <div class="rounded-lg py-1.5 {OUTCOME_STYLE[o]}">
              <b class="block text-[15px] tabular-nums">{percents[o]} %</b>
              <span class="text-[10.5px] text-text/60">{t(`forge.outcome.${o}`)}</span>
            </div>
          {/each}
        </div>
        <p class="px-0.5 text-[11px] text-text/65">{explanation()} · {reliquatText()}</p>
        {#each warnings as w (w.kind)}
          <p
            class="rounded-md bg-amber-400/10 px-2 py-1 text-[10.5px] leading-snug text-amber-200/90"
          >
            {warningText(w)}
          </p>
        {/each}
        <div class="flex items-center gap-1" role="group" aria-label={t('forge.simulate')}>
          <span class="mr-auto text-[10px] text-text/50">{t('forge.simulate')}</span>
          {#each OUTCOMES as o (o)}
            <button
              type="button"
              class="rounded-md bg-white/[0.07] px-2 py-0.5 text-[10.5px] text-text/80 hover:bg-white/[0.12] focus-visible:outline-2 focus-visible:outline-accent"
              onclick={() => apply(o)}
            >
              {t(`forge.outcome.${o}`)}
            </button>
          {/each}
        </div>
        {#if applied?.estimate}
          <p class="px-0.5 text-[10.5px] leading-snug text-text/55" role="status">
            {t('forge.simulateEstimate')}
          </p>
        {/if}
      {/if}
    {/if}
  {/if}
{/if}

{#if forge}
  <p class="px-0.5 pt-1 text-[10px] leading-snug text-text/45">{t('forge.estimates')}</p>
{/if}
