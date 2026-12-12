<script lang="ts">
  import { untrack } from 'svelte';
  import { linkLandingIndex, linkStepIndex } from '../lib/guide_links';
  import { t } from '../lib/i18n';
  import {
    app,
    closeTab,
    copyPosition,
    dispatch,
    downloadGuide,
    guides,
    guideUpdateAvailable,
    interact,
    isControlled,
    isMainWindow,
    loadGuide,
    moveStep,
    openGuide,
    openGuideCount,
    progressOf,
    setCheck,
    setStep,
    showToast,
    tabRef,
    updateGuide,
  } from '../lib/state';
  import { stepDirectionFromKey } from '../lib/step_keys';
  import { findTab } from '../lib/tabs';
  import StepContent from './StepContent.svelte';
  import StepHeader from './StepHeader.svelte';
  import StepNav from './StepNav.svelte';

  // Un guide ouvert dans un onglet : en-tête, étape courante, Préc. / Suiv. Utilisé par le lecteur
  // de la fenêtre principale et par les fenêtres détachées (`compact`).
  let { tabId, compact = false }: { tabId: string; compact?: boolean } = $props();

  const tab = $derived(findTab(app.state.tabs, tabId));
  const ref = $derived(tabRef(tabId));
  const guideId = $derived(tab?.guideId ?? null);
  const guide = $derived(guideId === null ? undefined : guides.loaded.get(guideId));
  const count = $derived(guide?.steps.length ?? 0);
  const index = $derived(
    Math.min(Math.max(progressOf(guideId ?? 0)?.currentStep ?? 0, 0), Math.max(count - 1, 0)),
  );
  const step = $derived(guide?.steps[index]);
  const checked = $derived(progressOf(guideId ?? 0)?.checked[index] ?? []);
  const pos = $derived(
    step && step.x !== null && step.y !== null ? { x: step.x, y: step.y } : null,
  );
  const showControlled = $derived(openGuideCount() > 1 && isControlled(ref));
  // Mise à jour automatique désactivée ou en échec : la fenêtre principale la propose ici.
  const updatable = $derived(isMainWindow() && guideId !== null && guideUpdateAvailable(guideId));

  let status = $state<'loading' | 'missing' | 'ready'>('loading');
  let downloadError = $state(false);
  let body: HTMLElement | undefined = $state();

  $effect(() => {
    if (guideId === null) return;
    if (guides.loaded.has(guideId)) {
      status = 'ready';
      return;
    }
    status = 'loading';
    let cancelled = false;
    loadGuide(guideId)
      .then((g) => {
        if (!cancelled) status = g ? 'ready' : 'missing';
      })
      .catch((error: unknown) => {
        console.error(error);
        if (!cancelled) status = 'missing';
      });
    return () => (cancelled = true);
  });

  // Lien `guide-step` ouvert vers ce guide : on saute à l'étape visée dès que le guide est là, sans
  // jamais le faire reculer. L'étape courante est lue hors suivi : seule la cible déclenche l'effet.
  $effect(() => {
    const target = tab?.target;
    if (!guide || !target) return;
    const targetIndex = linkLandingIndex(
      guide.steps,
      target,
      untrack(() => index),
    );
    if (targetIndex !== null) setStep(ref, guide, targetIndex);
    dispatch({ type: 'tab/clearTarget', tabId });
  });

  // Nouvelle étape (ou nouvel onglet) : on repart du haut.
  $effect(() => {
    void index;
    void tabId;
    body?.scrollTo({ top: 0 });
  });

  async function download() {
    if (guideId === null) return;
    downloadError = false;
    try {
      await downloadGuide(guideId);
    } catch (error) {
      console.error(error);
      downloadError = true;
    }
  }

  async function update() {
    if (guideId === null) return;
    try {
      await updateGuide(guideId);
    } catch (error) {
      console.error(error);
      showToast(t('guideUpdate.failed'));
    }
  }

  function move(delta: number) {
    if (guide) moveStep(ref, guide, delta);
  }

  function onGuideLink(targetGuide: number, stepNumber: number | null, stepId?: number | null) {
    const target = { step: stepNumber, stepId: stepId ?? null };
    if (guide && (targetGuide === 0 || targetGuide === guide.id)) {
      const targetIndex = linkStepIndex(guide.steps, target);
      if (targetIndex !== null) setStep(ref, guide, targetIndex);
    } else if (targetGuide > 0) {
      openGuide(targetGuide, target);
    }
  }

  function onToggle(boxIndex: number) {
    if (!guide) return;
    interact(ref);
    setCheck(guide.id, index, boxIndex, !checked.includes(boxIndex));
  }

  function onKeydown(e: KeyboardEvent) {
    if (e.key.toLowerCase() === 'w' && e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey) {
      e.preventDefault();
      closeTab(tabId);
      return;
    }
    const direction = stepDirectionFromKey(e);
    if (direction === null || !guide) return;
    e.preventDefault();
    move(direction === 'next' ? 1 : -1);
  }
</script>

<svelte:window onkeydown={onKeydown} />

<div class="flex min-h-0 flex-1 flex-col">
  {#if !tab}
    <!-- Onglet fermé ou déplacé : la fenêtre va changer de contenu. -->
  {:else if status === 'loading' && !guide}
    <p class="p-4 text-center text-text/60">{t('reader.loading')}</p>
  {:else if !guide}
    <div class="flex flex-1 flex-col items-center justify-center gap-3 p-4 text-center">
      <p class="text-text/70">{t('reader.missing')}</p>
      {#if isMainWindow()}
        <button
          type="button"
          class="rounded-lg bg-accent px-3 py-1.5 font-semibold text-accent-ink hover:brightness-110 disabled:opacity-60"
          disabled={guides.downloading.has(tab.guideId)}
          onclick={download}
        >
          {guides.downloading.has(tab.guideId) ? t('reader.downloading') : t('reader.download')}
        </button>
        {#if downloadError}<p class="text-xs text-red-300">{t('reader.downloadFailed')}</p>{/if}
      {:else}
        <p class="text-xs text-text/50">{t('reader.missingDetached')}</p>
      {/if}
    </div>
  {:else}
    <StepHeader
      {index}
      {count}
      {pos}
      controlled={showControlled}
      onSeek={(i) => setStep(ref, guide, i)}
      onCopy={(p) => void copyPosition(p)}
      onUpdate={updatable ? () => void update() : undefined}
      updating={guideId !== null && guides.downloading.has(guideId)}
    />
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div
      bind:this={body}
      class="min-h-0 flex-1 overflow-y-auto px-3 pt-1 pb-3"
      onwheel={() => interact(ref)}
      onpointerdown={() => interact(ref)}
    >
      {#if step}
        {#if step.name}<h2 class="mb-1.5 text-[0.95em] font-semibold">{step.name}</h2>{/if}
        <StepContent
          html={step.html}
          {checked}
          {onToggle}
          onPosition={(p) => void copyPosition(p)}
          {onGuideLink}
        />
      {:else}
        <p class="p-4 text-center text-text/60">{t('reader.noSteps')}</p>
      {/if}
    </div>
    <StepNav {index} {count} {compact} onPrevious={() => move(-1)} onNext={() => move(1)} />
  {/if}
</div>
