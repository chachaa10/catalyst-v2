<script lang="ts">
	import DocumentArticle from "#lib/documents/document-article.svelte";
	import { privacyNotice } from "#lib/documents/privacy-notice.ts";
</script>

<svelte:head>
	<title>Data Privacy Notice · Catalyst</title>
</svelte:head>

<DocumentArticle doc={privacyNotice} />
