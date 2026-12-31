<script lang="ts" generics="Row">
	import ArrowDown01Icon from "@hugeicons/core-free-icons/ArrowDown01Icon";
	import ArrowUp01Icon from "@hugeicons/core-free-icons/ArrowUp01Icon";
	import Briefcase01Icon from "@hugeicons/core-free-icons/Briefcase01Icon";
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
	import Calendar01Icon from "@hugeicons/core-free-icons/Calendar01Icon";
	import ChevronDownIcon from "@hugeicons/core-free-icons/ChevronDownIcon";
	import CircleDashedIcon from "@hugeicons/core-free-icons/CircleDashedIcon";
	import EyeOffIcon from "@hugeicons/core-free-icons/EyeOffIcon";
	import FunnelIcon from "@hugeicons/core-free-icons/FunnelIcon";
	import GraduationCapIcon from "@hugeicons/core-free-icons/GraduationCapIcon";
	import HashIcon from "@hugeicons/core-free-icons/HashIcon";
	import ListFilterIcon from "@hugeicons/core-free-icons/ListFilterIcon";
	import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
	import MoreHorizontalIcon from "@hugeicons/core-free-icons/MoreHorizontalIcon";
	import PencilEdit02Icon from "@hugeicons/core-free-icons/PencilEdit02Icon";
	import PinIcon from "@hugeicons/core-free-icons/PinIcon";
	import SlidersHorizontalIcon from "@hugeicons/core-free-icons/SlidersHorizontalIcon";
	import Tick02Icon from "@hugeicons/core-free-icons/Tick02Icon";
	import TypeIcon from "@hugeicons/core-free-icons/TypeIcon";
	import UserIcon from "@hugeicons/core-free-icons/UserIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { IconSvgElement } from "@hugeicons/svelte";
	import {
		columnFacetingFeature,
		columnFilteringFeature,
		columnOrderingFeature,
		columnPinningFeature,
		columnVisibilityFeature,
		createCoreRowModel,
		createFilteredRowModel,
		createPaginatedRowModel,
		createSortedRowModel,
		createTable,
		FlexRender,
		globalFilteringFeature,
		rowPaginationFeature,
		rowSelectionFeature,
		rowSortingFeature,
		tableFeatures,
	} from "@tanstack/svelte-table";
	import type { ColumnDef } from "@tanstack/svelte-table";
	import { tick } from "svelte";
	import type { Snippet } from "svelte";
	import { SvelteMap } from "svelte/reactivity";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Checkbox from "#lib/components/ui/checkbox/index.js";
	import * as DropdownMenu from "#lib/components/ui/dropdown-menu/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import * as Table from "#lib/components/ui/table/index.js";

	interface FlexibleColumn<T> {
		id: string;
		label: string;
		value: (row: T) => string | number;
		align?: "right";
		fixed?: boolean;
		sortable?: boolean;
		icon?: IconSvgElement;
	}

	interface Props<T> {
		rows: readonly T[];
		columns: readonly FlexibleColumn<T>[];
		rowKey: (row: T) => string;
		cell: Snippet<[T, string]>;
		label: string;
		resultLabel?: string;
		manual?: boolean;
		statusColumn?: string;
		selectable?: (row: T) => boolean;
		selectionName?: string;
		locked?: boolean;
	}

	let {
		rows,
		columns,
		rowKey,
		cell,
		label,
		resultLabel,
		manual = false,
		statusColumn,
		selectable,
		selectionName,
		locked = false,
	}: Props<Row> = $props();

	const slug = $derived(
		label
			.toLowerCase()
			.replaceAll(/[^a-z0-9]+/gu, "-")
			.replaceAll(/^-+|-+$/gu, "") || "flexible-table",
	);

	const tableLabel = $derived(manual && !locked ? `${label} (current page)` : label);
	const selectionEnabled = $derived(selectionName !== undefined);
	const localPaging = $derived(!manual && !locked);

	let rootEl: HTMLElement | undefined = $state(undefined);
	let dragId = $state<string | null>(null);
	let overId = $state<string | null>(null);
	let flipTimer: number | undefined;
	let flipToken = 0;

	const selectColumnId = "select";

	const columnById = (id: string) => columns.find((column) => column.id === id);
	const columnLabel = (id: string) => columnById(id)?.label ?? id;
	const isFixed = (id: string) => columnById(id)?.fixed === true;

	const reorderable = (id: string) =>
		!locked && id !== selectColumnId && !isFixed(id);

	interface FallbackIconCategory {
		icon: IconSvgElement;
		includes: readonly string[];
		exact: readonly string[];
		suffix: string;
	}

	const fallbackIconCategories: readonly FallbackIconCategory[] = [
		{
			icon: MoreHorizontalIcon,
			includes: [],
			exact: ["action", "actions"],
			suffix: "",
		},
		{
			icon: PencilEdit02Icon,
			includes: [],
			exact: ["edit"],
			suffix: "",
		},
		{
			icon: Briefcase01Icon,
			includes: ["placement"],
			exact: [],
			suffix: "",
		},
		{
			icon: Mail01Icon,
			includes: ["email"],
			exact: [],
			suffix: "",
		},
		{
			icon: Building02Icon,
			includes: ["company", "company_representative"],
			exact: ["industry"],
			suffix: "",
		},
		{
			icon: GraduationCapIcon,
			includes: ["program", "course", "section", "subject"],
			exact: ["term"],
			suffix: "",
		},
		{
			icon: CircleDashedIcon,
			includes: ["status", "state", "outcome"],
			exact: ["account"],
			suffix: "",
		},
		{
			icon: Calendar01Icon,
			includes: [
				"date",
				"start",
				"end",
				"created",
				"submitted",
				"decided",
				"requested",
				"ojt",
			],
			exact: ["when"],
			suffix: "",
		},
		{
			icon: HashIcon,
			includes: ["count", "total", "number", "hours", "minutes"],
			exact: ["age", "attempts"],
			suffix: "id",
		},
		{
			icon: UserIcon,
			includes: [
				"name",
				"student",
				"person",
				"people",
				"user",
				"actor",
				"adviser",
				"evaluator",
				"recipient",
				"member",
				"guardian",
				"contact",
			],
			exact: [],
			suffix: "",
		},
	];

	const fallbackIconFor = (columnId: string) => {
		if (columnId === statusColumn) {
			return CircleDashedIcon;
		}

		const id = columnId.toLowerCase();

		for (const category of fallbackIconCategories) {
			const matchesSuffix =
				category.suffix !== "" && id.endsWith(category.suffix);

			if (
				category.exact.includes(id) ||
				category.includes.some((token) => id.includes(token)) ||
				matchesSuffix
			) {
				return category.icon;
			}
		}

		return TypeIcon;
	};

	const rowDisplayLabel = (row: Row) => {
		const key = rowKey(row);

		const namedColumn =
			columns.find((column) => column.id === "name") ??
			columns.find((column) => column.id === "title");

		if (namedColumn === undefined) {
			return key;
		}

		const display = String(namedColumn.value(row));

		return display === "" || display === key ? key : `${display} (${key})`;
	};

	const features = tableFeatures({
		rowSortingFeature,
		rowPaginationFeature,
		globalFilteringFeature,
		columnFilteringFeature,
		columnFacetingFeature,
		rowSelectionFeature,
		columnVisibilityFeature,
		columnOrderingFeature,
		columnPinningFeature,
		coreRowModel: createCoreRowModel(),
		filteredRowModel: createFilteredRowModel(),
		sortedRowModel: createSortedRowModel(),
		paginatedRowModel: createPaginatedRowModel(),
	});

	type Features = typeof features;

	type TableRow = { [Key in keyof Row]: Row[Key] };

	const buildColumns = () => {
		const accessorColumns: ColumnDef<Features, TableRow>[] = columns.map((column) => ({
			id: column.id,
			accessorFn: (row: TableRow) => column.value(row),
			header: column.label,
			enableSorting: column.sortable ?? true,
			enableHiding: column.fixed !== true,
			enablePinning: column.fixed !== true,
			filterFn: (row, columnId, value) => {
				if (column.id === statusColumn) {
					const selected = Array.isArray(value)
						? value.filter((item): item is string => typeof item === "string")
						: [];

					return (
						selected.length === 0 ||
						selected.includes(String(row.getValue(columnId) ?? ""))
					);
				}

				return String(row.getValue(columnId) ?? "")
					.toLowerCase()
					.includes(String(value ?? "").toLowerCase());
			},
		}));

		if (!selectionEnabled) {
			return accessorColumns;
		}

		return [
			{
				id: selectColumnId,
				enableSorting: false,
				enableColumnFilter: false,
				enableHiding: false,
				enablePinning: false,
			},
			...accessorColumns,
		];
	};

	const tableData: TableRow[] = $derived([...rows]);
	const tableColumns = $derived(buildColumns());

	const table = createTable<Features, TableRow>({
		features,
		get data() {
			return tableData;
		},
		get columns() {
			return tableColumns;
		},
		getRowId: (row: TableRow) => rowKey(row),
		get manualFiltering() {
			return manual || locked;
		},
		get manualPagination() {
			return manual || locked;
		},
		get manualSorting() {
			return locked;
		},
		enableRowSelection: (row) =>
			selectable === undefined ? true : selectable(row.original),
	});

	table.setPageSize(5);

	const globalFilter = $derived((table.atoms.globalFilter.get() ?? "").toString());

	const pagination = $derived(table.atoms.pagination.get());

	const rowSelectionState = $derived(table.atoms.rowSelection.get());

	const eligibleCurrentRows = $derived(
		rows.filter((row) => selectable === undefined || selectable(row)),
	);

	const selectedIds = $derived(
		eligibleCurrentRows
			.map((row) => rowKey(row))
			.filter((id) => rowSelectionState[id] === true),
	);

	const eligiblePageRows = $derived(
		table.getPaginatedRowModel().rows.filter((row) => row.getCanSelect()),
	);

	const selectedPageCount = $derived(
		eligiblePageRows.filter((row) => rowSelectionState[row.id] === true).length,
	);

	const allPageSelected = $derived(
		eligiblePageRows.length > 0 && selectedPageCount === eligiblePageRows.length,
	);

	const somePageSelected = $derived(selectedPageCount > 0 && !allPageSelected);

	const isSorted = $derived(table.atoms.sorting.get().length > 0);

	const filteredCount = $derived(table.getFilteredRowModel().rows.length);

	const pageCount = $derived(
		Math.max(1, Math.ceil(filteredCount / pagination.pageSize)),
	);

	const statusFilterValues = (columnId: string) => {
		const raw: unknown = table.getColumn(columnId)?.getFilterValue();

		return Array.isArray(raw)
			? raw.filter((item): item is string => typeof item === "string")
			: [];
	};

	const facetEntries = (columnId: string) =>
		[...(table.getColumn(columnId)?.getFacetedUniqueValues().entries() ?? [])].map(
			([value, count]) => {
				const entry: [string, number] = [String(value), count];

				return entry;
			},
		);

	const toggleFacet = (columnId: string, value: string, checked: boolean) => {
		const column = table.getColumn(columnId);
		const current = statusFilterValues(columnId);
		column?.setFilterValue(
			checked ? [...current, value] : current.filter((entry) => entry !== value),
		);
	};

	const textFilterValue = (columnId: string) => {
		const raw: unknown = table.getColumn(columnId)?.getFilterValue();

		return Array.isArray(raw) ? "" : String(raw ?? "");
	};

	const setTextFilter = (columnId: string, value: string) => {
		table
			.getColumn(columnId)
			?.setFilterValue(value === "" ? undefined : value);
	};

	const setSearch = (event: Event) => {
		const target = event.currentTarget;

		if (target instanceof HTMLInputElement) {
			table.setGlobalFilter(target.value);
		}
	};

	const statusActive = $derived(
		statusColumn !== undefined &&
			statusFilterValues(statusColumn).length > 0,
	);

	const resetFilters = () => {
		table.setGlobalFilter("");

		if (statusColumn !== undefined) {
			table.getColumn(statusColumn)?.setFilterValue(undefined);
		}
	};

	const pinRank = (id: string) => {
		if (id === selectColumnId) {
			return -1000;
		}

		const pinning = table.atoms.columnPinning.get();
		const leftIndex = (pinning.start ?? []).indexOf(id);

		if (leftIndex !== -1) {
			return leftIndex - 100;
		}

		const rightIndex = (pinning.end ?? []).indexOf(id);

		if (rightIndex !== -1) {
			return 100 + rightIndex;
		}

		return 0;
	};

	const orderedHeaders = () => {
		const headers = table
			.getHeaderGroups()
			.flatMap((group) => group.headers.filter((header) => header.column.getIsVisible()));

		const pinning = table.atoms.columnPinning.get();
		const byId = new Map(headers.map((header) => [header.column.id, header]));

		const pick = (ids: string[] | undefined) =>
			(ids ?? []).flatMap((id) => {
				const header = byId.get(id);

				return header === undefined ? [] : [header];
			});

		const pinned = new Set([...(pinning.start ?? []), ...(pinning.end ?? [])]);

		const ordered = [
			...pick(pinning.start),
			...headers.filter((header) => !pinned.has(header.column.id)),
			...pick(pinning.end),
		];

		const selectHeader = ordered.find((header) => header.column.id === selectColumnId);

		return selectHeader === undefined
			? ordered
			: [selectHeader, ...ordered.filter((header) => header !== selectHeader)];
	};

	const isRightEdgeColumn = (id: string) => {
		const visible = orderedHeaders()
			.map((header) => header.column.id)
			.filter((columnId) => columnId !== selectColumnId);

		return visible.indexOf(id) >= visible.length - 2;
	};

	const scopedColumns = () =>
		rootEl?.querySelectorAll<HTMLElement>("[data-flex-col]") ?? [];

	const collectMoved = (before: Map<string, number>) => {
		const moved: HTMLElement[] = [];

		for (const el of scopedColumns()) {
			const id = el.dataset["flexCol"];
			const previous = id === undefined ? undefined : before.get(id);

			if (id === undefined || previous === undefined) {
				continue;
			}

			const delta = previous - el.getBoundingClientRect().left;

			if (delta === 0) {
				continue;
			}

			el.classList.add("ds-flip-setup");
			el.style.setProperty("--ds-flip-x", `${delta}px`);
			moved.push(el);
		}

		return moved;
	};

	const beginFlip = (ids: string[]) => {
		flipToken += 1;
		const token = flipToken;

		if (flipTimer !== undefined) {
			window.clearTimeout(flipTimer);
		}

		for (const el of scopedColumns()) {
			el.classList.remove("ds-flip-setup", "ds-flip-animate");
			el.style.removeProperty("--ds-flip-x");
		}

		const before = new SvelteMap<string, number>();

		for (const el of scopedColumns()) {
			const id = el.dataset["flexCol"];

			if (id !== undefined && !before.has(id)) {
				before.set(id, el.getBoundingClientRect().left);
			}
		}

		table.setColumnOrder(ids);

		return { before, token };
	};

	const animateMoved = (moved: HTMLElement[], token: number) => {
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			for (const el of moved) {
				el.classList.remove("ds-flip-setup");
				el.style.removeProperty("--ds-flip-x");
			}

			return;
		}

		requestAnimationFrame(() => {
			for (const el of moved) {
				el.classList.remove("ds-flip-setup");
				el.classList.add("ds-flip-animate");
			}

			flipTimer = window.setTimeout(() => {
				if (token !== flipToken) {
					return;
				}

				for (const el of moved) {
					el.classList.remove("ds-flip-animate");
					el.style.removeProperty("--ds-flip-x");
				}
			}, 320);
		});
	};

	const moveColumn = (fromId: string, toId: string) => {
		const displayIds = orderedHeaders().map((header) => header.column.id);

		const ids = [
			...displayIds,
			...table
				.getAllColumns()
				.map((column) => column.id)
				.filter((id) => !displayIds.includes(id)),
		];

		const from = ids.indexOf(fromId);
		const to = ids.indexOf(toId);

		if (from === -1 || to === -1) {
			return;
		}

		ids.splice(from, 1);
		ids.splice(to, 0, fromId);
		table.setColumnOrder(ids);
	};

	const dragStart = (event: DragEvent, id: string) => {
		if (!reorderable(id)) {
			return;
		}

		dragId = id;

		if (event.dataTransfer) {
			event.dataTransfer.setData("text/plain", id);
			event.dataTransfer.effectAllowed = "move";
			const ghost = document.createElement("div");
			ghost.textContent = columnLabel(id);
			ghost.className = "ds-drag-ghost";
			document.body.append(ghost);
			event.dataTransfer.setDragImage(ghost, 24, 18);
			window.setTimeout(() => {
				ghost.remove();
			}, 0);
		}
	};

	const dragOver = (event: DragEvent, id: string) => {
		if (!reorderable(id)) {
			overId = null;

			return;
		}

		event.preventDefault();

		if (event.dataTransfer !== null) {
			event.dataTransfer.dropEffect = "move";
		}

		overId = id;
	};

	const drop = async (event: DragEvent, targetId: string) => {
		event.preventDefault();
		const dragged = dragId;
		overId = null;

		const pointerEl = document
			.elementFromPoint(event.clientX, event.clientY)
			?.closest<HTMLElement>("th[data-flex-col]");

		const effectiveTargetId = pointerEl?.dataset["flexCol"] ?? targetId;

		if (
			dragged === null ||
			dragged === effectiveTargetId ||
			!reorderable(dragged) ||
			!reorderable(effectiveTargetId)
		) {
			return;
		}

		const displayIds = orderedHeaders().map((header) => header.column.id);

		const ids = [
			...displayIds,
			...table
				.getAllColumns()
				.map((column) => column.id)
				.filter((id) => !displayIds.includes(id)),
		];

		const from = ids.indexOf(dragged);
		const to = ids.indexOf(effectiveTargetId);

		if (from === -1 || to === -1) {
			return;
		}

		ids.splice(from, 1);
		ids.splice(to, 0, dragged);

		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
			table.setColumnOrder(ids);
			dragId = null;

			return;
		}

		const { before, token } = beginFlip(ids);
		dragId = null;
		await tick();
		const moved = collectMoved(before);

		if (moved.length === 0) {
			return;
		}

		animateMoved(moved, token);
	};

	const dragEnd = () => {
		dragId = null;
		overId = null;
	};

	const headerKeyDown = (event: KeyboardEvent, id: string) => {
		if (!reorderable(id) || event.target !== event.currentTarget) {
			return;
		}

		if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") {
			return;
		}

		event.preventDefault();

		const visible = orderedHeaders()
			.map((header) => header.column.id)
			.filter((columnId) => columnId !== selectColumnId);

		const index = visible.indexOf(id);
		const neighbor = visible[event.key === "ArrowLeft" ? index - 1 : index + 1];

		if (neighbor !== undefined && reorderable(neighbor)) {
			moveColumn(id, neighbor);
		}
	};

	const headerAnchor = (id: string) =>
		`th[data-flex-col="${id}"][data-flex-table="${slug}"]`;

	const headerAnchorWidth = (id: string) =>
		(rootEl?.querySelector<HTMLElement>(headerAnchor(id))?.offsetWidth ?? 0) + 4;
</script>

<div
	bind:this={rootEl}
	class="data-table grid min-w-0 grid-cols-1 gap-2"
	data-slot="data-table"
	data-flexible-table={slug}
>
	{#if selectionEnabled && selectionName !== undefined}
		{#each selectedIds as selectedId (selectedId)}
			<input type="hidden" name={selectionName} value={selectedId} />
		{/each}
	{/if}

	{#if !locked}
		<div class="flex flex-wrap items-center gap-2">
			{#if !manual}
				<Input
					placeholder="Filter all columns…"
					value={globalFilter}
					oninput={setSearch}
					aria-label="Filter all columns"
					class="max-w-sm flex-1"
				/>
				{#if statusColumn !== undefined}
					<DropdownMenu.Root>
						<DropdownMenu.Trigger>
							{#snippet child({ props })}
								<Button type="button" variant="outline" size="sm" {...props}>
									{columnLabel(statusColumn)}
									{#if statusFilterValues(statusColumn).length > 0}
										<span
											class="ml-1 rounded-full bg-state-info-soft px-1.5 py-0.5 font-mono text-[10px] text-state-info-ink"
										>
											{statusFilterValues(statusColumn).length}
										</span>
									{/if}
								</Button>
							{/snippet}
						</DropdownMenu.Trigger>
						<DropdownMenu.Content align="start" class="w-52">
							<DropdownMenu.Label
								>Filter by {columnLabel(statusColumn).toLowerCase()}</DropdownMenu.Label
							>
							<DropdownMenu.Separator />
							{#each facetEntries(statusColumn) as [entry, count] (entry)}
								<DropdownMenu.CheckboxItem
									checked={statusFilterValues(statusColumn).includes(entry)}
									onCheckedChange={(checked) =>
										toggleFacet(statusColumn, entry, checked === true)}
								>
									<span class="flex flex-1 items-center justify-between gap-4">
										<span>{entry}</span>
										<span class="font-mono text-[11px] text-muted-foreground">{count}</span>
									</span>
								</DropdownMenu.CheckboxItem>
							{/each}
						</DropdownMenu.Content>
					</DropdownMenu.Root>
				{/if}
				{#if globalFilter !== "" || statusActive}
					<Button type="button" variant="ghost" size="sm" onclick={resetFilters}>
						Reset
					</Button>
				{/if}
			{/if}
			{#if resultLabel !== undefined || manual}
				<p class="flex items-center gap-1.5 text-[13px] text-muted-foreground">
					<HugeiconsIcon
						icon={ListFilterIcon}
						class="size-3.5 shrink-0"
						aria-hidden="true"
					/>
					<span class="tabular-nums">{resultLabel ?? `${rows.length} on this page`}</span>
				</p>
			{/if}
			<div class="ml-auto flex items-center gap-2">
				{#if manual && isSorted}
					<span class="text-[11px] text-muted-foreground">Sort applies to this page</span>
				{/if}
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button type="button" variant="outline" size="sm" {...props}>
									<HugeiconsIcon
										icon={SlidersHorizontalIcon}
										data-icon="inline-start"
										class="size-3.5"
										aria-hidden="true"
									/>
									View
								</Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content align="end">
						<DropdownMenu.Label>Toggle columns</DropdownMenu.Label>
						<DropdownMenu.Separator />
						{#each table.getAllColumns().filter((column) => column.getCanHide()) as column (column.id)}
							<DropdownMenu.CheckboxItem
								checked={column.getIsVisible()}
								onCheckedChange={(checked) => column.toggleVisibility(checked === true)}
							>
								{columnLabel(column.id)}
							</DropdownMenu.CheckboxItem>
						{/each}
					</DropdownMenu.Content>
				</DropdownMenu.Root>
			</div>
		</div>
	{/if}

	<div class="min-w-0 overflow-hidden rounded-md border max-md:overflow-visible max-md:rounded-none max-md:border-0">
		<Table.Root aria-label={tableLabel} role="table">
			<Table.Caption class="sr-only">{tableLabel}</Table.Caption>
			<Table.Header role="rowgroup">
				<Table.Row role="row">
					{#each orderedHeaders() as header (header.id)}
						{@const columnId = header.column.id}
						{@const column = columnById(columnId)}
						{@const canReorder = reorderable(columnId)}
						<Table.Head
							draggable={canReorder}
							ondragstart={(event) => dragStart(event, columnId)}
							ondragend={dragEnd}
							data-flex-col={columnId}
							data-flex-table={slug}
							role="columnheader"
							ondragenter={(event) => dragOver(event, columnId)}
							ondragover={(event) => dragOver(event, columnId)}
							ondrop={(event) => drop(event, columnId)}
							onkeydown={(event) => headerKeyDown(event, columnId)}
							tabindex={canReorder ? 0 : undefined}
							aria-label={canReorder
								? `${columnLabel(columnId)} column. Use the arrow keys to reorder.`
								: undefined}
							class={[
								dragId === columnId
									? "cursor-grabbing shadow-[inset_0_0_0_2px_var(--ring)]"
									: overId === columnId
										? "cursor-grab outline-2 outline-dashed outline-ring outline-offset-[-2px]"
										: canReorder
											? "cursor-grab"
											: undefined,
								"text-[13px]",
								column?.align === "right" ? "text-right" : undefined,
							]}
							aria-sort={header.column.getIsSorted() === "asc"
								? "ascending"
								: header.column.getIsSorted() === "desc"
									? "descending"
									: "none"}
						>
							{#if columnId === selectColumnId}
								<Checkbox.Root
									checked={allPageSelected}
									indeterminate={somePageSelected &&
										!allPageSelected}
									onCheckedChange={(checked) =>
										table.toggleAllPageRowsSelected(checked === true)}
									disabled={eligiblePageRows.length === 0}
									aria-label="Select all rows"
								/>
							{:else if !locked && header.column.getCanSort()}
								<span class="group flex items-center gap-1">
									{#if column?.icon}
										<HugeiconsIcon
											icon={column.icon}
											class="size-4 shrink-0 text-muted-foreground"
											aria-hidden="true"
										/>
									{:else}
										<HugeiconsIcon
											icon={fallbackIconFor(columnId)}
											class="size-[14px] shrink-0 text-muted-foreground"
											aria-hidden="true"
										/>
									{/if}
									<span
										class="inline-flex h-8 flex-1 cursor-grab items-center px-1 text-[13px] font-medium text-muted-foreground motion-safe:transition-colors hover:text-foreground active:cursor-grabbing {column?.align ===
										'right'
											? 'justify-end text-right'
											: 'justify-start text-left'}"
									>
										<span class={column?.align === "right" ? "flex-1 text-right" : "flex-1 text-left"}>
											<FlexRender {header} />
										</span>
									</span>
									<DropdownMenu.Root>
										<DropdownMenu.Trigger>
											{#snippet child({ props })}
												<Button
													type="button"
													variant="ghost"
													size="icon"
													class="size-6 shrink-0 focus-visible:border-transparent focus-visible:ring-0"
													aria-label={`Column options for ${columnLabel(columnId)}`}
													{...props}
													draggable={false}
													onmousedown={(event) => event.preventDefault()}
												>
													<HugeiconsIcon icon={ChevronDownIcon} class="size-4" />
												</Button>
											{/snippet}
										</DropdownMenu.Trigger>
										<DropdownMenu.Content
											side={isRightEdgeColumn(columnId) ? "top" : "bottom"}
											align={isRightEdgeColumn(columnId) ? "end" : "start"}
											customAnchor={isRightEdgeColumn(columnId)
												? null
												: headerAnchor(columnId)}
											alignOffset={isRightEdgeColumn(columnId)
												? undefined
												: headerAnchorWidth(columnId)}
											class="w-48"
										>
											<DropdownMenu.Item
												onSelect={() => header.column.toggleSorting(false)}
											>
												<HugeiconsIcon icon={ArrowUp01Icon} class="size-4" /> Sort ascending
												{#if header.column.getIsSorted() === "asc"}<HugeiconsIcon
														icon={Tick02Icon}
														class="ml-auto size-4"
													/>{/if}
											</DropdownMenu.Item>
											<DropdownMenu.Item
												onSelect={() => header.column.toggleSorting(true)}
											>
												<HugeiconsIcon icon={ArrowDown01Icon} class="size-4" /> Sort descending
												{#if header.column.getIsSorted() === "desc"}<HugeiconsIcon
														icon={Tick02Icon}
														class="ml-auto size-4"
													/>{/if}
											</DropdownMenu.Item>
											{#if !manual && !isFixed(columnId)}
												<DropdownMenu.Separator />
												<DropdownMenu.Sub>
													<DropdownMenu.SubTrigger>
														<HugeiconsIcon icon={FunnelIcon} class="size-4" /> Filter
													</DropdownMenu.SubTrigger>
													<DropdownMenu.SubContent class="w-48">
														{#if columnId === statusColumn}
															<DropdownMenu.Label
																>Filter by {columnLabel(columnId).toLowerCase()}</DropdownMenu.Label
															>
															<DropdownMenu.Separator />
															{#each facetEntries(columnId) as [entry, count] (entry)}
																<DropdownMenu.CheckboxItem
																	checked={statusFilterValues(columnId).includes(entry)}
																	onCheckedChange={(checked) =>
																		toggleFacet(columnId, entry, checked === true)}
																>
																	<span
																		class="flex flex-1 items-center justify-between gap-4"
																	>
																		<span>{entry}</span>
																		<span
																			class="font-mono text-[11px] text-muted-foreground"
																			>{count}</span
																		>
																	</span>
																</DropdownMenu.CheckboxItem>
															{/each}
														{:else}
															<div
																class="p-2"
																role="presentation"
																onkeydown={(event) => event.stopPropagation()}
															>
																<Input
																	placeholder={`Filter ${columnLabel(columnId)}…`}
																	aria-label={`Filter ${columnLabel(columnId)}`}
																	value={textFilterValue(columnId)}
																	oninput={(event) =>
																		setTextFilter(
																			columnId,
																			event.currentTarget.value,
																		)}
																	autofocus
																/>
															</div>
														{/if}
													</DropdownMenu.SubContent>
												</DropdownMenu.Sub>
											{/if}
											{#if !isFixed(columnId)}
												<DropdownMenu.Separator />
												<DropdownMenu.CheckboxItem
													checked={header.column.getIsPinned() === "start"}
													onCheckedChange={(checked) =>
														header.column.pin(checked === true ? "start" : false)}
												>
													<HugeiconsIcon icon={PinIcon} class="size-4" /> Pin to start
												</DropdownMenu.CheckboxItem>
												<DropdownMenu.CheckboxItem
													checked={header.column.getIsPinned() === "end"}
													onCheckedChange={(checked) =>
														header.column.pin(checked === true ? "end" : false)}
												>
													<HugeiconsIcon icon={PinIcon} class="size-4 rotate-90" /> Pin to end
												</DropdownMenu.CheckboxItem>
												<DropdownMenu.Separator />
												<DropdownMenu.Item
													disabled={table
														.getAllColumns()
														.filter(
															(candidate) =>
																candidate.getIsVisible() &&
																candidate.id !== selectColumnId,
														).length <= 1}
													onSelect={() => header.column.toggleVisibility(false)}
												>
													<HugeiconsIcon icon={EyeOffIcon} class="size-4" /> Hide
												</DropdownMenu.Item>
											{/if}
										</DropdownMenu.Content>
									</DropdownMenu.Root>
								</span>
							{:else}
								<span
									class="flex items-center gap-1 {column?.align === 'right'
										? 'justify-end text-right'
										: ''}"
								>
									{#if column?.icon}
										<HugeiconsIcon
											icon={column.icon}
											class="size-4 shrink-0 text-muted-foreground"
											aria-hidden="true"
										/>
									{:else}
										<HugeiconsIcon
											icon={fallbackIconFor(columnId)}
											class="size-[14px] shrink-0 text-muted-foreground"
											aria-hidden="true"
										/>
									{/if}
									<FlexRender {header} />
								</span>
							{/if}
						</Table.Head>
					{/each}
				</Table.Row>
			</Table.Header>
			<Table.Body role="rowgroup">
				{#if table.getPaginatedRowModel().rows.length === 0}
					<Table.Row role="row">
						<Table.Cell
							colspan={table
								.getAllColumns()
								.filter((column) => column.getIsVisible()).length}
							class="h-24 text-center"
							role="cell"
							data-empty="true"
							data-label=""
						>
							No results.
						</Table.Cell>
					</Table.Row>
				{:else}
					{#each table.getPaginatedRowModel().rows as row, rowIndex (row.id)}
						<Table.Row
							role="row"
							data-state={row.getIsSelected() ? "selected" : undefined}
							class={row.getIsSelected()
								? "bg-muted/50"
								: rowIndex % 2 === 1
									? "bg-muted/40"
									: undefined}
						>
							{#each row
								.getVisibleCells()
								.slice()
								.sort((a, b) => pinRank(a.column.id) - pinRank(b.column.id)) as tableCell (tableCell.id)}
								{@const columnId = tableCell.column.id}
								{@const column = columnById(columnId)}
								<Table.Cell
									data-flex-col={columnId}
									data-flex-table={slug}
									data-label={columnId === selectColumnId ? "" : columnLabel(columnId)}
									role="cell"
									class={column?.align === "right" ? "text-right" : undefined}
								>
									<div class="min-w-0 max-md:flex-1 max-md:text-left">
										{#if columnId === selectColumnId}
											<Checkbox.Root
												checked={row.getIsSelected()}
												disabled={!row.getCanSelect()}
												onCheckedChange={(checked) =>
													row.toggleSelected(checked === true)}
												aria-label={`Select row ${rowDisplayLabel(row.original)}`}
											/>
										{:else}
											{@render cell(row.original, columnId)}
										{/if}
									</div>
								</Table.Cell>
							{/each}
						</Table.Row>
					{/each}
				{/if}
			</Table.Body>
		</Table.Root>
	</div>

	{#if !locked && (localPaging || selectionEnabled)}
		<div class="flex flex-wrap items-center gap-3">
			{#if selectionEnabled}
				<p class="font-mono text-[11px] text-muted-foreground">
					{selectedIds.length} of {filteredCount} row(s) selected.
				</p>
			{/if}
			{#if localPaging}
				<div class="ml-auto flex flex-wrap items-center gap-2">
					<span class="text-sm text-muted-foreground">Rows per page</span>
					<Select.Root
						type="single"
						value={String(pagination.pageSize)}
						onValueChange={(value) => value && table.setPageSize(Number(value))}
					>
						<Select.Trigger size="sm" class="w-16" aria-label="Rows per page">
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
						Page {pagination.pageIndex + 1} of {pageCount}
					</span>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={!table.getCanPreviousPage()}
						onclick={() => table.setPageIndex(0)}>First</Button
					>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={!table.getCanPreviousPage()}
						onclick={() => table.previousPage()}>Prev</Button
					>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={!table.getCanNextPage()}
						onclick={() => table.nextPage()}>Next</Button
					>
					<Button
						type="button"
						variant="outline"
						size="sm"
						disabled={!table.getCanNextPage()}
						onclick={() => table.setPageIndex(pageCount - 1)}>Last</Button
					>
				</div>
			{/if}
		</div>
	{/if}
</div>

<style>
	@media (max-width: 767px) {
		.data-table :global([data-slot="table-container"]) {
			overflow-x: visible;
		}

		.data-table :global([data-slot="table"]) {
			display: block;
			width: 100%;
		}

		.data-table :global([data-slot="table-header"]) {
			display: none;
		}

		.data-table :global([data-slot="table-body"]) {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			gap: 0.5rem;
		}

		.data-table :global([data-slot="table-body"] [data-slot="table-row"]) {
			display: grid;
			grid-template-columns: minmax(0, 1fr);
			min-width: 0;
			gap: 0.25rem;
			border: 1px solid var(--border);
			border-radius: 0.5rem;
			background: var(--card);
			padding: 0.75rem;
		}

		.data-table :global([data-slot="table-body"] [data-slot="table-cell"]) {
			display: flex;
			min-width: 0;
			align-items: flex-start;
			justify-content: space-between;
			gap: 0.75rem;
			border: 0;
			padding: 0.125rem 0;
			white-space: normal;
			text-align: left;
			overflow-wrap: anywhere;
		}

		.data-table :global([data-slot="table-body"] [data-slot="table-cell"]::before) {
			content: attr(data-label);
			flex-shrink: 0;
			color: var(--muted-foreground);
			font-size: 0.75rem;
			font-weight: 500;
			line-height: 1.25rem;
		}

		.data-table :global([data-slot="table-body"] [data-slot="table-cell"][data-empty="true"]) {
			justify-content: center;
		}

		.data-table :global([data-slot="table-body"] [data-slot="table-cell"][data-empty="true"]::before) {
			content: none;
		}
	}
</style>
