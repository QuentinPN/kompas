<script lang="ts">
  import MapPinned from '@lucide/svelte/icons/map-pinned';
  import ViewPlaceholder from '../components/ViewPlaceholder.svelte';
  import { t } from '../lib/i18n';
</script>

<ViewPlaceholder icon={MapPinned} title={t('nav.hunt')} hint={t('view.hunt.hint')} />
