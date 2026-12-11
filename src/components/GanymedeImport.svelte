<script lang="ts">
  import {
    guideIdsFromPaths,
    mergeProfiles,
    parseGanymedeConf,
    type ImportedProfile,
    type ImportSummaryEntry,
  } from '../lib/ganymede_import';
  import { t } from '../lib/i18n';
  import { onRateLimitWait } from '../lib/rate_limit';
  import {
    findGanymedeConf,
    pickGanymedeConf,
    readGanymedeData,
    type GanymedeSource,
  } from '../lib/platform/ganymede_files';
  import { app, downloadGuide, guideName, importProfiles, isCached } from '../lib/state';

  // Import depuis Ganymède : détection (ou choix du fichier), aperçu, fusion, puis téléchargement
  // un par un des guides que Ganymède avait téléchargés et que Kompas n'a pas.

  type Phase =
    | { step: 'closed' }
    | { step: 'searching' }
    | { step: 'notFound'; error: string | null }
    | {
        step: 'preview';
        imported: ImportedProfile[];
        entries: ImportSummaryEntry[];
        toDownload: number[];
      }
    | { step: 'running'; done: number; total: number }
    | { step: 'done'; created: number; merged: number; downloaded: number; failed: number[] };

  let phase = $state<Phase>({ step: 'closed' });
  let waitLeft = $state(0);

  $effect(() => onRateLimitWait((n) => (waitLeft = n)));

  async function start() {
    phase = { step: 'searching' };
    const source = await findGanymedeConf();
    if (source) await load(source);
    else phase = { step: 'notFound', error: null };
  }

  async function pick() {
    try {
      const source = await pickGanymedeConf(t('settings.import.fileFilter'));
      if (source) await load(source);
    } catch (error) {
      console.error(error);
      phase = { step: 'notFound', error: t('settings.import.readError') };
    }
  }

  async function load(source: GanymedeSource) {
    try {
      const { conf, guidePaths } = await readGanymedeData(source);
      const imported = parseGanymedeConf(conf);
      if (imported.length === 0) {
        phase = { step: 'notFound', error: t('settings.import.noProfiles') };
        return;
      }
      const { summary } = mergeProfiles(app.state.profiles, imported, new Date());
      const toDownload = guideIdsFromPaths(guidePaths).filter((id) => !isCached(id));
      phase = { step: 'preview', imported, entries: summary.profiles, toDownload };
    } catch (error) {
      console.error(error);
      phase = { step: 'notFound', error: t('settings.import.readError') };
    }
  }

  async function download(ids: number[], created: number, merged: number, already = 0) {
    const failed: number[] = [];
    const total = ids.length;
    let done = 0;
    for (const id of ids) {
      phase = { step: 'running', done: done + 1, total };
      try {
        await downloadGuide(id);
      } catch (error) {
        console.error(error);
        failed.push(id);
      }
      done++;
    }
    phase = { step: 'done', created, merged, downloaded: already + total - failed.length, failed };
  }

  function confirm(preview: Extract<Phase, { step: 'preview' }>) {
    importProfiles(preview.imported);
    const created = preview.entries.filter((e) => e.status === 'new').length;
    return download(preview.toDownload, created, preview.entries.length - created);
  }

  const retry = (done: Extract<Phase, { step: 'done' }>) =>
    download(done.failed, done.created, done.merged, done.downloaded);

  const close = () => (phase = { step: 'closed' });

  const button =
    'h-8 rounded-md px-3 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-50';
  const secondary = `${button} bg-white/5 hover:bg-white/10`;
  const primary = `${button} bg-accent font-semibold text-accent-ink hover:brightness-110`;
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === 'Escape' && phase.step !== 'closed' && phase.step !== 'running') close();
  }}
/>

<button type="button" class="{secondary} w-full" onclick={start}>
  {t('settings.import.button')}
</button>

{#if phase.step !== 'closed'}
  <div class="fixed inset-0 z-50 flex items-center justify-center rounded-app bg-black/70 p-3">
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ganymede-import-title"
      class="flex max-h-full w-full max-w-sm flex-col gap-3 overflow-y-auto rounded-xl border border-white/10 bg-surface p-3 text-xs shadow-xl"
    >
      <h2 id="ganymede-import-title" class="text-sm font-semibold">
        {t('settings.import.title')}
      </h2>

      {#if phase.step === 'searching'}
        <p role="status" class="text-text/70">{t('settings.import.searching')}</p>
      {:else if phase.step === 'notFound'}
        <p
          class={phase.error ? 'text-red-300' : 'text-text/70'}
          role={phase.error ? 'alert' : null}
        >
          {phase.error ?? t('settings.import.notFound')}
        </p>
        <div class="flex justify-end gap-2">
          <button type="button" class={secondary} onclick={close}>
            {t('settings.import.cancel')}
          </button>
          <button type="button" class={primary} onclick={pick}>
            {t('settings.import.pick')}
          </button>
        </div>
      {:else if phase.step === 'preview'}
        {@const preview = phase}
        <p class="text-text/70">{t('settings.import.preview')}</p>
        <ul class="flex flex-col gap-1">
          {#each preview.entries as entry (entry.profileId)}
            <li class="flex items-center justify-between gap-2 rounded-md bg-white/5 px-2 py-1.5">
              <span class="min-w-0 truncate">
                {entry.name}
                <span
                  class="ml-1 rounded px-1 text-[10px] {entry.status === 'new'
                    ? 'bg-accent/20 text-accent'
                    : 'bg-white/10 text-text/70'}"
                >
                  {t(`settings.import.${entry.status}`)}
                </span>
              </span>
              <span class="shrink-0 text-text/60">
                {t('settings.import.guidesInProgress', { n: entry.guides })}
              </span>
            </li>
          {/each}
        </ul>
        <p class="text-text/70">
          {preview.toDownload.length > 0
            ? t('settings.import.toDownload', { n: preview.toDownload.length })
            : t('settings.import.nothingToDownload')}
        </p>
        <p class="text-[11px] text-text/50">{t('settings.import.mergeHint')}</p>
        <div class="flex justify-end gap-2">
          <button type="button" class={secondary} onclick={close}>
            {t('settings.import.cancel')}
          </button>
          <button type="button" class={primary} onclick={() => confirm(preview)}>
            {t('settings.import.confirm')}
          </button>
        </div>
      {:else if phase.step === 'running'}
        <p role="status" class="text-text/70">
          {t('settings.import.downloading', { n: phase.done, m: phase.total })}
        </p>
        <progress class="w-full accent-accent" max={phase.total} value={phase.done - 1}></progress>
        {#if waitLeft > 0}
          <p class="text-amber-300">{t('settings.import.rateLimitWait', { n: waitLeft })}</p>
        {/if}
      {:else if phase.step === 'done'}
        {@const result = phase}
        <p role="status">
          {t('settings.import.done', { created: phase.created, merged: phase.merged })}
        </p>
        {#if phase.downloaded > 0}
          <p class="text-text/70">{t('settings.import.downloaded', { n: phase.downloaded })}</p>
        {/if}
        {#if phase.failed.length > 0}
          <div role="alert" class="flex flex-col gap-1 text-red-300">
            <p>{t('settings.import.failed', { n: phase.failed.length })}</p>
            <ul class="list-inside list-disc">
              {#each phase.failed as id (id)}
                <li>{guideName(id) ?? t('settings.import.guide', { id })}</li>
              {/each}
            </ul>
          </div>
        {/if}
        <div class="flex justify-end gap-2">
          {#if result.failed.length > 0}
            <button type="button" class={secondary} onclick={() => retry(result)}>
              {t('settings.import.retryFailed')}
            </button>
          {/if}
          <button type="button" class={primary} onclick={close}>
            {t('settings.import.close')}
          </button>
        </div>
      {/if}
    </div>
  </div>
{/if}
