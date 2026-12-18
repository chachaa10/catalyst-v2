<script lang="ts">
	import { Questionnaire as QuestionnairePrimitive } from "@shadcn-svelte/primitives/questionnaire";
	import { cn } from "#lib/utils.js";
	import type { Snippet } from "svelte";
	import type { EventHandler, FormEventHandler, HTMLFormAttributes } from "svelte/elements";

	type QuestionnaireOwnProps = {
		defaultItem?: string;
		item?: string;
		items?: readonly QuestionnairePrimitive.QuestionnaireItemDefinition[];
		noValidate?: boolean;
		onItemChange?: (item: string) => void;
		onReset?: FormEventHandler<HTMLFormElement>;
		onSubmit?: EventHandler<SubmitEvent, HTMLFormElement>;
		shortcuts?: QuestionnairePrimitive.QuestionnaireShortcutMode;
		child?: Snippet<
			[
				{
					current: number;
					first: boolean;
					last: boolean;
					total: number;
					props: Record<string, unknown>;
				},
			]
		>;
		children?: Snippet;
	};
	type QuestionnaireProps = QuestionnaireOwnProps &
		Omit<HTMLFormAttributes, keyof QuestionnaireOwnProps | "style" | "id"> &
		Pick<QuestionnairePrimitive.RootProps, "style" | "id" | "ref">;

	let {
		class: className,
		item = $bindable(undefined),
		ref = $bindable(null),
		...restProps
	}: QuestionnaireProps = $props();
</script>

<QuestionnairePrimitive.Root
	bind:item={item as string}
	bind:ref
	data-slot="questionnaire"
	class={cn("gap-4 flex w-full min-w-0 flex-col", className)}
	{...restProps}
/>
