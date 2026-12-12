<script lang="ts">
	import { enhance } from "$app/forms";
	import { Button } from "@ui-sdk/svelte/button";
	import { Checkbox, CheckboxIndicator } from "@ui-sdk/svelte/checkbox";
	import { CheckIcon } from "@lucide/svelte";
	import { Field, FieldDescription, FieldLabel } from "@ui-sdk/svelte/field";

	import DocumentArticle from "#lib/documents/document-article.svelte";
	import { schoolTerms } from "#lib/documents/terms.ts";

	import type { ActionData, PageData } from "./$types";

	interface Props {
		data: PageData;
		form: ActionData;
	}

	let { data, form }: Props = $props();
</script>

<svelte:head>
	<title>Terms and Conditions · Catalyst</title>
</svelte:head>

<DocumentArticle doc={schoolTerms} />

{#if data.signedIn && data.pendingVersion}
	<section class="mx-auto w-full max-w-3xl px-4 pb-12">
		<div class="rounded-xl border border-border bg-card p-5">
			{#if form?.error}
				<p
					class="mb-4 rounded-md border border-state-danger-ink/40 bg-state-danger-soft px-3 py-2 text-sm text-state-danger-ink"
					role="alert"
				>
					{form.error}
				</p>
			{/if}
			<form method="POST" class="flex flex-col gap-4" use:enhance>
				<Field name="agree">
					<Checkbox name="agree" value="on">
						<CheckboxIndicator>
							<CheckIcon aria-hidden="true" />
						</CheckboxIndicator>
					</Checkbox>
					<div class="flex flex-col">
						<FieldLabel>
							I agree to the Terms and Conditions and acknowledge that I have read the Data
							Privacy Notice
						</FieldLabel>
						<FieldDescription>
							Version {data.pendingVersion}. You must accept before you can use Catalyst.
						</FieldDescription>
					</div>
				</Field>
				<div>
					<Button
						type="submit"
						class="inline-flex min-h-11 items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90"
					>
						Accept and continue
					</Button>
				</div>
			</form>
		</div>
	</section>
{/if}
