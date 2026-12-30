<script lang="ts">
	import CheckmarkCircle02Icon from "@hugeicons/core-free-icons/CheckmarkCircle02Icon";
	import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
	import FileEditIcon from "@hugeicons/core-free-icons/FileEditIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Button } from "#lib/components/ui/button/index.js";
	import { cn } from "#lib/utils.js";

	import type { FormMeta } from "./meta.ts";
	import { initialMeta, statusLabel, statusTextClass } from "./meta.ts";
	import type { OjtFormDef } from "./schema.ts";

	interface Props {
		activeId: string;
		forms: OjtFormDef[];
		metaByForm: Record<string, FormMeta>;
		onSelect: (id: string) => void;
	}

	let { activeId, forms, metaByForm, onSelect }: Props = $props();

	const groups = $derived.by(() => [
		{
			id: "pre",
			label: "Before internship",
			forms: forms.filter((form) => form.category === "pre"),
		},
		{
			id: "during",
			label: "During internship",
			forms: forms.filter((form) => form.category === "during"),
		},
	]);

	const metaFor = (id: string) => metaByForm[id] ?? initialMeta();
</script>

<aside
	class="flex min-h-0 flex-col border-b border-border bg-muted/20 lg:border-e lg:border-b-0"
	aria-label="OJT forms"
>
	<div class="flex items-baseline justify-between px-4 pt-4 pb-2">
		<p class="text-sm font-semibold">Forms</p>
		<p class="text-xs text-muted-foreground">{forms.length} documents</p>
	</div>

	<nav
		class="grid grid-cols-1 gap-3 p-3 lg:flex lg:min-h-0 lg:flex-1 lg:flex-col lg:gap-2 lg:overflow-y-auto lg:px-3 lg:py-1"
		aria-label="OJT document list"
	>
		{#each groups as group (group.id)}
			<div class="min-w-0">
				<p class="px-1 pb-1 text-[10.5px] font-semibold tracking-[0.08em] text-muted-foreground uppercase lg:px-2">
					{group.label}
				</p>
				<ul class="grid grid-cols-2 gap-2 lg:flex lg:flex-col lg:gap-0.5">
					{#each group.forms as form (form.id)}
						{@const meta = metaFor(form.id)}
						{@const active = activeId === form.id}
						<li class="min-w-0">
							<Button
								type="button"
								variant="ghost"
								class={cn(
									"h-auto w-full min-w-0 justify-start gap-2.5 rounded-lg px-2 py-2 text-left whitespace-normal",
									active
										? "border border-border bg-card text-foreground shadow-xs hover:bg-card"
										: "border border-transparent text-foreground/85 hover:bg-muted/70"
								)}
								aria-current={active ? "true" : undefined}
								onclick={() => onSelect(form.id)}
							>
								<span
									class={cn(
										"flex size-7 shrink-0 items-center justify-center rounded-lg border text-[11px] font-semibold tabular-nums",
										active
											? "border-primary/25 bg-primary text-primary-foreground"
											: "border-border bg-background text-muted-foreground"
									)}
								>
									{form.number}
								</span>
								<span class="flex min-w-0 flex-1 flex-col gap-0.5">
									<span class="truncate text-[12.5px] font-medium">{form.shortTitle}</span>
									<span class={cn("flex items-center gap-1 text-[11px]", statusTextClass(meta))}>
										{#if meta.status === "uploaded"}
											<HugeiconsIcon
												icon={CheckmarkCircle02Icon}
												class="size-3 shrink-0"
												aria-hidden="true"
											/>
										{:else if meta.status === "downloaded"}
											<HugeiconsIcon
												icon={Download01Icon}
												class="size-3 shrink-0"
												aria-hidden="true"
											/>
										{:else}
											<HugeiconsIcon
												icon={FileEditIcon}
												class="size-3 shrink-0"
												aria-hidden="true"
											/>
										{/if}
										{statusLabel(meta)}
									</span>
								</span>
							</Button>
						</li>
					{/each}
				</ul>
			</div>
		{/each}
	</nav>

	<div class="hidden border-t border-border px-4 py-3 text-[11px] leading-4 text-muted-foreground lg:block">
		Changes save in this browser. Uploaded signed copies stay in this session.
	</div>
</aside>
