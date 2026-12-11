<script lang="ts">
  import { toast } from '../lib/state';
</script>

<div
  class="pointer-events-none fixed inset-x-0 bottom-16 z-40 flex justify-center px-3"
  role="status"
  aria-live="polite"
>
  {#if toast.text}
    {#key toast.key}
      <span
        class="toast rounded-full border border-white/10 bg-[#1d2230] px-3 py-1 text-xs font-medium text-text shadow-lg"
      >
        {toast.text}
      </span>
    {/key}
  {/if}
</div>

<style>
  .toast {
    animation: toast-in 140ms ease-out;
  }
  @keyframes toast-in {
    from {
      opacity: 0;
      transform: translateY(6px);
    }
  }
</style>
