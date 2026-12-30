<script lang="ts">
	import DocumentArticle from "#lib/documents/document-article.svelte";
	import DocumentShell from "#lib/documents/document-shell.svelte";
	import { privacyNotice } from "#lib/documents/privacy-notice.ts";
</script>

<svelte:head>
	<title>Data Privacy Notice · Catalyst</title>
</svelte:head>

<DocumentShell current="privacy">
	<DocumentArticle
		doc={privacyNotice}
		related={{
			description:
				"Review the rules for using Catalyst as a student, company representative, adviser, auditor, or administrator.",
			href: "/terms-and-conditions",
			label: "Terms and Conditions",
		}}
	/>
</DocumentShell>
