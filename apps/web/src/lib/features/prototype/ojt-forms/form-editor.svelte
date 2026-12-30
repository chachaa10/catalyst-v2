<script lang="ts">
	import Delete02Icon from "@hugeicons/core-free-icons/Delete02Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { toast } from "svelte-sonner";

	import { Button } from "#lib/components/ui/button/index.js";
	import { Checkbox } from "#lib/components/ui/checkbox/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { cn } from "#lib/utils.js";

	import type { FormMeta } from "./meta.ts";
	import { statusLabel, statusTextClass } from "./meta.ts";
	import { photoDataUrlFromFile } from "./photo.ts";
	import type {
		FieldDef,
		FormValues,
		OjtFormDef,
		TableDef,
	} from "./schema.ts";
	import {
		cellName,
		editorSections,
		filledCount,
		isChecked,
		totalInputCount,
		valueOf,
	} from "./schema.ts";

	interface Props {
		form: OjtFormDef;
		meta: FormMeta;
		onChange: (name: string, value: string) => void;
		onResetForm: () => void;
		values: FormValues;
	}

	let { form, meta, onChange, onResetForm, values }: Props = $props();

	const sections = $derived(editorSections(form));
	const filled = $derived(filledCount(form, values));
	const total = $derived(totalInputCount(form));
	const percent = $derived(total === 0 ? 0 : Math.round((filled / total) * 100));

	const inputId = (field: FieldDef) =>
		`ojt-${form.id}-${field.name.replaceAll(".", "-")}`;

	const inputType = (field: FieldDef) => {
		if (field.kind === "date") {
			return "date";
		}

		if (field.kind === "email") {
			return "email";
		}

		if (field.kind === "time") {
			return "time";
		}

		return "text";
	};

	const inputValue = (event: Event) => {
		const target = event.currentTarget;

		if (
			target instanceof HTMLInputElement ||
			target instanceof HTMLTextAreaElement
		) {
			return target.value;
		}

		return "";
	};

	const tableSummary = (table: TableDef) =>
		table.summary?.compute(values) ?? "";

	const handlePhotoInput = async (event: Event, field: FieldDef) => {
		const target = event.currentTarget;

		if (!(target instanceof HTMLInputElement)) {
			return;
		}

		const file = target.files?.[0];
		target.value = "";

		if (file === undefined) {
			return;
		}

		try {
			const dataUrl = await photoDataUrlFromFile(file);
			onChange(field.name, dataUrl);
		} catch (error) {
			toast.error(
				error instanceof Error ? error.message : "The photo could not be uploaded."
			);
		}
	};
</script>

<section class="flex min-h-0 flex-col border-b border-border bg-background lg:border-e lg:border-b-0" aria-label={`${form.title} editor`}>
	<div class="border-b border-border px-4 py-4 sm:px-5">
		<div class="flex items-start justify-between gap-3">
			<div class="min-w-0">
				<div class="flex flex-wrap items-center gap-2">
					<span class="font-mono text-[11px] font-medium text-primary">Form {form.number}</span>
					<span class="text-border" aria-hidden="true">/</span>
					<span class={cn("text-[11px] font-medium", statusTextClass(meta))}>
						{statusLabel(meta)}
					</span>
				</div>
				<h2 class="mt-1.5 text-lg leading-6 font-semibold tracking-tight">{form.title}</h2>
				<p class="mt-1 text-xs leading-5 text-muted-foreground">{form.description}</p>
			</div>
			<Button
				type="button"
				variant="ghost"
				size="icon-sm"
				class="shrink-0 text-muted-foreground"
				aria-label={`Clear ${form.title} fields`}
				title="Clear this form"
				onclick={onResetForm}
			>
				<HugeiconsIcon icon={Delete02Icon} class="size-4" aria-hidden="true" />
			</Button>
		</div>

		<div class="mt-4 flex items-center gap-3">
			<div
				class="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted"
				role="progressbar"
				aria-label="Completed fields"
				aria-valuemin={0}
				aria-valuemax={100}
				aria-valuenow={percent}
			>
				<div class="h-full rounded-full bg-primary" style="width: {percent}%"></div>
			</div>
			<p class="shrink-0 text-[11px] text-muted-foreground tabular-nums">
				{filled} of {total} fields
			</p>
		</div>
	</div>

	<div class="min-h-0 flex-1 overflow-y-auto">
		<div class="flex flex-col gap-6 p-4 pb-8 sm:p-5">
			{#each sections as section (section.name)}
				<section class="flex flex-col gap-3" aria-label={section.name}>
					<div class="flex items-center gap-2">
						<span class="h-px w-4 bg-border" aria-hidden="true"></span>
						<h3 class="text-[10.5px] font-semibold tracking-[0.09em] text-muted-foreground uppercase">
							{section.name}
						</h3>
					</div>

					{#if section.fields.length > 0}
						<div class="grid grid-cols-2 gap-x-3 gap-y-3">
							{#each section.fields as field (field.name)}
								{#if field.kind === "checkbox"}
									<Field.Field
										orientation="horizontal"
										class="col-span-2 items-start gap-2.5 rounded-lg border border-border/70 bg-muted/20 px-3 py-2.5"
									>
										<Checkbox
											id={inputId(field)}
											checked={isChecked(values, field.name)}
											onCheckedChange={(checked) =>
												onChange(field.name, checked === true ? "true" : "")}
											class="mt-0.5"
										/>
										<Field.FieldLabel for={inputId(field)} class="text-xs leading-5 font-normal">
											{field.label}
										</Field.FieldLabel>
									</Field.Field>
								{:else}
									<Field.Field
										class={field.width === "half" || field.width === "third" ? "col-span-2 sm:col-span-1" : "col-span-2"}
									>
										<Field.FieldLabel for={inputId(field)} class="text-xs leading-4 font-medium">
											{field.label}
										</Field.FieldLabel>
										{#if field.kind === "photo"}
											{@const photoValue = valueOf(values, field.name)}
											<div class="flex items-center gap-3">
												{#if photoValue.length > 0}
													<img
														src={photoValue}
														alt="Uploaded preview"
														class="size-20 shrink-0 rounded-md border border-border object-cover"
													/>
												{:else}
													<div class="flex size-20 shrink-0 items-center justify-center rounded-md border border-dashed border-border bg-muted/30 text-center text-[10px] leading-4 text-muted-foreground">
														2 × 2 photo
													</div>
												{/if}
												<div class="flex min-w-0 flex-1 flex-col gap-2">
													<Input
														id={inputId(field)}
														type="file"
														accept="image/jpeg,image/png"
														class="h-9 text-xs file:mr-2"
														aria-label={field.label}
														onchange={(event) => void handlePhotoInput(event, field)}
													/>
													{#if photoValue.length > 0}
														<Button
															type="button"
															variant="outline"
															size="sm"
															class="w-fit"
															onclick={() => onChange(field.name, "")}
														>
															Remove photo
														</Button>
													{/if}
												</div>
											</div>
										{:else if field.kind === "textarea"}
											<Textarea
												id={inputId(field)}
												value={valueOf(values, field.name)}
												rows={field.rows ?? 3}
												placeholder={field.placeholder ?? "Type here"}
												class="min-h-20 text-[13px] leading-5"
												oninput={(event) => onChange(field.name, inputValue(event))}
											/>
										{:else}
											<Input
												id={inputId(field)}
												type={inputType(field)}
												value={valueOf(values, field.name)}
												placeholder={field.placeholder ?? "Type here"}
												maxlength={field.maxLength}
												class="h-9 text-[13px]"
												oninput={(event) => onChange(field.name, inputValue(event))}
											/>
										{/if}
										{#if field.hint}
											<p class="text-[11px] leading-4 text-muted-foreground">{field.hint}</p>
										{/if}
									</Field.Field>
								{/if}
							{/each}
						</div>
					{/if}

					{#each section.tables as table (table.name)}
						<div class="flex flex-col gap-2">
							{#if table.name === "pef"}
								<div class="flex flex-col gap-1.5">
									{#each table.rows as row (row.id)}
										{#if row.group === true}
											<p class="mt-2 px-1 text-[10.5px] font-semibold tracking-[0.07em] text-primary uppercase first:mt-0">
												{row.cells?.["factor"] ?? ""}
											</p>
										{:else}
											{@const maxPoints = Number(row.cells?.["maxPoints"] ?? 10)}
											{@const ratingName = cellName(table.name, row.id, "rating")}
											{@const rating = valueOf(values, ratingName)}
											{@const numeric = Number(rating)}
											{@const invalid =
												rating.trim().length > 0 &&
												(!Number.isFinite(numeric) || numeric < 0 || numeric > maxPoints)}
											<div class="rounded-lg border border-border/70 bg-card px-3 py-2">
												<div class="flex items-start justify-between gap-3">
													<div class="min-w-0">
														<p class="text-xs leading-4 text-foreground/90">
															{row.cells?.["factor"] ?? row.id}
														</p>
														{#if invalid}
															<p class="mt-1 text-[10.5px] text-destructive">
																Enter a rating from 0 to {maxPoints}.
															</p>
														{/if}
													</div>
													<div class="flex shrink-0 items-center gap-1.5">
														<Input
															type="number"
															min="0"
															max={maxPoints}
															value={rating}
															class="h-8 w-16 text-right text-xs tabular-nums"
															aria-label={`Rating for ${row.cells?.["factor"] ?? row.id}, maximum ${maxPoints}`}
															aria-invalid={invalid}
															oninput={(event) => onChange(ratingName, inputValue(event))}
														/>
														<span class="w-6 text-[11px] text-muted-foreground tabular-nums">
															/ {maxPoints}
														</span>
													</div>
												</div>
											</div>
										{/if}
									{/each}
								</div>
							{:else if table.name === "war"}
								<div class="flex flex-col gap-2">
									{#each table.rows as row (row.id)}
										{@const day = row.cells?.["day"] ?? row.id.toUpperCase()}
										{@const dateName = cellName(table.name, row.id, "date")}
										{@const timeName = cellName(table.name, row.id, "time")}
										{@const taskName = cellName(table.name, row.id, "accomplishment")}
										{@const hoursName = cellName(table.name, row.id, "hours")}
										<div class="rounded-lg border border-border/70 bg-card p-2.5">
											<div class="flex items-center gap-2">
												<span class="flex h-8 w-9 shrink-0 items-center justify-center rounded-md bg-muted text-[10.5px] font-semibold tracking-wide text-muted-foreground">
													{day}
												</span>
												<Input
													value={valueOf(values, dateName)}
													placeholder="Date"
													class="h-8 min-w-0 flex-1 text-xs"
													aria-label={`${day} date`}
													oninput={(event) => onChange(dateName, inputValue(event))}
												/>
												<Input
													value={valueOf(values, hoursName)}
													placeholder="8H"
													class="h-8 w-16 shrink-0 text-center text-xs tabular-nums"
													aria-label={`${day} hours`}
													oninput={(event) => onChange(hoursName, inputValue(event))}
												/>
											</div>
											<Input
												value={valueOf(values, timeName)}
												placeholder="Time, e.g. 8:00 AM – 5:00 PM"
												class="mt-2 h-8 text-xs"
												aria-label={`${day} time`}
												oninput={(event) => onChange(timeName, inputValue(event))}
											/>
											<Textarea
												value={valueOf(values, taskName)}
												rows={2}
												placeholder="Tasks completed (past tense)"
												class="mt-2 min-h-[52px] text-xs leading-4"
												aria-label={`${day} accomplishment`}
												oninput={(event) => onChange(taskName, inputValue(event))}
											/>
										</div>
									{/each}
								</div>
							{:else if table.name === "ledger"}
								<div class="flex flex-col gap-2.5">
									{#each table.rows as row, rowIndex (row.id)}
										<div class="rounded-lg border border-border/70 bg-card p-3">
											<p class="mb-2 text-[10px] font-semibold tracking-[0.07em] text-muted-foreground uppercase">
												Assignment {rowIndex + 1}
											</p>
											<div class="flex flex-col gap-2">
												{#each table.columns as column (column.key)}
													{@const name = cellName(table.name, row.id, column.key)}
													<Field.Field>
														<Field.FieldLabel for={`${form.id}-${name}`} class="text-[11px] font-medium">
															{column.label}
														</Field.FieldLabel>
														<Input
															id={`${form.id}-${name}`}
															value={valueOf(values, name)}
															placeholder={column.placeholder ?? "Type here"}
															class="h-8 text-xs"
															oninput={(event) => onChange(name, inputValue(event))}
														/>
													</Field.Field>
												{/each}
											</div>
										</div>
									{/each}
								</div>
							{/if}

							{#if table.summary}
								<div class="flex items-center justify-between gap-3 rounded-lg bg-muted/50 px-3 py-2 text-xs">
									<span class="text-muted-foreground">{table.summary.label}</span>
									<span class="font-semibold tabular-nums">{tableSummary(table)}</span>
								</div>
							{/if}
						</div>
					{/each}
				</section>
			{/each}

			<p class="text-[11px] leading-4 text-muted-foreground">
				Empty fields are allowed. Downloading keeps blanks so you can finish on paper.
			</p>
		</div>
	</div>
</section>
