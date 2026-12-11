<script lang="ts">
	import { getLocalTimeZone, today, type DateValue } from "@internationalized/date";
	import { Moon01Icon, Sun01Icon } from "@hugeicons/core-free-icons";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { Snippet } from "svelte";
	import { toast } from "svelte-sonner";

	import { settle } from "#lib/settle.js";
	import * as Accordion from "#lib/components/ui/accordion/index.js";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import * as AlertDialog from "#lib/components/ui/alert-dialog/index.js";
	import * as AspectRatio from "#lib/components/ui/aspect-ratio/index.js";
	import * as Attachment from "#lib/components/ui/attachment/index.js";
	import * as Avatar from "#lib/components/ui/avatar/index.js";
	import * as Badge from "#lib/components/ui/badge/index.js";
	import * as Breadcrumb from "#lib/components/ui/breadcrumb/index.js";
	import * as Bubble from "#lib/components/ui/bubble/index.js";
	import { Button, buttonVariants } from "#lib/components/ui/button/index.js";
	import * as ButtonGroup from "#lib/components/ui/button-group/index.js";
	import * as Calendar from "#lib/components/ui/calendar/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Carousel from "#lib/components/ui/carousel/index.js";
	import { ChartContainer } from "#lib/components/ui/chart/index.js";
	import * as Checkbox from "#lib/components/ui/checkbox/index.js";
	import * as CodeBlock from "#lib/components/ui/code-block/index.js";
	import * as Collapsible from "#lib/components/ui/collapsible/index.js";
	import * as Command from "#lib/components/ui/command/index.js";
	import * as ContextMenu from "#lib/components/ui/context-menu/index.js";
	import * as Dialog from "#lib/components/ui/dialog/index.js";
	import * as Drawer from "#lib/components/ui/drawer/index.js";
	import * as DropdownMenu from "#lib/components/ui/dropdown-menu/index.js";
	import * as Empty from "#lib/components/ui/empty/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import * as HoverCard from "#lib/components/ui/hover-card/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as InputGroup from "#lib/components/ui/input-group/index.js";
	import * as InputOTP from "#lib/components/ui/input-otp/index.js";
	import * as Item from "#lib/components/ui/item/index.js";
	import * as Kbd from "#lib/components/ui/kbd/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import * as Marker from "#lib/components/ui/marker/index.js";
	import * as Menubar from "#lib/components/ui/menubar/index.js";
	import * as Message from "#lib/components/ui/message/index.js";
	import * as MessageScroller from "#lib/components/ui/message-scroller/index.js";
	import * as NavigationMenu from "#lib/components/ui/navigation-menu/index.js";
	import * as Pagination from "#lib/components/ui/pagination/index.js";
	import * as Popover from "#lib/components/ui/popover/index.js";
	import { Progress } from "#lib/components/ui/progress/index.js";
	import * as Questionnaire from "#lib/components/ui/questionnaire/index.js";
	import * as RadioGroup from "#lib/components/ui/radio-group/index.js";
	import * as RangeCalendar from "#lib/components/ui/range-calendar/index.js";
	import * as Resizable from "#lib/components/ui/resizable/index.js";
	import * as ScrollArea from "#lib/components/ui/scroll-area/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Separator } from "#lib/components/ui/separator/index.js";
	import * as Sheet from "#lib/components/ui/sheet/index.js";
	import * as Sidebar from "#lib/components/ui/sidebar/index.js";
	import { Skeleton } from "#lib/components/ui/skeleton/index.js";
	import { Slider } from "#lib/components/ui/slider/index.js";
	import { Toaster } from "#lib/components/ui/sonner/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Switch } from "#lib/components/ui/switch/index.js";
	import * as Table from "#lib/components/ui/table/index.js";
	import * as Tabs from "#lib/components/ui/tabs/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import { Toggle } from "#lib/components/ui/toggle/index.js";
	import * as ToggleGroup from "#lib/components/ui/toggle-group/index.js";
	import * as Tooltip from "#lib/components/ui/tooltip/index.js";
	import * as Trace from "#lib/components/ui/trace/index.js";

	const tz = getLocalTimeZone();

	let calendarValue = $state<DateValue>(today(tz));
	let rangeValue = $state<{ start: DateValue | undefined; end: DateValue | undefined }>({
		start: today(tz),
		end: undefined,
	});
	let checkboxChecked = $state(true);
	let switchChecked = $state(false);
	let radioValue = $state("card");
	let selectValue = $state("apple");
	let sliderValue = $state(40);
	let otpValue = $state("");
	let togglePressed = $state(false);
	let toggleGroupValue = $state("left");
	let tabsValue = $state("account");
	let accordionValue = $state("one");
	let collapsibleOpen = $state(false);
	let commandOpen = $state(false);
	let pageState = $state(1);
	let demoName = $state("");
	let demoEmail = $state("");
	let submitting = $state(false);

	async function submitDemo(event: SubmitEvent) {
		event.preventDefault();
		submitting = true;
		const result = await settle(async () => {
			await new Promise((resolve) => setTimeout(resolve, 400));
			if (!demoName.trim()) {
				throw new Error("Name is required.");
			}
			return demoName.trim();
		});
		submitting = false;
		if (result.ok) {
			toast.success(`Saved ${result.value}`);
		} else {
			toast.error(result.error instanceof Error ? result.error.message : "Something went wrong.");
		}
	}

	const colorTokens: Array<[string, string]> = [
		["background", "--background"],
		["foreground", "--foreground"],
		["primary", "--primary"],
		["primary foreground", "--primary-foreground"],
		["secondary", "--secondary"],
		["muted", "--muted"],
		["muted foreground", "--muted-foreground"],
		["accent", "--accent"],
		["destructive", "--destructive"],
		["border", "--border"],
		["input", "--input"],
		["ring", "--ring"],
		["card", "--card"],
		["popover", "--popover"],
		["chart 1", "--chart-1"],
		["chart 2", "--chart-2"],
		["chart 3", "--chart-3"],
		["chart 4", "--chart-4"],
		["chart 5", "--chart-5"],
		["sidebar", "--sidebar"],
	];

	const stateTones = [
		{
			name: "success",
			classes: "bg-state-success-soft text-state-success-ink",
			tokens: "--state-success-soft / --state-success-ink",
			values: ["Verified", "Approved", "Accepted", "Offer accepted", "Active", "Completed", "Published"],
		},
		{
			name: "info",
			classes: "bg-state-info-soft text-state-info-ink",
			tokens: "--state-info-soft / --state-info-ink",
			values: [
				"Under review",
				"Pending review",
				"Pending requirements",
				"Pending deployment",
				"Pending completion review",
				"Offered",
				"Shortlisted",
			],
		},
		{
			name: "warning",
			classes: "bg-state-warning-soft text-state-warning-ink",
			tokens: "--state-warning-soft / --state-warning-ink",
			values: ["Needs revision"],
		},
		{
			name: "danger",
			classes: "bg-state-danger-soft text-state-danger-ink",
			tokens: "--state-danger-soft / --state-danger-ink",
			values: ["Rejected", "Declined", "Suspended", "Terminated"],
		},
		{
			name: "neutral",
			classes: "bg-state-neutral-soft text-state-neutral-ink",
			tokens: "--state-neutral-soft / --state-neutral-ink",
			values: ["Draft", "Submitted", "Pending", "Withdrawn", "Expired", "Closed", "Inactive", "Archived"],
		},
	];

	const toneClasses = {
		success: "bg-state-success-soft text-state-success-ink",
		info: "bg-state-info-soft text-state-info-ink",
		warning: "bg-state-warning-soft text-state-warning-ink",
		danger: "bg-state-danger-soft text-state-danger-ink",
		neutral: "bg-state-neutral-soft text-state-neutral-ink",
	} as const;

	type ToneName = keyof typeof toneClasses;

	const statusEnumMap: Array<{
		name: string;
		values: Array<{ value: string; tone: ToneName }>;
	}> = [
		{ name: "UserStatus", values: [{ value: "pending_activation", tone: "info" }, { value: "active", tone: "success" }, { value: "deactivated", tone: "warning" }, { value: "archived", tone: "neutral" }] },
		{ name: "TermStatus", values: [{ value: "upcoming", tone: "info" }, { value: "active", tone: "success" }, { value: "closed", tone: "neutral" }, { value: "archived", tone: "neutral" }] },
		{ name: "ProgramStatus", values: [{ value: "active", tone: "success" }, { value: "inactive", tone: "neutral" }, { value: "archived", tone: "neutral" }] },
		{ name: "SectionStatus", values: [{ value: "active", tone: "success" }, { value: "archived", tone: "neutral" }] },
		{ name: "EnrollmentStatus", values: [{ value: "enrolled", tone: "success" }, { value: "inactive", tone: "neutral" }, { value: "graduated", tone: "success" }, { value: "withdrawn", tone: "neutral" }] },
		{ name: "AdviserAssignmentStatus", values: [{ value: "active", tone: "success" }, { value: "revoked", tone: "warning" }, { value: "superseded", tone: "neutral" }] },
		{ name: "RepresentativeStatus", values: [{ value: "active", tone: "success" }, { value: "replaced", tone: "neutral" }] },
		{ name: "CompanyStatus", values: [{ value: "draft", tone: "neutral" }, { value: "pending_verification", tone: "info" }, { value: "needs_revision", tone: "warning" }, { value: "verified", tone: "success" }, { value: "rejected", tone: "danger" }, { value: "suspended", tone: "danger" }, { value: "inactive", tone: "neutral" }, { value: "archived", tone: "neutral" }] },
		{ name: "CompanyDocumentStatus", values: [{ value: "submitted", tone: "info" }, { value: "accepted", tone: "success" }, { value: "rejected", tone: "danger" }, { value: "superseded", tone: "neutral" }] },
		{ name: "EmployerClaimStatus", values: [{ value: "pending", tone: "info" }, { value: "needs_revision", tone: "warning" }, { value: "approved", tone: "success" }, { value: "rejected", tone: "danger" }, { value: "cancelled", tone: "neutral" }] },
		{ name: "ProtectedChangeStatus", values: [{ value: "pending", tone: "info" }, { value: "under_review", tone: "info" }, { value: "approved", tone: "success" }, { value: "rejected", tone: "danger" }, { value: "cancelled", tone: "neutral" }, { value: "superseded", tone: "neutral" }] },
		{ name: "PostingStatus", values: [{ value: "draft", tone: "neutral" }, { value: "pending_review", tone: "info" }, { value: "needs_revision", tone: "warning" }, { value: "approved", tone: "success" }, { value: "published", tone: "success" }, { value: "rejected", tone: "danger" }, { value: "closed", tone: "neutral" }, { value: "inactive", tone: "neutral" }, { value: "archived", tone: "neutral" }] },
		{ name: "ApplicationStatus", values: [{ value: "submitted", tone: "info" }, { value: "under_review", tone: "info" }, { value: "shortlisted", tone: "info" }, { value: "offered", tone: "info" }, { value: "offer_accepted", tone: "success" }, { value: "offer_declined", tone: "danger" }, { value: "rejected", tone: "danger" }, { value: "withdrawn", tone: "neutral" }, { value: "closed", tone: "neutral" }, { value: "expired", tone: "neutral" }] },
		{ name: "OfferStatus", values: [{ value: "pending", tone: "info" }, { value: "accepted", tone: "success" }, { value: "declined", tone: "danger" }, { value: "expired", tone: "neutral" }, { value: "withdrawn", tone: "neutral" }] },
		{ name: "ExternalPlacementStatus", values: [{ value: "draft", tone: "neutral" }, { value: "submitted", tone: "info" }, { value: "under_review", tone: "info" }, { value: "needs_revision", tone: "warning" }, { value: "approved", tone: "success" }, { value: "rejected", tone: "danger" }, { value: "withdrawn", tone: "neutral" }, { value: "confirmed", tone: "success" }] },
		{ name: "ExternalCompanyReviewStatus", values: [{ value: "pending", tone: "info" }, { value: "approved", tone: "success" }, { value: "rejected", tone: "danger" }, { value: "revision_requested", tone: "warning" }, { value: "not_required", tone: "neutral" }] },
		{ name: "PlacementStatus", values: [{ value: "pending_requirements", tone: "info" }, { value: "pending_deployment", tone: "info" }, { value: "active", tone: "success" }, { value: "inactive", tone: "warning" }, { value: "pending_completion_review", tone: "info" }, { value: "completed", tone: "success" }, { value: "cancelled", tone: "neutral" }, { value: "terminated", tone: "danger" }] },
		{ name: "PlacementRequestStatus", values: [{ value: "pending", tone: "info" }, { value: "under_review", tone: "info" }, { value: "approved", tone: "success" }, { value: "rejected", tone: "danger" }, { value: "cancelled", tone: "neutral" }] },
		{ name: "ComplaintStatus", values: [{ value: "submitted", tone: "info" }, { value: "under_investigation", tone: "warning" }, { value: "resolved", tone: "success" }, { value: "dismissed", tone: "neutral" }] },
		{ name: "DocumentSubmissionStatus", values: [{ value: "pending_submission", tone: "neutral" }, { value: "submitted", tone: "info" }, { value: "under_review", tone: "info" }, { value: "needs_revision", tone: "warning" }, { value: "approved", tone: "success" }, { value: "rejected", tone: "danger" }] },
		{ name: "JournalStatus", values: [{ value: "draft", tone: "neutral" }, { value: "saved", tone: "success" }] },
		{ name: "TimeRecordStatus", values: [{ value: "draft", tone: "neutral" }, { value: "submitted", tone: "info" }, { value: "needs_revision", tone: "warning" }, { value: "approved", tone: "success" }, { value: "rejected", tone: "danger" }, { value: "voided", tone: "neutral" }] },
		{ name: "WeeklyReportStatus", values: [{ value: "draft", tone: "neutral" }, { value: "submitted", tone: "info" }, { value: "needs_revision", tone: "warning" }, { value: "approved", tone: "success" }, { value: "rejected", tone: "danger" }] },
		{ name: "AnnouncementStatus", values: [{ value: "draft", tone: "neutral" }, { value: "published", tone: "success" }, { value: "archived", tone: "neutral" }] },
		{ name: "ThreadStatus", values: [{ value: "open", tone: "info" }, { value: "closed", tone: "neutral" }, { value: "archived", tone: "neutral" }] },
		{ name: "PrivacyRequestStatus", values: [{ value: "pending", tone: "info" }, { value: "under_review", tone: "info" }, { value: "approved", tone: "success" }, { value: "rejected", tone: "danger" }, { value: "fulfilled", tone: "success" }] },
		{ name: "ScanStatus", values: [{ value: "pending", tone: "warning" }, { value: "clean", tone: "success" }, { value: "infected", tone: "danger" }] },
		{ name: "JobStatus", values: [{ value: "pending", tone: "neutral" }, { value: "processing", tone: "info" }, { value: "retry", tone: "warning" }, { value: "completed", tone: "success" }, { value: "failed", tone: "danger" }] },
		{ name: "RequirementStatus", values: [{ value: "active", tone: "success" }, { value: "archived", tone: "neutral" }] },
		{ name: "PlacementRequestType", values: [{ value: "cancellation", tone: "danger" }, { value: "termination", tone: "danger" }, { value: "transfer", tone: "info" }, { value: "detail_correction", tone: "warning" }] },
		{ name: "VerificationDecision", values: [{ value: "approved", tone: "success" }, { value: "rejected", tone: "danger" }, { value: "revision_requested", tone: "warning" }, { value: "suspended", tone: "danger" }, { value: "reactivated", tone: "success" }] },
		{ name: "FileVisibility", values: [{ value: "private", tone: "warning" }, { value: "public", tone: "info" }] },
		{ name: "PlacementSource", values: [{ value: "internal", tone: "info" }, { value: "external", tone: "warning" }] },
		{ name: "CompanySource", values: [{ value: "employer_registered", tone: "info" }, { value: "student_submitted", tone: "warning" }] },
		{ name: "PostingSkillType", values: [{ value: "required", tone: "info" }, { value: "preferred", tone: "neutral" }] },
	];

	const programs = [
		{ code: "BSA", name: "Accountancy" },
		{ code: "BSAIS", name: "Accounting Information System" },
		{ code: "BSAT", name: "Accounting Technology" },
		{ code: "BSBA", name: "Business Administration" },
		{ code: "BSCE", name: "Civil Engineering" },
		{ code: "BSCRIM", name: "Criminology" },
		{ code: "BAEL", name: "English Language — Mass Communication" },
		{ code: "BSHM", name: "Hospitality Management" },
		{ code: "BSIS", name: "Information Systems" },
		{ code: "BSPSYCH", name: "Psychology" },
		{ code: "BEEd", name: "Elementary Education" },
		{ code: "BSEd", name: "Secondary Education" },
		{ code: "BPEd", name: "Physical Education" },
	];

	const roles = [
		{ label: "Admin", slug: "admin" },
		{ label: "Company Manager", slug: "company-manager" },
		{ label: "Employer", slug: "employer" },
		{ label: "Student", slug: "student" },
		{ label: "Adviser", slug: "adviser" },
	];

	const requirementStages = [
		{ label: "Pre-deployment", slug: "pre-deployment" },
		{ label: "During", slug: "during" },
		{ label: "Completion", slug: "completion" },
	];

	const announcementScopes = [
		{ label: "Section", slug: "section" },
		{ label: "Year level", slug: "year-level" },
		{ label: "Program", slug: "program" },
		{ label: "Term", slug: "term" },
		{ label: "System-wide", slug: "system-wide" },
	];

	const chartConfig = {
		value: { label: "Applications", color: "var(--chart-1)" },
	};
	const chartData = [
		{ month: "Jan", value: 42 },
		{ month: "Feb", value: 68 },
		{ month: "Mar", value: 55 },
		{ month: "Apr", value: 91 },
		{ month: "May", value: 74 },
		{ month: "Jun", value: 110 },
	];


	const tableRows = [
		["INV001", "Paid", "$250.00"],
		["INV002", "Pending", "$150.00"],
		["INV003", "Unpaid", "$350.00"],
		["INV004", "Paid", "$450.00"],
	];
</script>

{#snippet head(id: string, title: string, description: string)}
	<div class="mb-4">
		<h2 {id} class="scroll-mt-36 font-serif text-2xl font-semibold tracking-tight">{title}</h2>
		<p class="mt-1 max-w-2xl text-sm text-muted-foreground">{description}</p>
	</div>
{/snippet}

{#snippet demo(label: string, body: Snippet)}
	<div class="rounded-lg border bg-card p-4">
		<p class="mb-3 font-mono text-xs text-muted-foreground">{label}</p>
		{@render body()}
	</div>
{/snippet}

<Toaster />

<div class="mx-auto w-full max-w-6xl px-4 pb-24 pt-2">

	<main class="space-y-16 pt-8">
		<section>
			{@render head("foundations", "Foundations", "Color tokens, radius, and typography from the b1FQgLzTM preset. IBM Plex Sans, Serif, and Mono are self-hosted. Enum state tones map Catalyst status values to badge colors. Each program carries its own distinctive color pair.")}

			<div class="grid gap-4 lg:grid-cols-2">
				{@render demo(
					"Color tokens",
					RenderTokens
				)}
				{@render demo("Radius and typography", RenderType)}
			</div>

			<div class="mt-4">
				{@render demo("Font families — usage guide", RenderFonts)}
			</div>

			<div class="mt-4">
				{@render demo("Font scale", RenderFontScale)}
			</div>

			<div class="mt-4">
				{@render demo("Enum state tokens", RenderStateTokens)}
			</div>

			<div class="mt-4">
				{@render demo("Program tokens", RenderProgramTokens)}
			</div>

			<div class="mt-4">
				{@render demo("Status enum mapping", RenderStatusEnums)}
			</div>

			<div class="mt-4">
				{@render demo("Role tokens", RenderRoles)}
			</div>

			<div class="mt-4">
				{@render demo("Requirement stage and announcement scope tokens", RenderStageScope)}
			</div>
		</section>

		{#snippet RenderTokens()}
			<div class="grid grid-cols-2 gap-3 sm:grid-cols-3">
				{#each colorTokens as [label, token] (token)}
					<div>
						<div
							class="h-10 rounded-md border"
							style="background: var({token})"
						></div>
						<p class="mt-1.5 font-mono text-[11px] text-muted-foreground">{label}</p>
					</div>
				{/each}
			</div>
		{/snippet}

		{#snippet RenderType()}
			<div class="space-y-3">
				<div class="flex flex-wrap items-end gap-3">
					<div class="rounded-md bg-primary p-3 text-primary-foreground">radius default</div>
					<div class="rounded-sm bg-secondary p-3 text-secondary-foreground">radius sm</div>
					<div class="rounded-xl bg-secondary p-3 text-secondary-foreground">radius xl</div>
					<div class="rounded-2xl bg-secondary p-3 text-secondary-foreground">radius 2xl</div>
				</div>
				<Separator />
				<div class="space-y-1">
					<p class="text-4xl font-bold tracking-tight">IBM Plex Sans — heading</p>
					<p class="font-serif text-2xl">IBM Plex Serif — display and long-form reading.</p>
					<p class="text-lg">Large text sample for page titles and hero lines.</p>
					<p class="text-base">Body text used across Catalyst screens and forms.</p>
					<p class="text-sm text-muted-foreground">Small muted text for descriptions.</p>
					<p class="font-mono text-sm">font-mono sample — slugs, IDs, and code.</p>
				</div>
			</div>
		{/snippet}

		{#snippet RenderFonts()}
			<div class="grid gap-4 sm:grid-cols-3">
				<div class="rounded-md border p-3">
					<p class="font-mono text-[11px] text-muted-foreground">--font-sans</p>
					<p class="mt-2 font-sans text-lg">IBM Plex Sans</p>
					<p class="mt-1 font-sans text-sm text-muted-foreground">
						The quick brown fox jumps over the lazy dog.
					</p>
					<div class="mt-2 flex gap-3 font-sans text-base">
						<span class="font-normal">Ag</span>
						<span class="font-medium">Ag</span>
						<span class="font-semibold">Ag</span>
						<span class="font-bold">Ag</span>
					</div>
					<Separator class="my-3" />
					<p class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Use for</p>
					<ul class="mt-1.5 list-disc space-y-1 pl-4 text-sm">
						<li>Default UI text: body copy, form labels and inputs</li>
						<li>Buttons, navigation, menus, and badges</li>
						<li>Table cells and descriptions written as prose</li>
					</ul>
					<p class="mt-2 text-xs text-muted-foreground">
						<span class="font-semibold">Avoid:</span> identifiers and code — use Mono.
					</p>
				</div>
				<div class="rounded-md border p-3">
					<p class="font-mono text-[11px] text-muted-foreground">--font-serif</p>
					<p class="mt-2 font-serif text-lg">IBM Plex Serif</p>
					<p class="mt-1 font-serif text-sm text-muted-foreground">
						The quick brown fox jumps over the lazy dog.
					</p>
					<div class="mt-2 flex gap-3 font-serif text-base">
						<span class="font-normal">Ag</span>
						<span class="font-medium">Ag</span>
						<span class="font-semibold">Ag</span>
						<span class="font-bold">Ag</span>
					</div>
					<Separator class="my-3" />
					<p class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Use for</p>
					<ul class="mt-1.5 list-disc space-y-1 pl-4 text-sm">
						<li>Section and page headings</li>
						<li>Long-form reading: announcements, narratives, descriptions</li>
						<li>Editorial emphasis and pull quotes</li>
					</ul>
					<p class="mt-2 text-xs text-muted-foreground">
						<span class="font-semibold">Avoid:</span> buttons, controls, and dense small text.
					</p>
				</div>
				<div class="rounded-md border p-3">
					<p class="font-mono text-[11px] text-muted-foreground">--font-mono</p>
					<p class="mt-2 font-mono text-lg">IBM Plex Mono</p>
					<p class="mt-1 font-mono text-sm text-muted-foreground">
						The quick brown fox jumps over the lazy dog.
					</p>
					<div class="mt-2 flex gap-3 font-mono text-base">
						<span class="font-normal">Ag</span>
						<span class="font-medium">Ag</span>
						<span class="font-semibold">Ag</span>
						<span class="font-bold">Ag</span>
					</div>
					<Separator class="my-3" />
					<p class="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Use for</p>
					<ul class="mt-1.5 list-disc space-y-1 pl-4 text-sm">
						<li>IDs and codes: student/employee IDs, program codes, slugs</li>
						<li>Status values, settings and flag keys in admin/audit views</li>
						<li>Standalone numbers: hours, quotas, timestamps, file sizes</li>
						<li>Token names and labels in this catalog</li>
					</ul>
					<p class="mt-2 text-xs text-muted-foreground">
						<span class="font-semibold">Avoid:</span> paragraphs, headings, and buttons meant to be read as prose.
					</p>
				</div>
			</div>
			<p class="mt-3 text-sm text-muted-foreground">
				Rule of thumb — prose → Sans, display and long-form → Serif, data and code → Mono.
			</p>
		{/snippet}

		{#snippet RenderFontScale()}
			<div>
				{#each [
					["text-xs", "0.75rem", "12px", "1rem", "Captions, meta, timestamps"],
					["text-sm", "0.875rem", "14px", "1.25rem", "Secondary text, sidebar, dense tables"],
					["text-base", "1rem", "16px", "1.5rem", "Body text and form inputs (default)"],
					["text-lg", "1.125rem", "18px", "1.75rem", "Lead paragraphs, emphasized body"],
					["text-xl", "1.25rem", "20px", "1.75rem", "Card titles, subheadings"],
					["text-2xl", "1.5rem", "24px", "2rem", "Section headings (Serif)"],
					["text-3xl", "1.875rem", "30px", "2.25rem", "Page titles (Serif)"],
					["text-4xl", "2.25rem", "36px", "2.5rem", "Display / hero lines only"],
				] as [token, rem, px, lh, use] (token)}
					<div class="flex items-baseline gap-4 border-b py-2 last:border-b-0">
						<span class="w-40 shrink-0 font-mono text-[11px] leading-relaxed text-muted-foreground">
							{token}<br />{rem} · {px} · lh {lh}
						</span>
						<p class="min-w-0 flex-1 truncate {token}">Catalyst OJT</p>
						<span class="hidden w-52 shrink-0 text-sm text-muted-foreground md:block">{use}</span>
					</div>
				{/each}
				<p class="mt-3 text-xs text-muted-foreground">
					Rule of thumb — xs/sm for captions and secondary text, base for body, lg/xl for emphasis and card titles, 2xl/3xl for section and page headings, 4xl for display only. Anything larger is marketing scale and intentionally not shown; app UI never goes past 4xl.
				</p>
			</div>
		{/snippet}

		{#snippet RenderStateTokens()}
			<div class="grid gap-3">
				{#each stateTones as tone (tone.name)}
					<div class="rounded-md p-3 {tone.classes}">
						<div class="flex flex-wrap items-baseline justify-between gap-2">
							<p class="text-sm font-semibold capitalize">{tone.name}</p>
							<p class="font-mono text-[11px] opacity-80">{tone.tokens}</p>
						</div>
						<div class="mt-2 flex flex-wrap gap-1.5">
							{#each tone.values as value (value)}
								<span class="rounded-full bg-background/60 px-2 py-0.5 text-xs font-medium">
									{value}
								</span>
							{/each}
						</div>
					</div>
				{/each}
			</div>
		{/snippet}

		{#snippet RenderProgramTokens()}
			<div class="grid gap-3">
				<div class="flex flex-wrap gap-2">
					{#each programs as program (program.code)}
						<span
							class="rounded-full px-3 py-1 font-mono text-sm font-semibold"
							style="background: var(--program-{program.code.toLowerCase()}-soft); color: var(--program-{program.code.toLowerCase()}-ink)"
						>
							{program.code}
						</span>
					{/each}
				</div>
				<ul class="grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
					{#each programs as program (program.code)}
						<li class="flex items-center gap-2 text-sm">
							<span
								class="h-3 w-3 shrink-0 rounded-full border"
								style="background: var(--program-{program.code.toLowerCase()}-soft)"
							></span>
							<span class="font-mono text-xs">{program.code}</span>
							<span class="text-muted-foreground">{program.name}</span>
							<span class="ml-auto font-mono text-[11px] text-muted-foreground opacity-70">
								--program-{program.code.toLowerCase()}-soft
							</span>
						</li>
					{/each}
				</ul>
			</div>
		{/snippet}

		{#snippet RenderStatusEnums()}
			<div class="grid gap-4 sm:grid-cols-2">
				{#each statusEnumMap as group (group.name)}
					<div>
						<p class="font-mono text-xs text-muted-foreground">{group.name}</p>
						<div class="mt-1.5 flex flex-wrap gap-1.5">
							{#each group.values as entry (entry.value)}
								<span
									class="rounded-full px-2 py-0.5 font-mono text-xs font-medium {toneClasses[entry.tone]}"
								>
									{entry.value.replaceAll("_", " ")}
								</span>
							{/each}
						</div>
					</div>
				{/each}
			</div>
		{/snippet}

		{#snippet RenderRoles()}
			<div class="grid gap-3">
				<div class="flex flex-wrap gap-2">
					{#each roles as role (role.slug)}
						<span
							class="rounded-full px-3 py-1 text-sm font-semibold"
							style="background: var(--role-{role.slug}-soft); color: var(--role-{role.slug}-ink)"
						>
							{role.label}
						</span>
					{/each}
				</div>
				<ul class="grid gap-1.5 sm:grid-cols-2">
					{#each roles as role (role.slug)}
						<li class="flex items-center gap-2 text-sm">
							<span
								class="h-3 w-3 shrink-0 rounded-full border"
								style="background: var(--role-{role.slug}-soft)"
							></span>
							<span>{role.label}</span>
							<span class="ml-auto font-mono text-[11px] text-muted-foreground opacity-70">
								--role-{role.slug}-soft / --role-{role.slug}-ink
							</span>
						</li>
					{/each}
				</ul>
			</div>
		{/snippet}

		{#snippet RenderStageScope()}
			<div class="grid gap-5">
				<div>
					<p class="font-mono text-xs text-muted-foreground">RequirementStage</p>
					<div class="mt-2 flex flex-wrap items-center gap-2">
						{#each requirementStages as stage (stage.slug)}
							<span
								class="rounded-full px-3 py-1 text-sm font-semibold"
								style="background: var(--stage-{stage.slug}-soft); color: var(--stage-{stage.slug}-ink)"
							>
								{stage.label}
							</span>
						{/each}
					</div>
				</div>
				<div>
					<p class="font-mono text-xs text-muted-foreground">AnnouncementScopeType</p>
					<div class="mt-2 flex flex-wrap items-center gap-2">
						{#each announcementScopes as scope (scope.slug)}
							<span
								class="rounded-full px-3 py-1 text-sm font-semibold"
								style="background: var(--scope-{scope.slug}-soft); color: var(--scope-{scope.slug}-ink)"
							>
								{scope.label}
							</span>
						{/each}
					</div>
				</div>
			</div>
		{/snippet}

		<section>
			{@render head("actions", "Actions", "Buttons and toggles. Variants and sizes from buttonVariants; toggle state is bindable.")}

			<div class="grid gap-4 lg:grid-cols-2">
				{@render demo("button — variants", RenderButtonVariants)}
				{@render demo("button — sizes and states", RenderButtonSizes)}
				{@render demo("button-group", RenderButtonGroup)}
				{@render demo("toggle / toggle-group", RenderToggle)}
			</div>
		</section>

		{#snippet RenderButtonVariants()}
			<div class="flex flex-wrap items-center gap-2">
				<Button>Default</Button>
				<Button variant="secondary">Secondary</Button>
				<Button variant="destructive">Destructive</Button>
				<Button variant="outline">Outline</Button>
				<Button variant="ghost">Ghost</Button>
				<Button variant="link">Link</Button>
			</div>
		{/snippet}

		{#snippet RenderButtonSizes()}
			<div class="flex flex-wrap items-center gap-2">
				<Button size="sm">Small</Button>
				<Button size="default">Default</Button>
				<Button size="lg">Large</Button>
				<Button size="icon" aria-label="Icon button"><HugeiconsIcon icon={Sun01Icon} /></Button>
				<Button disabled>Disabled</Button>
			</div>
		{/snippet}

		{#snippet RenderButtonGroup()}
			<div class="flex flex-wrap items-center gap-4">
				<ButtonGroup.Root>
					<Button variant="outline">Left</Button>
					<Button variant="outline">Middle</Button>
					<Button variant="outline">Right</Button>
				</ButtonGroup.Root>
				<ButtonGroup.Root orientation="vertical">
					<Button variant="outline" size="sm">Top</Button>
					<Button variant="outline" size="sm">Bottom</Button>
				</ButtonGroup.Root>
			</div>
		{/snippet}

		{#snippet RenderToggle()}
			<div class="flex flex-wrap items-center gap-4">
				<Toggle bind:pressed={togglePressed} variant="outline" aria-label="Toggle italic">
					Italic
				</Toggle>
				<ToggleGroup.Root type="single" bind:value={toggleGroupValue}>
					<ToggleGroup.Item value="left">Left</ToggleGroup.Item>
					<ToggleGroup.Item value="center">Center</ToggleGroup.Item>
					<ToggleGroup.Item value="right">Right</ToggleGroup.Item>
				</ToggleGroup.Root>
			</div>
		{/snippet}

		<section>
			{@render head("forms", "Forms", "Fields, selection controls, and the demo form. The demo form submits through the settle Result bridge and reports with sonner, modelling the ADR 0002 presentation pattern.")}

			<div class="grid gap-4 lg:grid-cols-2">
				{@render demo("input / textarea / label", RenderInputs)}
				{@render demo("select", RenderSelects)}
				{@render demo("checkbox / radio-group / switch", RenderChecks)}
				{@render demo("slider / input-otp", RenderSliderOtp)}
				{@render demo("input-group", RenderInputGroup)}
				{@render demo("field", RenderField)}
				{@render demo("form demo — settle + sonner", RenderFormDemo)}
			</div>
		</section>

		{#snippet RenderInputs()}
			<div class="grid gap-3">
				<div class="grid gap-1.5">
					<Label for="ds-email">Email</Label>
					<Input id="ds-email" type="email" placeholder="you@example.com" />
				</div>
				<div class="grid gap-1.5">
					<Label for="ds-bio">Bio</Label>
					<Textarea id="ds-bio" placeholder="Tell us about yourself" />
				</div>
				<Input placeholder="Disabled input" disabled />
			</div>
		{/snippet}

		{#snippet RenderSelects()}
			<div class="grid gap-3">
				<Select.Root type="single" bind:value={selectValue}>
					<Select.Trigger class="w-full">
						<Select.Value placeholder="Select a fruit" />
					</Select.Trigger>
					<Select.Content>
						<Select.Group>
							<Select.GroupHeading>Fruits</Select.GroupHeading>
							<Select.Item value="apple">Apple</Select.Item>
							<Select.Item value="banana">Banana</Select.Item>
							<Select.Item value="cherry">Cherry</Select.Item>
						</Select.Group>
					</Select.Content>
				</Select.Root>
			</div>
		{/snippet}

		{#snippet RenderChecks()}
			<div class="grid gap-4">
				<div class="flex items-center gap-2">
					<Checkbox.Root id="ds-terms" bind:checked={checkboxChecked} />
					<Label for="ds-terms">Accept terms and conditions</Label>
				</div>
				<RadioGroup.Root bind:value={radioValue} class="flex gap-4">
					<div class="flex items-center gap-2">
						<RadioGroup.Item value="card" id="ds-card" />
						<Label for="ds-card">Card</Label>
					</div>
					<div class="flex items-center gap-2">
						<RadioGroup.Item value="cash" id="ds-cash" />
						<Label for="ds-cash">Cash</Label>
					</div>
				</RadioGroup.Root>
				<div class="flex items-center gap-2">
					<Switch id="ds-airplane" bind:checked={switchChecked} />
					<Label for="ds-airplane">Airplane mode</Label>
				</div>
			</div>
		{/snippet}

		{#snippet RenderSliderOtp()}
			<div class="grid gap-5">
				<div class="grid gap-2">
					<Label>Volume — {sliderValue}</Label>
					<Slider type="single" bind:value={sliderValue} min={0} max={100} step={1} />
				</div>
				<InputOTP.Root maxlength={6} bind:value={otpValue}>
					{#snippet children({ cells })}
						<InputOTP.Group>
							{#each cells as cell, i (i)}
								<InputOTP.Slot {cell} />
							{/each}
						</InputOTP.Group>
					{/snippet}
				</InputOTP.Root>
			</div>
		{/snippet}

		{#snippet RenderInputGroup()}
			<div class="grid gap-3">
				<InputGroup.Root>
					<InputGroup.Input placeholder="Search..." />
					<InputGroup.Addon align="inline-end">
						<InputGroup.Text>⌘K</InputGroup.Text>
					</InputGroup.Addon>
				</InputGroup.Root>
				<InputGroup.Root>
					<InputGroup.Addon align="inline-start">
						<InputGroup.Text>https://</InputGroup.Text>
					</InputGroup.Addon>
					<InputGroup.Input placeholder="example.com" />
				</InputGroup.Root>
			</div>
		{/snippet}

		{#snippet RenderField()}
			<Field.FieldSet>
				<Field.Legend>Profile</Field.Legend>
				<Field.Description>Public display name shown on your profile.</Field.Description>
				<Field.FieldGroup>
					<Field.Field>
						<Field.Label for="ds-display-name">Display name</Field.Label>
						<Input id="ds-display-name" placeholder="Juan Dela Cruz" />
						<Field.Description>Between 2 and 40 characters.</Field.Description>
						<Field.Error>Display name is required.</Field.Error>
					</Field.Field>
				</Field.FieldGroup>
			</Field.FieldSet>
		{/snippet}

		{#snippet RenderFormDemo()}
			<form onsubmit={submitDemo} class="grid gap-3">
				<div class="grid gap-1.5">
					<Label for="ds-demo-name">Name</Label>
					<Input id="ds-demo-name" bind:value={demoName} placeholder="Required — try empty" />
				</div>
				<div class="grid gap-1.5">
					<Label for="ds-demo-email">Email</Label>
					<Input id="ds-demo-email" type="email" bind:value={demoEmail} placeholder="you@example.com" />
				</div>
				<div class="flex gap-2">
					<Button type="submit" disabled={submitting}>
						{#if submitting}<Spinner />{/if}
						{submitting ? "Saving…" : "Save"}
					</Button>
					<Button type="button" variant="outline" onclick={() => toast.info("Info toast")}>
						Info toast
					</Button>
				</div>
				<p class="font-mono text-[11px] text-muted-foreground">
					Submit empty to see the error Result; submit a name to see success with the value.
				</p>
			</form>
		{/snippet}

		<section>
			{@render head("navigation", "Navigation", "Tabs, menus, breadcrumbs, pagination, command palette, and the sidebar shell.")}

			<div class="grid gap-4 lg:grid-cols-2">
				{@render demo("tabs", RenderTabs)}
				{@render demo("breadcrumb", RenderBreadcrumb)}
				{@render demo("dropdown-menu / context-menu", RenderMenus)}
				{@render demo("menubar", RenderMenubar)}
				{@render demo("navigation-menu", RenderNavMenu)}
				{@render demo("pagination", RenderPagination)}
				{@render demo("command", RenderCommand)}
			</div>

			<div class="mt-4">
				{@render demo("sidebar", RenderSidebar)}
			</div>
		</section>

		{#snippet RenderTabs()}
			<Tabs.Root bind:value={tabsValue}>
				<Tabs.List>
					<Tabs.Trigger value="account">Account</Tabs.Trigger>
					<Tabs.Trigger value="password">Password</Tabs.Trigger>
					<Tabs.Trigger value="billing">Billing</Tabs.Trigger>
				</Tabs.List>
				<Tabs.Content value="account">
					<p class="py-3 text-sm text-muted-foreground">Account settings panel.</p>
				</Tabs.Content>
				<Tabs.Content value="password">
					<p class="py-3 text-sm text-muted-foreground">Password change panel.</p>
				</Tabs.Content>
				<Tabs.Content value="billing">
					<p class="py-3 text-sm text-muted-foreground">Billing panel.</p>
				</Tabs.Content>
			</Tabs.Root>
		{/snippet}

		{#snippet RenderBreadcrumb()}
			<Breadcrumb.Root>
				<Breadcrumb.List>
					<Breadcrumb.Item>
						<Breadcrumb.Link href="#">Home</Breadcrumb.Link>
					</Breadcrumb.Item>
					<Breadcrumb.Separator />
					<Breadcrumb.Item>
						<Breadcrumb.Link href="#">Components</Breadcrumb.Link>
					</Breadcrumb.Item>
					<Breadcrumb.Separator />
					<Breadcrumb.Item>
						<Breadcrumb.Page>Breadcrumb</Breadcrumb.Page>
					</Breadcrumb.Item>
				</Breadcrumb.List>
			</Breadcrumb.Root>
		{/snippet}

		{#snippet RenderMenus()}
			<div class="flex flex-wrap items-start gap-4">
				<DropdownMenu.Root>
					<DropdownMenu.Trigger>
						{#snippet child({ props })}
							<Button variant="outline" {...props}>Open menu</Button>
						{/snippet}
					</DropdownMenu.Trigger>
					<DropdownMenu.Content>
						<DropdownMenu.Label>My Account</DropdownMenu.Label>
						<DropdownMenu.Separator />
						<DropdownMenu.Group>
							<DropdownMenu.Item>Profile</DropdownMenu.Item>
							<DropdownMenu.Item>Billing</DropdownMenu.Item>
							<DropdownMenu.Item>Settings</DropdownMenu.Item>
						</DropdownMenu.Group>
						<DropdownMenu.Separator />
						<DropdownMenu.CheckboxItem bind:checked={checkboxChecked}>
							Marketing emails
						</DropdownMenu.CheckboxItem>
					</DropdownMenu.Content>
				</DropdownMenu.Root>

				<ContextMenu.Root>
					<ContextMenu.Trigger
						class="flex h-28 w-44 items-center justify-center rounded-md border border-dashed text-sm text-muted-foreground"
					>
						Right-click here
					</ContextMenu.Trigger>
					<ContextMenu.Portal>
						<ContextMenu.Content>
							<ContextMenu.Item>Copy</ContextMenu.Item>
							<ContextMenu.Item>Paste</ContextMenu.Item>
							<ContextMenu.Separator />
							<ContextMenu.Item>Reload</ContextMenu.Item>
						</ContextMenu.Content>
					</ContextMenu.Portal>
				</ContextMenu.Root>
			</div>
		{/snippet}

		{#snippet RenderMenubar()}
			<Menubar.Root>
				<Menubar.Menu>
					<Menubar.Trigger>File</Menubar.Trigger>
					<Menubar.Content>
						<Menubar.Item>New Tab</Menubar.Item>
						<Menubar.Item>New Window</Menubar.Item>
						<Menubar.Separator />
						<Menubar.Item>Share</Menubar.Item>
					</Menubar.Content>
				</Menubar.Menu>
				<Menubar.Menu>
					<Menubar.Trigger>Edit</Menubar.Trigger>
					<Menubar.Content>
						<Menubar.Item>Undo</Menubar.Item>
						<Menubar.Item>Redo</Menubar.Item>
						<Menubar.Separator />
						<Menubar.Item>Find</Menubar.Item>
					</Menubar.Content>
				</Menubar.Menu>
			</Menubar.Root>
		{/snippet}

		{#snippet RenderNavMenu()}
			<NavigationMenu.Root>
				<NavigationMenu.List>
					<NavigationMenu.Item>
						<NavigationMenu.Trigger>Getting started</NavigationMenu.Trigger>
						<NavigationMenu.Content>
							<ul class="grid w-64 gap-1 p-2">
								<li><NavigationMenu.Link href="#foundations" class="block rounded-md px-3 py-2 hover:bg-accent">Introduction</NavigationMenu.Link></li>
								<li><NavigationMenu.Link href="#actions" class="block rounded-md px-3 py-2 hover:bg-accent">Installation</NavigationMenu.Link></li>
								<li><NavigationMenu.Link href="#forms" class="block rounded-md px-3 py-2 hover:bg-accent">Typography</NavigationMenu.Link></li>
							</ul>
						</NavigationMenu.Content>
					</NavigationMenu.Item>
					<NavigationMenu.Item>
						<NavigationMenu.Link href="#data" class={buttonVariants({ variant: "ghost" })}>
							Components
						</NavigationMenu.Link>
					</NavigationMenu.Item>
				</NavigationMenu.List>
				<NavigationMenu.Viewport />
			</NavigationMenu.Root>
		{/snippet}

		{#snippet RenderPagination()}
			<Pagination.Root count={48} perPage={10} bind:page={pageState}>
				{#snippet children({ pages, range })}
					<div class="grid gap-2">
						<Pagination.Content>
							<Pagination.Item>
								<Pagination.Previous />
							</Pagination.Item>
							{#each pages as pageItem (pageItem.key)}
								<Pagination.Item>
									{#if pageItem.type === "page"}
										<Pagination.Link
											page={pageItem}
											isActive={pageItem.value === pageState}
										>
											{pageItem.value}
										</Pagination.Link>
									{:else}
										<Pagination.Ellipsis />
									{/if}
								</Pagination.Item>
							{/each}
							<Pagination.Item>
								<Pagination.Next />
							</Pagination.Item>
						</Pagination.Content>
						<p class="font-mono text-[11px] text-muted-foreground">
							range {range.start}–{range.end} of 48 · page {pageState}
						</p>
					</div>
				{/snippet}
			</Pagination.Root>
		{/snippet}

		{#snippet RenderCommand()}
			<div class="grid gap-3">
				<Command.Root class="rounded-lg border">
					<Command.Input placeholder="Type a command or search..." />
					<Command.List>
						<Command.Empty>No results found.</Command.Empty>
						<Command.Group heading="Suggestions">
							<Command.Item>Calendar</Command.Item>
							<Command.Item>Search Emoji</Command.Item>
							<Command.Item>Calculator</Command.Item>
						</Command.Group>
					</Command.List>
				</Command.Root>
				<div>
					<Button variant="outline" onclick={() => (commandOpen = true)}>
						Open command dialog
					</Button>
					<Command.Dialog bind:open={commandOpen}>
						<Command.Input placeholder="Type a command or search..." />
						<Command.List>
							<Command.Empty>No results found.</Command.Empty>
							<Command.Group heading="Suggestions">
								<Command.Item>Calendar</Command.Item>
								<Command.Item>Search Emoji</Command.Item>
							</Command.Group>
						</Command.List>
					</Command.Dialog>
				</div>
			</div>
		{/snippet}

		{#snippet RenderSidebar()}
			<div class="relative h-[400px] overflow-hidden rounded-lg border [&_[data-slot=sidebar-container]]:absolute [&_[data-slot=sidebar-container]]:h-full">
				<Sidebar.Provider class="h-full">
					<Sidebar.Root>
						<Sidebar.Header>
							<div class="px-2 py-1">
								<p class="text-sm font-semibold">Catalyst</p>
								<p class="text-xs text-muted-foreground">Design system shell</p>
							</div>
						</Sidebar.Header>
						<Sidebar.Content>
							<Sidebar.Group>
								<Sidebar.GroupLabel>Workspace</Sidebar.GroupLabel>
								<Sidebar.GroupContent>
									<Sidebar.Menu>
										<Sidebar.MenuItem>
											<Sidebar.MenuButton isActive>
												<HugeiconsIcon icon={Sun01Icon} />
												<span>Home</span>
											</Sidebar.MenuButton>
										</Sidebar.MenuItem>
										<Sidebar.MenuItem>
											<Sidebar.MenuButton>
												<HugeiconsIcon icon={Moon01Icon} />
												<span>Settings</span>
											</Sidebar.MenuButton>
										</Sidebar.MenuItem>
									</Sidebar.Menu>
								</Sidebar.GroupContent>
							</Sidebar.Group>
						</Sidebar.Content>
						<Sidebar.Footer>
							<p class="px-2 text-xs text-muted-foreground">Footer</p>
						</Sidebar.Footer>
						<Sidebar.Rail />
					</Sidebar.Root>
					<Sidebar.Inset class="p-4">
						<div class="flex items-center gap-2">
							<Sidebar.Trigger />
							<p class="text-sm font-medium">Inset content with a sidebar trigger.</p>
						</div>
					</Sidebar.Inset>
				</Sidebar.Provider>
			</div>
		{/snippet}

		<section>
			{@render head("overlays", "Overlays", "Dialogs, sheets, drawers, popovers, and tooltips. All interactive — open each one.")}

			<div class="grid gap-4 lg:grid-cols-2">
				{@render demo("dialog / alert-dialog", RenderDialogs)}
				{@render demo("sheet / drawer", RenderSheetDrawer)}
				{@render demo("popover / hover-card / tooltip", RenderPopovers)}
			</div>
		</section>

		{#snippet RenderDialogs()}
			<div class="flex flex-wrap gap-2">
				<Dialog.Root>
					<Dialog.Trigger>
						{#snippet child({ props })}
							<Button variant="outline" {...props}>Edit profile</Button>
						{/snippet}
					</Dialog.Trigger>
					<Dialog.Portal>
						<Dialog.Overlay />
						<Dialog.Content>
							<Dialog.Header>
								<Dialog.Title>Edit profile</Dialog.Title>
								<Dialog.Description>
									Make changes to your profile here. Click save when you are done.
								</Dialog.Description>
							</Dialog.Header>
							<div class="grid gap-3 py-2">
								<div class="grid gap-1.5">
									<Label for="ds-dialog-name">Name</Label>
									<Input id="ds-dialog-name" value="Pedro Santos" />
								</div>
							</div>
							<Dialog.Footer>
								<Dialog.Close>
									{#snippet child({ props })}<Button variant="outline" {...props}>Cancel</Button>{/snippet}
								</Dialog.Close>
								<Dialog.Close>
									{#snippet child({ props })}<Button {...props}>Save changes</Button>{/snippet}
								</Dialog.Close>
							</Dialog.Footer>
						</Dialog.Content>
					</Dialog.Portal>
				</Dialog.Root>

				<AlertDialog.Root>
					<AlertDialog.Trigger>
						{#snippet child({ props })}
							<Button variant="destructive" {...props}>Delete account</Button>
						{/snippet}
					</AlertDialog.Trigger>
					<AlertDialog.Portal>
						<AlertDialog.Overlay />
						<AlertDialog.Content>
							<AlertDialog.Header>
								<AlertDialog.Title>Are you absolutely sure?</AlertDialog.Title>
								<AlertDialog.Description>
									This action cannot be undone. This will permanently delete your account.
								</AlertDialog.Description>
							</AlertDialog.Header>
							<AlertDialog.Footer>
								<AlertDialog.Cancel>Cancel</AlertDialog.Cancel>
								<AlertDialog.Action variant="destructive">Continue</AlertDialog.Action>
							</AlertDialog.Footer>
						</AlertDialog.Content>
					</AlertDialog.Portal>
				</AlertDialog.Root>
			</div>
		{/snippet}

		{#snippet RenderSheetDrawer()}
			<div class="flex flex-wrap gap-2">
				<Sheet.Root>
					<Sheet.Trigger>
						{#snippet child({ props })}
							<Button variant="outline" {...props}>Open sheet</Button>
						{/snippet}
					</Sheet.Trigger>
					<Sheet.Portal>
						<Sheet.Overlay />
						<Sheet.Content>
							<Sheet.Header>
								<Sheet.Title>Edit profile</Sheet.Title>
								<Sheet.Description>Side panel for filters or settings.</Sheet.Description>
							</Sheet.Header>
							<Sheet.Footer>
								<Sheet.Close>
									{#snippet child({ props })}<Button {...props}>Save</Button>{/snippet}
								</Sheet.Close>
							</Sheet.Footer>
						</Sheet.Content>
					</Sheet.Portal>
				</Sheet.Root>

				<Drawer.Root>
					<Drawer.Trigger>
						{#snippet child({ props })}
							<Button variant="outline" {...props}>Open drawer</Button>
						{/snippet}
					</Drawer.Trigger>
					<Drawer.Portal>
						<Drawer.Overlay />
						<Drawer.Content>
							<Drawer.Header>
								<Drawer.Title>Move Goal</Drawer.Title>
								<Drawer.Description>Set your daily activity goal.</Drawer.Description>
							</Drawer.Header>
							<Drawer.Footer>
								<Button>Submit</Button>
								<Drawer.Close>
									{#snippet child({ props })}<Button variant="outline" {...props}>Cancel</Button>{/snippet}
								</Drawer.Close>
							</Drawer.Footer>
						</Drawer.Content>
					</Drawer.Portal>
				</Drawer.Root>
			</div>
		{/snippet}

		{#snippet RenderPopovers()}
			<Tooltip.Provider>
				<div class="flex flex-wrap items-start gap-2">
					<Popover.Root>
						<Popover.Trigger>
							{#snippet child({ props })}
								<Button variant="outline" {...props}>Popover</Button>
							{/snippet}
						</Popover.Trigger>
						<Popover.Portal>
							<Popover.Content class="w-64">
								<Popover.Header>
									<Popover.Title>Dimensions</Popover.Title>
									<Popover.Description>Set the dimensions for the layer.</Popover.Description>
								</Popover.Header>
								<Popover.Close>
									{#snippet child({ props })}<Button size="sm" class="mt-3" {...props}>Close</Button>{/snippet}
								</Popover.Close>
							</Popover.Content>
						</Popover.Portal>
					</Popover.Root>

					<HoverCard.Root>
						<HoverCard.Trigger>
							{#snippet child({ props })}
								<Button variant="link" {...props}>@shadcn-svelte</Button>
							{/snippet}
						</HoverCard.Trigger>
						<HoverCard.Portal>
							<HoverCard.Content>
								<p class="text-sm font-semibold">@shadcn-svelte</p>
								<p class="text-sm text-muted-foreground">Beautifully designed components built with Bits UI.</p>
							</HoverCard.Content>
						</HoverCard.Portal>
					</HoverCard.Root>

					<Tooltip.Root>
						<Tooltip.Trigger>
							{#snippet child({ props })}
								<Button variant="outline" {...props}>Hover me</Button>
							{/snippet}
						</Tooltip.Trigger>
						<Tooltip.Portal>
							<Tooltip.Content>Add to favorites</Tooltip.Content>
						</Tooltip.Portal>
					</Tooltip.Root>
				</div>
			</Tooltip.Provider>
		{/snippet}

		<section>
			{@render head("feedback", "Feedback", "Alerts, badges, progress, skeletons, spinners, empty states, and toasts.")}

			<div class="grid gap-4 lg:grid-cols-2">
				{@render demo("alert", RenderAlerts)}
				{@render demo("badge", RenderBadges)}
				{@render demo("progress / skeleton / spinner", RenderProgress)}
				{@render demo("empty", RenderEmpty)}
			</div>
		</section>

		{#snippet RenderAlerts()}
			<div class="grid gap-3">
				<Alert.Root>
					<Alert.Title>Heads up!</Alert.Title>
					<Alert.Description>You can add components to your app using the cli.</Alert.Description>
				</Alert.Root>
				<Alert.Root variant="destructive">
					<Alert.Title>Error</Alert.Title>
					<Alert.Description>Your session has expired. Please log in again.</Alert.Description>
				</Alert.Root>
			</div>
		{/snippet}

		{#snippet RenderBadges()}
			<div class="flex flex-wrap items-center gap-2">
				<Badge.Badge>Default</Badge.Badge>
				<Badge.Badge variant="secondary">Secondary</Badge.Badge>
				<Badge.Badge variant="destructive">Destructive</Badge.Badge>
				<Badge.Badge variant="outline">Outline</Badge.Badge>
				<Badge.Badge variant="ghost">Ghost</Badge.Badge>
				<Badge.Badge variant="link">Link</Badge.Badge>
			</div>
		{/snippet}

		{#snippet RenderProgress()}
			<div class="grid gap-4">
				<Progress value={66} max={100} />
				<div class="flex items-center gap-4">
					<Skeleton class="h-10 w-10 rounded-full" />
					<div class="grid flex-1 gap-2">
						<Skeleton class="h-4 w-3/4" />
						<Skeleton class="h-4 w-1/2" />
					</div>
					<Spinner />
				</div>
			</div>
		{/snippet}

		{#snippet RenderEmpty()}
			<Empty.Root class="border border-dashed">
				<Empty.Header>
					<Empty.Media variant="icon"><HugeiconsIcon icon={Sun01Icon} /></Empty.Media>
					<Empty.Title>No projects yet</Empty.Title>
					<Empty.Description>Create your first project to get started.</Empty.Description>
				</Empty.Header>
				<Empty.Content>
					<Button>Create project</Button>
				</Empty.Content>
			</Empty.Root>
		{/snippet}

		<section>
			{@render head("data", "Data display", "Tables, calendars, carousel, and the chart container. The chart bars are placeholder children inside ChartContainer; layerchart renders real charts in feature code.")}

			<div class="grid gap-4 lg:grid-cols-2">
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
					{#each tableRows as [invoice, status, amount] (invoice)}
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

		{#snippet RenderCalendars()}
			<div class="flex flex-wrap justify-center gap-2">
				<Calendar.Calendar type="single" bind:value={calendarValue} class="rounded-md border" />
				<RangeCalendar.RangeCalendar bind:value={rangeValue} class="rounded-md border" />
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
			<ChartContainer config={chartConfig} class="aspect-auto h-56 w-full">
				<div class="flex h-full items-end gap-3 px-2">
					{#each chartData as item (item.month)}
						<div class="grid flex-1 justify-items-center gap-1.5">
							<div
								class="w-full rounded-t-md"
								style="height: {item.value * 1.4}px; background: var(--chart-1)"
							></div>
							<span class="font-mono text-[11px] text-muted-foreground">{item.month}</span>
						</div>
					{/each}
				</div>
			</ChartContainer>
		{/snippet}

		<section>
			{@render head("layout", "Layout", "Cards, accordions, collapsibles, scroll areas, resizable panes, avatars, items, and keyboard hints.")}

			<div class="grid gap-4 lg:grid-cols-2">
				{@render demo("card / avatar", RenderCardAvatar)}
				{@render demo("accordion / collapsible", RenderAccordion)}
				{@render demo("aspect-ratio / scroll-area / separator", RenderLayoutBits)}
				{@render demo("resizable", RenderResizable)}
				{@render demo("item / kbd / marker", RenderItemBits)}
			</div>
		</section>

		{#snippet RenderCardAvatar()}
			<div class="grid gap-4">
				<Card.Root class="w-full">
					<Card.Header>
						<Card.Title>Card title</Card.Title>
						<Card.Description>Card description goes here.</Card.Description>
						<Card.Action><Badge.Badge>New</Badge.Badge></Card.Action>
					</Card.Header>
					<Card.Content>
						<p class="text-sm text-muted-foreground">Card content with a short summary.</p>
					</Card.Content>
					<Card.Footer>
						<Button size="sm">Action</Button>
					</Card.Footer>
				</Card.Root>
				<Avatar.Group>
					<Avatar.Root>
						<Avatar.Image src="https://github.com/shadcn.png" alt="@shadcn" />
						<Avatar.Fallback>CN</Avatar.Fallback>
					</Avatar.Root>
					<Avatar.Root>
						<Avatar.Fallback>JD</Avatar.Fallback>
						<Avatar.Badge />
					</Avatar.Root>
					<Avatar.Root>
						<Avatar.Fallback>MR</Avatar.Fallback>
					</Avatar.Root>
					<Avatar.GroupCount>+9</Avatar.GroupCount>
				</Avatar.Group>
			</div>
		{/snippet}

		{#snippet RenderAccordion()}
			<div class="grid gap-5">
				<Accordion.Root type="single" bind:value={accordionValue}>
					<Accordion.Item value="one">
						<Accordion.Trigger>Is it accessible?</Accordion.Trigger>
						<Accordion.Content>Yes. It adheres to the WAI-ARIA design pattern.</Accordion.Content>
					</Accordion.Item>
					<Accordion.Item value="two">
						<Accordion.Trigger>How do I style it?</Accordion.Trigger>
						<Accordion.Content>Use Tailwind classes and CSS variables.</Accordion.Content>
					</Accordion.Item>
				</Accordion.Root>
				<Collapsible.Root bind:open={collapsibleOpen}>
					<div class="flex items-center justify-between">
						<p class="text-sm font-medium">@peduarte starred 3 repositories</p>
						<Collapsible.Trigger>
							{#snippet child({ props })}
								<Button variant="ghost" size="sm" {...props}>{collapsibleOpen ? "Less" : "More"}</Button>
							{/snippet}
						</Collapsible.Trigger>
					</div>
					<Collapsible.Content>
						<div class="grid gap-1 pt-2">
							<p class="rounded-md border px-3 py-2 font-mono text-xs">@radix-ui/primitives</p>
							<p class="rounded-md border px-3 py-2 font-mono text-xs">@radix-ui/colors</p>
						</div>
					</Collapsible.Content>
				</Collapsible.Root>
			</div>
		{/snippet}

		{#snippet RenderLayoutBits()}
			<div class="grid gap-4">
				<AspectRatio.Root ratio={16 / 9} class="overflow-hidden rounded-lg">
					<div class="flex h-full items-center justify-center bg-secondary text-sm text-muted-foreground">
						16 / 9
					</div>
				</AspectRatio.Root>
				<Separator />
				<ScrollArea.Root class="h-32 rounded-md border">
					<div class="p-3">
						{#each Array.from({ length: 12 }, (_, i) => `Item ${i + 1}`) as label (label)}
							<p class="py-1 text-sm">{label}</p>
						{/each}
					</div>
				</ScrollArea.Root>
			</div>
		{/snippet}

		{#snippet RenderResizable()}
			<Resizable.PaneGroup direction="horizontal" class="min-h-40 rounded-lg border">
				<Resizable.Pane defaultSize={60}>
					<div class="flex h-full items-center justify-center p-4 text-sm">Left panel</div>
				</Resizable.Pane>
				<Resizable.Handle />
				<Resizable.Pane defaultSize={40}>
					<div class="flex h-full items-center justify-center p-4 text-sm">Right panel</div>
				</Resizable.Pane>
			</Resizable.PaneGroup>
		{/snippet}

		{#snippet RenderItemBits()}
			<div class="grid gap-4">
				<Item.Root variant="outline">
					<Item.Media variant="icon"><HugeiconsIcon icon={Sun01Icon} /></Item.Media>
					<Item.Content>
						<Item.Title>Basic item</Item.Title>
						<Item.Description>A simple list item with an icon.</Item.Description>
					</Item.Content>
					<Item.Actions>
						<Button size="sm">Open</Button>
					</Item.Actions>
				</Item.Root>
				<div class="flex flex-wrap items-center gap-3">
					<span class="flex items-center gap-1 text-sm text-muted-foreground">
						<Kbd.Root>⌘</Kbd.Root><Kbd.Root>K</Kbd.Root> to search
					</span>
				</div>
				<Marker.Root>
					<Marker.Icon><HugeiconsIcon icon={Sun01Icon} /></Marker.Icon>
					<Marker.Content>Deployment finished</Marker.Content>
				</Marker.Root>
			</div>
		{/snippet}

		<section>
			{@render head("chat", "Chat and utility", "Conversation primitives from the registry: bubble, message, message scroller, attachment, code block, trace, and questionnaire.")}

			<div class="grid gap-4 lg:grid-cols-2">
				{@render demo("bubble / message", RenderBubble)}
				{@render demo("message-scroller", RenderScroller)}
				{@render demo("attachment / code-block", RenderAttachCode)}
				{@render demo("trace", RenderTrace)}
				{@render demo("questionnaire", RenderQuestionnaire)}
			</div>
		</section>

		{#snippet RenderBubble()}
			<div class="grid gap-3">
				<Bubble.Group>
					<Message.Root>
						<Message.Content>
							<Message.Header>You</Message.Header>
							<Bubble.Root variant="ghost">
								<Bubble.Content>Can you help me prepare for my OJT interview?</Bubble.Content>
							</Bubble.Root>
						</Message.Content>
					</Message.Root>
					<Message.Root align="end">
						<Message.Content>
							<Message.Header>Catalyst Assistant</Message.Header>
							<Bubble.Root>
								<Bubble.Content>Sure — let us review your resume and practice answers.</Bubble.Content>
							</Bubble.Root>
						</Message.Content>
					</Message.Root>
				</Bubble.Group>
			</div>
		{/snippet}

		{#snippet RenderScroller()}
			<MessageScroller.Provider>
				<MessageScroller.Root class="h-44">
					<MessageScroller.Viewport>
						<MessageScroller.Content>
							{#each ["First message", "Second message", "Third message", "Latest message"] as text (text)}
								<MessageScroller.Item>
									<Bubble.Root variant="ghost">
										<Bubble.Content>{text}</Bubble.Content>
									</Bubble.Root>
								</MessageScroller.Item>
							{/each}
						</MessageScroller.Content>
					</MessageScroller.Viewport>
					<MessageScroller.Button />
				</MessageScroller.Root>
			</MessageScroller.Provider>
		{/snippet}

		{#snippet RenderAttachCode()}
			<div class="grid gap-4">
				<Attachment.Group>
					<Attachment.Root>
						<Attachment.Media variant="icon"><HugeiconsIcon icon={Sun01Icon} /></Attachment.Media>
						<Attachment.Content>
							<Attachment.Title>resume.pdf</Attachment.Title>
							<Attachment.Description>248 KB</Attachment.Description>
						</Attachment.Content>
						<Attachment.Actions>
							<Attachment.Action aria-label="Remove attachment">
								<HugeiconsIcon icon={Sun01Icon} />
							</Attachment.Action>
						</Attachment.Actions>
					</Attachment.Root>
				</Attachment.Group>
				<CodeBlock.Root>
					<CodeBlock.Header>
						<CodeBlock.Title>example.ts</CodeBlock.Title>
						<CodeBlock.Actions>
							<CodeBlock.CopyButton value={"const total = 42;\nconsole.log(total);"} />
						</CodeBlock.Actions>
					</CodeBlock.Header>
					<CodeBlock.Content code={"const total = 42;\nconsole.log(total);"} lineNumbers />
				</CodeBlock.Root>
			</div>
		{/snippet}

		{#snippet RenderTrace()}
			<Trace.Root>
				<Trace.Line>
					<Trace.Icon><HugeiconsIcon icon={Sun01Icon} /></Trace.Icon>
					<Trace.Title>Fetched postings</Trace.Title>
					<Trace.Description>12 results in 84 ms</Trace.Description>
				</Trace.Line>
				<Trace.Line>
					<Trace.Icon><HugeiconsIcon icon={Sun01Icon} /></Trace.Icon>
					<Trace.Title>Ranked matches</Trace.Title>
					<Trace.Description>Top match score 0.92</Trace.Description>
				</Trace.Line>
			</Trace.Root>
		{/snippet}

		{#snippet RenderQuestionnaire()}
			<Questionnaire.Root>
				<Questionnaire.Progress />
				<Questionnaire.Item name="company-size">
					<Questionnaire.Title>Preferred company size?</Questionnaire.Title>
					<Questionnaire.Description>Helps rank matching postings.</Questionnaire.Description>
					<Questionnaire.Choices>
						<Questionnaire.Choice value="small">
							<Questionnaire.ChoiceDescription>1–50 people</Questionnaire.ChoiceDescription>
						</Questionnaire.Choice>
						<Questionnaire.Choice value="large">
							<Questionnaire.ChoiceDescription>500+ people</Questionnaire.ChoiceDescription>
						</Questionnaire.Choice>
					</Questionnaire.Choices>
					<Questionnaire.Actions>
						<Questionnaire.Skip>Skip</Questionnaire.Skip>
						<Questionnaire.Next>Continue</Questionnaire.Next>
					</Questionnaire.Actions>
				</Questionnaire.Item>
			</Questionnaire.Root>
		{/snippet}
	</main>

	<footer class="mt-16 border-t pt-6">
		<p class="font-mono text-xs text-muted-foreground">
			Dev-only route — 404s in production. Preset b1FQgLzTM · nova · neutral · hugeicons · radius 0.625rem ·
			primary #1447e6 light / #193cb8 dark · IBM Plex Sans and Mono.
		</p>
	</footer>
</div>
