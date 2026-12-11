<script lang="ts">
  import type { Component } from 'svelte';

  let {
    icon: Icon,
    title,
    hint,
  }: { icon: Component<{ size?: number }>; title: string; hint: string } = $props();
</script>

<section class="flex h-full flex-col items-center justify-center gap-2 p-6 text-center">
  <span class="text-accent"><Icon size={32} /></span>
  <h1 class="text-base font-semibold">{title}</h1>
  <p class="text-text/60">{hint}</p>
</section>
