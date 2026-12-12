<script lang="ts">
	import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
	import ArrowUp01Icon from "@hugeicons/core-free-icons/ArrowUp01Icon";
	import ChevronDownIcon from "@hugeicons/core-free-icons/ChevronDownIcon";
	import EyeOffIcon from "@hugeicons/core-free-icons/EyeOffIcon";
	import FunnelIcon from "@hugeicons/core-free-icons/FunnelIcon";
	import PinIcon from "@hugeicons/core-free-icons/PinIcon";
	import FormIcon from "@hugeicons/core-free-icons/FormIcon";
	import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import { FlexRender } from "@tanstack/svelte-table";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Calendar from "#lib/components/ui/calendar/index.js";
	import * as Carousel from "#lib/components/ui/carousel/index.js";
	import { ChartContainer } from "#lib/components/ui/chart/index.js";
	import * as Checkbox from "#lib/components/ui/checkbox/index.js";
	import * as DropdownMenu from "#lib/components/ui/dropdown-menu/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as RangeCalendar from "#lib/components/ui/range-calendar/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import * as Table from "#lib/components/ui/table/index.js";
	import type { DesignSystemCatalogModel, DemoSnippet, HeadSnippet } from "@/lib/features/design-system/model.svelte.js";

	let { demo, head, model = $bindable() }: { demo: DemoSnippet; head: HeadSnippet; model: DesignSystemCatalogModel } = $props();
</script>

		<section>
			{@render head("data", "Data display", "Tables, calendars, carousel, and the chart container. The chart bars are placeholder children inside ChartContainer; layerchart renders real charts in feature code.")}

			<div class="mt-4">
				{@render demo("flexible table — TanStack", RenderFlexibleTable)}
			</div>

			<div class="mt-4 grid gap-4 lg:grid-cols-2">
				{@render demo("table", RenderTable)}
				{@render demo("calendar / range-calendar", RenderCalendars)}
				{@render demo("carousel", RenderCarousel)}
				{@render demo("chart container", RenderChart)}
			</div>
		</section>

		{#snippet RenderTable()}
			<Table.Root>
				<Table.Caption>A list of your recent invoices.</Table.Caption>
				<Table.Header>
					<Table.Row>
						<Table.Head class="w-28">Invoice</Table.Head>
						<Table.Head>Status</Table.Head>
						<Table.Head class="text-right">Amount</Table.Head>
					</Table.Row>
				</Table.Header>
				<Table.Body>
					{#each model.tableRows as [invoice, status, amount] (invoice)}
						<Table.Row>
							<Table.Cell class="font-medium">{invoice}</Table.Cell>
							<Table.Cell>{status}</Table.Cell>
							<Table.Cell class="text-right">{amount}</Table.Cell>
						</Table.Row>
					{/each}
				</Table.Body>
				<Table.Footer>
					<Table.Row>
						<Table.Cell colspan={2}>Total</Table.Cell>
						<Table.Cell class="text-right">$1,150.00</Table.Cell>
					</Table.Row>
				</Table.Footer>
			</Table.Root>
		{/snippet}

		{#snippet RenderFlexibleTable()}
			<div class="grid gap-4">
				<div class="flex flex-wrap items-center gap-2">
					<Input
						placeholder="Filter all columns…"
						value={model.flexTable.atoms.globalFilter.get() ?? ""}
						oninput={model.flexSetSearch}
						class="max-w-sm flex-1"
					/>
					<DropdownMenu.Root>
						<DropdownMenu.Trigger>
							{#snippet child({ props })}
								<Button variant="outline" size="sm" {...props}>
									Status
									{#if ((model.flexTable.getColumn("status")?.getFilterValue() as string[] | undefined) ?? []).length > 0}
										<span class="ml-1 rounded-full bg-state-info-soft px-1.5 py-0.5 font-mono text-[10px] text-state-info-ink">
											{((model.flexTable.getColumn("status")?.getFilterValue() as string[] | undefined) ?? []).length}
										</span>
									{/if}
								</Button>
							{/snippet}
						</DropdownMenu.Trigger>
						<DropdownMenu.Content align="start" class="w-52">
							<DropdownMenu.Label>Filter by status</DropdownMenu.Label>
							<DropdownMenu.Separator />
							{#each ["Published", "Pending review", "Needs revision", "Draft", "Closed"] as status (status)}
								<DropdownMenu.CheckboxItem
									checked={((model.flexTable.getColumn("status")?.getFilterValue() as string[] | undefined) ?? []).includes(status)}
									onCheckedChange={(checked) => model.flexToggleStatus(status, checked === true)}
								>
									<span class="flex flex-1 items-center justify-between gap-4">
										<span>{status}</span>
										<span class="font-mono text-[11px] text-muted-foreground">{model.flexTable.getColumn("status")?.getFacetedUniqueValues().get(status) ?? 0}</span>
									</span>
								</DropdownMenu.CheckboxItem>
							{/each}
						</DropdownMenu.Content>
					</DropdownMenu.Root>
					{#if (model.flexTable.atoms.globalFilter.get() ?? "") !== "" || ((model.flexTable.getColumn("status")?.getFilterValue() as string[] | undefined) ?? []).length > 0}
						<Button variant="ghost" size="sm" onclick={model.flexResetFilters}>Reset</Button>
					{/if}
					<div class="ml-auto">
						<DropdownMenu.Root>
							<DropdownMenu.Trigger>
								{#snippet child({ props })}
									<Button variant="outline" size="sm" {...props}>View</Button>
								{/snippet}
							</DropdownMenu.Trigger>
							<DropdownMenu.Content align="end">
								<DropdownMenu.Label>Toggle columns</DropdownMenu.Label>
								<DropdownMenu.Separator />
								{#each model.flexTable.getAllColumns().filter((c) => c.getCanHide()) as column (column.id)}
									<DropdownMenu.CheckboxItem
										checked={column.getIsVisible()}
										onCheckedChange={(checked) => column.toggleVisibility(checked === true)}
										class="capitalize"
									>
										{column.id}
									</DropdownMenu.CheckboxItem>
								{/each}
							</DropdownMenu.Content>
						</DropdownMenu.Root>
					</div>
				</div>

				<div class="overflow-hidden rounded-md border">
					<Table.Root>
						<Table.Header>
							<Table.Row>
{#each model.flexOrderedHeaders() as header (header.id)}
<Table.Head
									draggable={header.column.id !== "select"} ondragstart={(e) => model.flexDragStart(e, header.column.id)} ondragend={model.flexDragEnd} data-flex-col={header.column.id} ondragenter={(e) => model.flexDragOver(e, header.column.id)} ondragover={(e) => model.flexDragOver(e, header.column.id)}
									ondrop={(e) => model.flexDrop(e, header.column.id)}
									class={model.flexDragId === header.column.id ? "cursor-grabbing shadow-[inset_0_0_0_2px_var(--ring)]" : model.flexOverId === header.column.id ? "cursor-grab outline-2 outline-dashed outline-ring outline-offset-[-2px]" : header.column.id !== "select" ? "cursor-grab" : undefined}
									aria-sort={header.column.getIsSorted() === "asc"
									? "ascending"
									: header.column.getIsSorted() === "desc"
									? "descending"
									: "none"}
								>
									{#if header.column.id === "select"}
												<Checkbox.Root
													checked={model.flexTable.getIsAllRowsSelected()}
													onCheckedChange={(checked) => model.flexTable.toggleAllRowsSelected(checked === true)}
													aria-label="Select all"
												/>
											{:else if header.column.getCanSort()}
												<span class="group flex items-center gap-1">
													<HugeiconsIcon
														icon={model.flexColumnIcons[header.column.id] ?? FormIcon}
														class="size-4 shrink-0 text-muted-foreground"
													/>
													<span
														class="inline-flex h-8 flex-1 cursor-grab items-center justify-start gap-1 px-1 text-left text-sm font-medium text-muted-foreground transition-colors hover:font-bold hover:text-foreground active:cursor-grabbing"
													>
														<span class="flex-1 text-left"><FlexRender {header} /></span>
													</span>
													<DropdownMenu.Root>
														<DropdownMenu.Trigger>
															{#snippet child({ props })}
																<Button
																	variant="ghost"
																	size="icon"
																	class="size-6 shrink-0 focus-visible:ring-0 focus-visible:border-transparent"
																	aria-label={"Column options for " + header.column.id}
																	{...props}
																	draggable={false}
																	onmousedown={(e) => e.preventDefault()}
																>
																	<HugeiconsIcon icon={ChevronDownIcon} class="size-4" />
																</Button>
															{/snippet}
														</DropdownMenu.Trigger>
														<DropdownMenu.Content
																	side={model.flexIsRightEdgeColumn(header.column.id) ? "top" : "bottom"}
																	align={model.flexIsRightEdgeColumn(header.column.id) ? "end" : "start"}
																	customAnchor={model.flexIsRightEdgeColumn(header.column.id)
																		? null
																		: `th[data-flex-col="${header.column.id}"]`}
																	alignOffset={model.flexIsRightEdgeColumn(header.column.id)
																		? undefined
																		: (typeof document === "undefined"
																			? 0
																			: ((document.querySelector(`th[data-flex-col="${header.column.id}"]`) as HTMLElement | null)
																				?.offsetWidth ?? 0) + 4)}
																	class="w-48"
																		>
															<DropdownMenu.Item onSelect={() => header.column.toggleSorting(false)}>
																<HugeiconsIcon icon={ArrowUp01Icon} class="size-4" /> Sort ascending {#if header.column.getIsSorted() === "asc"}<HugeiconsIcon icon={Tick02Icon} class="ml-auto size-4" />{/if}
															</DropdownMenu.Item>
															<DropdownMenu.Item onSelect={() => header.column.toggleSorting(true)}>
																<HugeiconsIcon icon={ArrowDown01Icon} class="size-4" /> Sort descending {#if header.column.getIsSorted() === "desc"}<HugeiconsIcon icon={Tick02Icon} class="ml-auto size-4" />{/if}
															</DropdownMenu.Item>
															<DropdownMenu.Separator />
															<DropdownMenu.Sub>
																<DropdownMenu.SubTrigger>
																	<HugeiconsIcon icon={FunnelIcon} class="size-4" /> Filter
																</DropdownMenu.SubTrigger>
																<DropdownMenu.SubContent class="w-48">
																	{#if header.column.id === "status"}
																		<DropdownMenu.Label>Filter by status</DropdownMenu.Label>
																		<DropdownMenu.Separator />
																		{#each ["Published", "Pending review", "Needs revision", "Draft", "Closed"] as status (status)}
																			<DropdownMenu.CheckboxItem
																				checked={((model.flexTable.getColumn("status")?.getFilterValue() as string[] | undefined) ?? []).includes(status)}
																				onCheckedChange={(checked) => model.flexToggleStatus(status, checked === true)}
																			>
																				<span class="flex flex-1 items-center justify-between gap-4">
																					<span>{status}</span>
																					<span class="font-mono text-[11px] text-muted-foreground">{header.column.getFacetedUniqueValues().get(status) ?? 0}</span>
																				</span>
																			</DropdownMenu.CheckboxItem>
																		{/each}
																	{:else}
																		<div class="p-2" role="presentation" onkeydown={(e) => e.stopPropagation()}>
																			<Input
																				placeholder={"Filter " + header.column.id + "…"}
																				value={(header.column.getFilterValue() as string | undefined) ?? ""}
																				oninput={(e) => model.flexColumnTextFilter(header.column.id, (e.currentTarget as HTMLInputElement).value)}
																				autofocus
																			/>
																		</div>
																	{/if}
																</DropdownMenu.SubContent>
															</DropdownMenu.Sub>
															<DropdownMenu.Separator />
															<DropdownMenu.CheckboxItem
																checked={header.column.getIsPinned() === "start"}
																onCheckedChange={(checked) => header.column.pin(checked === true ? "start" : false)}
															>
																<HugeiconsIcon icon={PinIcon} class="size-4" /> Pin to start
															</DropdownMenu.CheckboxItem>
															<DropdownMenu.CheckboxItem
																checked={header.column.getIsPinned() === "end"}
																onCheckedChange={(checked) => header.column.pin(checked === true ? "end" : false)}
															>
																<HugeiconsIcon icon={PinIcon} class="size-4 rotate-90" /> Pin to end
															</DropdownMenu.CheckboxItem>
															<DropdownMenu.Separator />
															<DropdownMenu.Item
																disabled={model.flexTable.getAllColumns().filter((c) => c.getIsVisible()).length <= 1}
																onSelect={() => header.column.toggleVisibility(false)}
															>
																<HugeiconsIcon icon={EyeOffIcon} class="size-4" /> Hide
															</DropdownMenu.Item>
														</DropdownMenu.Content>
													</DropdownMenu.Root>
												</span>
											{:else}
												<FlexRender {header} />
											{/if}
										</Table.Head>
									{/each}
</Table.Row>
						</Table.Header>
						<Table.Body>
							{#if model.flexTable.getPaginatedRowModel().rows.length === 0}
								<Table.Row>
									<Table.Cell
										colspan={model.flexTable.getAllColumns().filter((c) => c.getIsVisible()).length}
										class="h-24 text-center"
									>
										No results.
									</Table.Cell>
								</Table.Row>
							{:else}
								{#each model.flexTable.getPaginatedRowModel().rows as row, rowIndex (row.id)}
									<Table.Row
										data-state={row.getIsSelected() ? "selected" : undefined}
										class={row.getIsSelected() ? "bg-muted/50" : rowIndex % 2 === 1 ? "bg-muted/40" : undefined}
									>
										{#each row.getVisibleCells().slice().sort((a, b) => model.flexPinRank(a.column.id) - model.flexPinRank(b.column.id)) as cell (cell.id)}
											<Table.Cell data-flex-col={cell.column.id}>
												{#if cell.column.id === "select"}
													<Checkbox.Root
														checked={row.getIsSelected()}
														onCheckedChange={(checked) => row.toggleSelected(checked === true)}
														aria-label="Select row"
													/>
												{:else if cell.column.id === "status"}
													<span class="rounded-full px-2 py-0.5 font-mono text-xs font-medium {model.toneClasses[model.flexStatusTone[String(cell.getValue())] ?? "neutral"]}">
														{cell.getValue()}
													</span>
												{:else if cell.column.id === "program"}
													<span
														class="ds-token-chip rounded-full px-2 py-0.5 font-mono text-xs font-medium"
														style="--ds-bg: var(--program-{String(cell.getValue()).toLowerCase()}-soft); --ds-fg: var(--program-{String(cell.getValue()).toLowerCase()}-ink)"
													>
														{cell.getValue()}
													</span>
												{:else if cell.column.id === "applicants"}
													<span class="block text-right">{cell.getValue()}</span>
												{:else}
													{cell.getValue()}
												{/if}
											</Table.Cell>
										{/each}
									</Table.Row>
								{/each}
							{/if}
						</Table.Body>
					</Table.Root>
				</div>

				<div class="flex flex-wrap items-center gap-3">
					<p class="font-mono text-[11px] text-muted-foreground">
						{Object.keys(model.flexTable.atoms.rowSelection.get()).length} of {model.flexTable.getFilteredRowModel().rows.length} row(s) selected.
					</p>
					<div class="ml-auto flex flex-wrap items-center gap-2">
						<span class="text-sm text-muted-foreground">Rows per page</span>
						<Select.Root
							type="single"
							value={String(model.flexTable.atoms.pagination.get().pageSize)}
							onValueChange={(v) => v && model.flexTable.setPageSize(Number(v))}
						>
							<Select.Trigger size="sm" class="w-16">
								<Select.Value />
							</Select.Trigger>
							<Select.Content>
								<Select.Group>
									<Select.Item value="5">5</Select.Item>
									<Select.Item value="10">10</Select.Item>
									<Select.Item value="20">20</Select.Item>
								</Select.Group>
						</Select.Content>
						</Select.Root>
						<span class="font-mono text-[11px] text-muted-foreground">
							Page {model.flexTable.atoms.pagination.get().pageIndex + 1} of {Math.max(
								1,
								Math.ceil(model.flexTable.getFilteredRowModel().rows.length / model.flexTable.atoms.pagination.get().pageSize),
							)}
					</span>
						<Button variant="outline" size="sm" disabled={!model.flexTable.getCanPreviousPage()} onclick={() => model.flexTable.setPageIndex(0)}>First</Button>
						<Button variant="outline" size="sm" disabled={!model.flexTable.getCanPreviousPage()} onclick={() => model.flexTable.previousPage()}>Prev</Button>
						<Button variant="outline" size="sm" disabled={!model.flexTable.getCanNextPage()} onclick={() => model.flexTable.nextPage()}>Next</Button>
						<Button variant="outline" size="sm" disabled={!model.flexTable.getCanNextPage()} onclick={() => model.flexTable.setPageIndex(Math.max(0, Math.ceil(model.flexTable.getFilteredRowModel().rows.length / model.flexTable.atoms.pagination.get().pageSize) - 1))}>Last</Button>
					</div>
				</div>

				<p class="text-xs text-muted-foreground">
					Composable pattern — define columns once (accessor, header, per-column sorting/filtering), create the table with the features you need, and compose toolbar, head, body, and pagination from the instance. Swap datasets by changing only the data getter.
				</p>
			</div>
		{/snippet}

		{#snippet RenderCalendars()}
			<div class="flex flex-wrap justify-center gap-2">
				<Calendar.Calendar type="single" bind:value={model.calendarValue} class="rounded-md border" />
				<RangeCalendar.RangeCalendar bind:value={model.rangeValue} class="rounded-md border" />
			</div>
		{/snippet}

		{#snippet RenderCarousel()}
			<Carousel.Root class="relative mx-auto w-full max-w-xs">
				<Carousel.Content>
					{#each [1, 2, 3, 4, 5] as n (n)}
						<Carousel.Item>
							<div class="flex aspect-square items-center justify-center rounded-lg border bg-secondary text-2xl font-semibold">
								{n}
							</div>
						</Carousel.Item>
					{/each}
				</Carousel.Content>
				<Carousel.Previous />
				<Carousel.Next />
			</Carousel.Root>
		{/snippet}

		{#snippet RenderChart()}
			<ChartContainer config={model.chartConfig} class="aspect-auto h-56 w-full">
				<div class="flex h-full items-end gap-3 px-2">
					{#each model.chartData as item (item.month)}
						<div class="grid flex-1 justify-items-center gap-1.5">
							<div
								class="ds-chart-bar w-full rounded-t-md"
								style="--ds-height: {item.value * 1.4}px"
							></div>
							<span class="font-mono text-[11px] text-muted-foreground">{item.month}</span>
						</div>
					{/each}
				</div>
			</ChartContainer>
		{/snippet}
