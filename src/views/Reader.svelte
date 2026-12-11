<script lang="ts">
  import BookOpen from '@lucide/svelte/icons/book-open';
  import ViewPlaceholder from '../components/ViewPlaceholder.svelte';
  import { t } from '../lib/i18n';
</script>

<ViewPlaceholder icon={BookOpen} title={t('nav.guides')} hint={t('view.reader.hint')} />
