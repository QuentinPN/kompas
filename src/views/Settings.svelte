<script lang="ts">
  import Settings from '@lucide/svelte/icons/settings';
  import ViewPlaceholder from '../components/ViewPlaceholder.svelte';
  import { t } from '../lib/i18n';
</script>

<ViewPlaceholder icon={Settings} title={t('nav.settings')} hint={t('view.settings.hint')} />
