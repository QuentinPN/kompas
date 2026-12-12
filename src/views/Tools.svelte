<script lang="ts">
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import DataCredits from '../components/tools/DataCredits.svelte';
  import GameDataGate from '../components/tools/GameDataGate.svelte';
  import { isToolAvailable, TOOLS, type Tool } from '../components/tools/registry';
  import { t } from '../lib/i18n';
  import { router } from '../lib/router.svelte';

  const open = $derived(TOOLS.find((tool) => tool.id === router.tool && isToolAvailable(tool)));
  const main = TOOLS.filter((tool) => tool.section === 'main');
  const soon = TOOLS.filter((tool) => tool.section === 'soon');
</script>

{#snippet card(tool: Tool)}
  {@const ready = isToolAvailable(tool)}
  <li>
    <button
      type="button"
      class="flex w-full items-center gap-2.5 rounded-xl bg-white/[0.05] p-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-accent enabled:hover:bg-white/[0.08] disabled:opacity-45"
      disabled={!ready}
      onclick={() => (router.tool = tool.id)}
    >
      <span
        class="grid size-8 shrink-0 place-items-center rounded-lg text-text/90"
        style:background={tool.color}
      >
        <tool.icon size={16} />
      </span>
      <span class="min-w-0 flex-1">
        <span class="block text-[13px] font-semibold">{t(tool.name)}</span>
        <span class="block truncate text-[11px] text-text/55">{t(tool.description)}</span>
      </span>
      {#if !ready && tool.section === 'main'}
        <span class="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-text/70">
          {t('tools.soon')}
        </span>
      {/if}
    </button>
  </li>
{/snippet}

<section class="flex min-h-full flex-col gap-2 p-2.5">
  {#if open?.component}
    <button
      type="button"
      class="inline-flex items-center gap-1 self-start rounded-md px-1 py-0.5 text-[12px] text-text/70 hover:text-text focus-visible:outline-2 focus-visible:outline-accent"
      onclick={() => (router.tool = null)}
    >
      <ArrowLeft size={14} />
      {t('tools.back')}
    </button>
    {#if open.gameData}
      <GameDataGate><open.component /></GameDataGate>
      <DataCredits />
    {:else}
      <open.component />
    {/if}
  {:else}
    <h2 class="px-0.5 text-[10px] tracking-wider text-text/50 uppercase">{t('tools.title')}</h2>
    <ul class="flex flex-col gap-1.5">
      {#each main as tool (tool.id)}{@render card(tool)}{/each}
    </ul>
    {#if soon.length > 0}
      <h2 class="mt-1 px-0.5 text-[10px] tracking-wider text-text/50 uppercase">
        {t('tools.soon')}
      </h2>
      <ul class="flex flex-col gap-1.5">
        {#each soon as tool (tool.id)}{@render card(tool)}{/each}
      </ul>
    {/if}
  {/if}
</section>
