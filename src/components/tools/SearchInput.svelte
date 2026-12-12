<script lang="ts">
  import Search from '@lucide/svelte/icons/search';

  let { value = $bindable(), placeholder }: { value: string; placeholder: string } = $props();
</script>

<label class="flex items-center gap-2 rounded-lg bg-white/[0.06] px-2.5 py-1.5 text-[12px]">
  <Search size={14} class="shrink-0 text-text/50" />
  <input
    type="search"
    bind:value
    {placeholder}
    aria-label={placeholder}
    class="min-w-0 flex-1 bg-transparent outline-none placeholder:text-text/50 select-text"
  />
</label>
