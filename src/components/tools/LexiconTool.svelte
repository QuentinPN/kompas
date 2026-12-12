<script module lang="ts">
  import { gameData, loadGameJson } from '../../lib/game_data/state.svelte';
  import type { Lang } from '../../lib/storage/settings';
  import {
    createLexiconSearch,
    type CategoryId,
    type CategoryResult,
    type LexiconSearch,
  } from '../../lib/tools/lexicon';

  // Langue, saisie et résultats : survivent à la fermeture de l'outil, pour toute la session.
  let lang = $state<Lang>('fr');
  let query = $state('');
  let results = $state<Partial<Record<CategoryId, CategoryResult>>>({});
  let running = $state(false);
  /** Recherche (langue + saisie normalisée) dont les résultats sont affichés ou en cours. */
  let shownKey = '';
  let lexicon: LexiconSearch | null = null;
  let lexiconRevision = -1;

  /** Recherche sur les fichiers de la version courante des données (index refaits sinon). */
  function currentLexicon(): LexiconSearch {
    if (!lexicon || lexiconRevision !== gameData.revision) {
      lexicon?.cancel();
      lexiconRevision = gameData.revision;
      lexicon = createLexiconSearch((id) => loadGameJson(`lexicon-${id}.json`));
    }
    return lexicon;
  }

  async function run(l: Lang, q: string): Promise<void> {
    results = {};
    running = true;
    const finished = await currentLexicon().search(l, q, (id, result) => (results[id] = result));
    if (finished) running = false;
  }
</script>

<script lang="ts">
  import Search from '@lucide/svelte/icons/search';
  import { t } from '../../lib/i18n';
  import { router } from '../../lib/router.svelte';
  import { copyWithToast } from '../../lib/state';
  import { LANGS } from '../../lib/storage/settings';
  import {
    CATEGORIES,
    MIN_QUERY_LENGTH,
    normalizeName,
    type LexiconEntry,
  } from '../../lib/tools/lexicon';
  import Avatar from './Avatar.svelte';
  import RetryButton from './RetryButton.svelte';

  const DEBOUNCE_MS = 150;

  let input = $state<HTMLInputElement>();

  const normalized = $derived(normalizeName(query));
  const searching = $derived(normalized.length >= MIN_QUERY_LENGTH);
  const groups = $derived(
    CATEGORIES.flatMap((category) => {
      const result = results[category.id];
      return result?.status === 'ok' && result.entries.length > 0
        ? [{ category, entries: result.entries }]
        : [];
    }),
  );
  const failed = $derived(CATEGORIES.filter((c) => results[c.id]?.status === 'error').length);

  // Recherche différée : la dernière saisie l'emporte, une saisie trop courte annule tout.
  $effect(() => {
    const l = lang;
    const q = normalized;
    if (q.length < MIN_QUERY_LENGTH) {
      lexicon?.cancel();
      shownKey = '';
      results = {};
      running = false;
      return;
    }
    const key = `${l}|${q}|${gameData.revision}`;
    if (key === shownKey) return;
    const timer = setTimeout(() => {
      shownKey = key;
      void run(l, q);
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  });

  // Ouverture de l'outil ou raccourci « Ouvrir le lexique » : focus sur la recherche.
  $effect(() => {
    void router.focusRequest;
    input?.focus();
    input?.select();
  });

  const retry = () => void run(lang, normalized);
  const copy = (text: string) => void copyWithToast(text, t('lexicon.copied'));
  const otherLangs = $derived(LANGS.filter((l) => l !== lang));
</script>

{#snippet copyButton(text: string, classes: string, code?: string)}
  <button
    type="button"
    class="flex min-w-0 items-baseline gap-1.5 rounded px-1 text-left hover:bg-white/[0.08] focus-visible:outline-2 focus-visible:outline-accent {classes}"
    title={t('lexicon.copy', { text })}
    aria-label={t('lexicon.copy', { text })}
    onclick={() => copy(text)}
  >
    {#if code}<span class="w-5 shrink-0 text-[9px] font-semibold text-text/45 uppercase">
        {code}
      </span>{/if}
    <span class="min-w-0 truncate">{text}</span>
  </button>
{/snippet}

{#snippet entryItem(entry: LexiconEntry, withImage: boolean)}
  <li class="flex gap-2 rounded-lg bg-white/[0.05] p-1.5">
    {#if withImage}
      <Avatar item={{ name: entry.names[lang], img: entry.img }} size="sm" color="#2f4f6b" />
    {/if}
    <div class="flex min-w-0 flex-1 flex-col">
      {@render copyButton(entry.names[lang], 'text-[12.5px] font-semibold')}
      {#each otherLangs as l (l)}
        {#if entry.names[l]}
          {@render copyButton(entry.names[l], 'text-[11.5px] text-text/85', l)}
        {/if}
      {/each}
      {#if entry.names.de}
        {@render copyButton(entry.names.de, 'text-[10.5px] text-text/50', 'de')}
      {/if}
    </div>
  </li>
{/snippet}

<div class="flex flex-col gap-1.5">
  <div class="flex gap-1" role="group" aria-label={t('lexicon.sourceLang')}>
    {#each LANGS as l (l)}
      <button
        type="button"
        class="rounded-full px-2.5 py-0.5 text-[10.5px] font-semibold uppercase focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-accent {l ===
        lang
          ? 'bg-accent text-accent-ink'
          : 'bg-white/[0.07] text-text/80 hover:bg-white/[0.12]'}"
        aria-pressed={l === lang}
        title={t(`settings.lang.${l}`)}
        onclick={() => (lang = l)}
      >
        {l}
      </button>
    {/each}
  </div>
  <label class="flex items-center gap-2 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[12px]">
    <Search size={14} class="shrink-0 text-text/50" />
    <input
      bind:this={input}
      type="search"
      bind:value={query}
      placeholder={t('lexicon.search')}
      aria-label={t('lexicon.search')}
      class="min-w-0 flex-1 bg-transparent outline-none placeholder:text-text/50 select-text"
    />
  </label>
</div>

{#if !searching}
  <p class="px-0.5 text-[12px] text-text/60">{t('lexicon.hint')}</p>
{:else if !running && failed === CATEGORIES.length}
  <div class="flex flex-col items-start gap-2">
    <p class="text-[12px] text-text/70" role="alert">{t('lexicon.error')}</p>
    <RetryButton onclick={retry} />
  </div>
{:else}
  {#each groups as { category, entries } (category.id)}
    <section class="flex flex-col gap-1">
      <h3 class="px-0.5 text-[10px] tracking-wider text-text/50 uppercase">
        {t(`lexicon.category.${category.id}`)}
      </h3>
      <ul class="flex flex-col gap-1">
        {#each entries as entry (entry.id)}
          {@render entryItem(
            entry,
            entries.some((e) => e.img !== null),
          )}
        {/each}
      </ul>
    </section>
  {/each}
  {#if running}
    {#if groups.length === 0}
      <div
        class="flex animate-pulse flex-col gap-1.5"
        role="status"
        aria-label={t('lexicon.searching')}
      >
        {#each [0, 1, 2] as i (i)}
          <div class="h-14 rounded-lg bg-white/[0.06]"></div>
        {/each}
      </div>
    {:else}
      <p class="px-0.5 text-[11px] text-text/60" role="status">{t('lexicon.searching')}</p>
    {/if}
  {:else if failed > 0}
    <div class="flex items-center justify-between gap-2 px-0.5">
      <p class="text-[11px] text-text/60" role="alert">{t('lexicon.incomplete', { n: failed })}</p>
      <RetryButton onclick={retry} />
    </div>
  {:else if groups.length === 0}
    <p class="px-0.5 text-[12px] text-text/60">{t('lexicon.noResults')}</p>
  {/if}
{/if}
