<script lang="ts">
  import CalendarDays from '@lucide/svelte/icons/calendar-days';
  import ViewPlaceholder from '../components/ViewPlaceholder.svelte';
  import { t } from '../lib/i18n';
</script>

<ViewPlaceholder icon={CalendarDays} title={t('nav.almanax')} hint={t('view.almanax.hint')} />
