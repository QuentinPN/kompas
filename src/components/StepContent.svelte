<script lang="ts">
  import { openExternal } from '../lib/platform/opener';
  import { sanitizeStepHtml } from '../lib/sanitize';
  import { t } from '../lib/i18n';
  import {
    addQuestTitles,
    checkboxIndex,
    handleImageError,
    resolveStepClick,
    syncCheckboxes,
    wrapPositions,
  } from '../lib/step_dom';
  import type { Pos } from '../lib/types';
  import ImageZoom from './ImageZoom.svelte';

  // `onGuideLink` : `guideId` 0 = guide courant ; `step` = numéro 1-based dans le guide cible ;
  // `stepId` = identifiant réel de l'étape (fait foi sur `step`, périmé si le guide a changé).
  let {
    html,
    checked,
    onToggle,
    onPosition,
    onGuideLink,
  }: {
    html: string;
    checked: number[];
    onToggle: (index: number) => void;
    onPosition: (p: Pos) => void;
    onGuideLink: (guideId: number, step: number | null, stepId?: number | null) => void;
  } = $props();

  let root: HTMLElement | undefined = $state();
  let zoomed: { src: string; alt: string } | null = $state(null);

  const safeHtml = $derived(sanitizeStepHtml(html));

  const QUEST_STATUS: Record<string, string> = {
    start: 'reader.questStart',
    in_progress: 'reader.questInProgress',
    end: 'reader.questEnd',
  };

  // `{@html}` remplace le DOM quand `safeHtml` change : on re-décore alors, jamais autrement.
  $effect(() => {
    void safeHtml;
    if (!root) return;
    addQuestTitles(root, (status) => t(QUEST_STATUS[status] ?? status));
    wrapPositions(root);
  });

  $effect(() => {
    void safeHtml;
    if (root) syncCheckboxes(root, checked);
  });

  // L'événement `error` ne remonte pas : on l'écoute en capture sur la racine, qui survit au `{@html}`.
  $effect(() => {
    const node = root;
    if (!node) return;
    const onImageError = (event: Event) => {
      if (event.target instanceof HTMLImageElement) handleImageError(event.target, t);
    };
    node.addEventListener('error', onImageError, true);
    return () => node.removeEventListener('error', onImageError, true);
  });

  function activate(target: EventTarget | null) {
    const action = resolveStepClick(target);
    if (!action) return;
    if (action.kind === 'position') onPosition(action.pos);
    else if (action.kind === 'external') void openExternal(action.url);
    else if (action.kind === 'guide') onGuideLink(action.guideId, action.step, action.stepId);
    else zoomed = { src: action.src, alt: action.alt };
  }

  function onClick(event: MouseEvent) {
    // Aucun lien ne navigue dans l'application, même refusé par `resolveStepClick`.
    if (event.target instanceof Element && event.target.closest('a')) event.preventDefault();
    activate(event.target);
  }

  function onKeydown(event: KeyboardEvent) {
    if ((event.key === 'Enter' || event.key === ' ') && event.target instanceof Element) {
      if (event.target.closest('.pos-chip, .guide-step')) {
        event.preventDefault();
        activate(event.target);
      }
    }
  }

  function onChange(event: Event) {
    const box = event.target;
    if (root && box instanceof HTMLInputElement && box.type === 'checkbox') {
      const index = checkboxIndex(root, box);
      if (index >= 0) onToggle(index);
      // Case cochée à la souris : le focus la quitte pour que ← / → changent encore d'étape.
      if (!box.matches(':focus-visible')) box.blur();
    }
  }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<div
  class="step-content"
  bind:this={root}
  onclick={onClick}
  onauxclick={(e) => e.preventDefault()}
  onkeydown={onKeydown}
  onchange={onChange}
>
  <!-- eslint-disable-next-line svelte/no-at-html-tags -- HTML assaini par sanitizeStepHtml -->
  {@html safeHtml}
</div>

{#if zoomed}
  <ImageZoom src={zoomed.src} alt={zoomed.alt} onClose={() => (zoomed = null)} />
{/if}

<style>
  .step-content {
    user-select: text;
    line-height: 1.45;
    overflow-wrap: anywhere;
  }
  .step-content :global(p) {
    margin: 0 0 0.35em;
    min-height: 1em;
  }
  .step-content :global(a) {
    color: var(--accent);
    text-decoration: underline;
    cursor: pointer;
  }
  .step-content :global(ul),
  .step-content :global(ol) {
    margin: 0.25em 0;
    padding-left: 1.25em;
  }
  .step-content :global(ul[data-type]),
  .step-content :global(ul:has(> li > label > input)) {
    list-style: none;
    padding-left: 0;
  }
  .step-content :global(li:has(> label > input)) {
    display: flex;
    gap: 0.5em;
    align-items: flex-start;
  }
  .step-content :global(li > label) {
    display: inline-flex;
    padding-top: 0.15em;
  }
  .step-content :global(input[type='checkbox']) {
    accent-color: var(--accent);
    width: 1.1em;
    height: 1.1em;
    cursor: pointer;
  }
  .step-content :global(.quest-block) {
    margin: 0.5em 0;
    padding: 0.4em 0.7em;
    border-left: 3px solid var(--accent);
    border-radius: 0 var(--radius) var(--radius) 0;
    background: rgb(255 255 255 / 0.05);
  }
  .step-content :global(.quest-title) {
    display: flex;
    align-items: center;
    gap: 0.5em;
    margin-bottom: 0.25em;
    font-weight: 600;
    color: var(--accent);
  }
  .step-content :global(.quest-status) {
    padding: 0 0.45em;
    border-radius: 999px;
    font-size: 0.8em;
    font-weight: 500;
    color: var(--text);
    background: rgb(255 255 255 / 0.1);
  }
  .step-content :global(.quest-status-start) {
    color: var(--accent-ink);
    background: var(--accent);
  }
  .step-content :global(.quest-status-end) {
    color: var(--tag);
    background: rgb(253 224 71 / 0.14);
  }
  /* Images : plafonnées à 40vh, proportions gardées, jamais agrandies. */
  .step-content :global(img) {
    display: block;
    width: auto;
    height: auto;
    max-width: 100%;
    max-height: 40vh;
    margin: 0.35em 0;
    border-radius: 6px;
    cursor: zoom-in;
  }
  .step-content :global(img.img-small) {
    max-width: 20%;
  }
  .step-content :global(img.img-medium) {
    max-width: 50%;
  }
  .step-content :global(img.img-large) {
    max-width: 100%;
  }
  /* Cadre « Dark glass » d'une image qui n'a pas pu charger : garde la classe de largeur de l'image. */
  .step-content :global(.broken-image) {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4em 0.75em;
    box-sizing: border-box;
    min-width: 11em;
    max-width: 100%;
    margin: 0.35em 0;
    padding: 0.5em 0.7em;
    border: 1px solid rgb(255 255 255 / 0.12);
    border-radius: 6px;
    font-size: 0.9em;
    color: rgb(230 232 238 / 0.75);
    background: rgb(255 255 255 / 0.06);
    backdrop-filter: blur(8px);
  }
  .step-content :global(.broken-image.img-small) {
    max-width: max(20%, 11em);
  }
  .step-content :global(.broken-image.img-medium) {
    max-width: 50%;
  }
  .step-content :global(.broken-image-message),
  .step-content :global(.broken-image-actions) {
    display: inline-flex;
    align-items: center;
    gap: 0.5em;
  }
  .step-content :global(.broken-image-actions) {
    flex-wrap: wrap;
  }
  .step-content :global(.broken-image button) {
    padding: 0.1em 0.6em;
    border: 1px solid rgb(45 212 191 / 0.5);
    border-radius: 999px;
    font: inherit;
    color: var(--accent);
    background: rgb(45 212 191 / 0.1);
    cursor: pointer;
  }
  .step-content :global(.broken-image button:hover),
  .step-content :global(.broken-image button:focus-visible) {
    background: rgb(45 212 191 / 0.25);
    outline: none;
  }
  /* Étiquettes d'entités du jeu : jaune doux, icône en ligne. */
  .step-content :global([class*='tag-']),
  .step-content :global(.guide-step) {
    display: inline-flex;
    align-items: center;
    gap: 0.25em;
    padding: 0 0.4em;
    border-radius: 999px;
    vertical-align: baseline;
  }
  .step-content :global([class*='tag-']) {
    color: var(--tag);
    background: rgb(253 224 71 / 0.12);
  }
  .step-content :global(.guide-step) {
    color: var(--accent);
    background: rgb(45 212 191 / 0.12);
    cursor: pointer;
  }
  .step-content :global([class*='tag-'] img),
  .step-content :global(.guide-step img) {
    display: inline-block;
    max-height: 1.2em;
    max-width: 1.2em;
    margin: 0;
    border-radius: 0;
    cursor: inherit;
  }
  .step-content :global(.pos-chip) {
    padding: 0 0.3em;
    border-radius: 6px;
    color: var(--accent);
    background: rgb(45 212 191 / 0.14);
    cursor: pointer;
  }
  .step-content :global(.pos-chip:hover),
  .step-content :global(.pos-chip:focus-visible) {
    background: rgb(45 212 191 / 0.28);
    outline: none;
  }
</style>
