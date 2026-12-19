<script lang="ts">
	import Alert01Icon from "@hugeicons/core-free-icons/Alert01Icon";
	import ArrowRight01Icon from "@hugeicons/core-free-icons/ArrowRight01Icon";
	import Calendar03Icon from "@hugeicons/core-free-icons/Calendar03Icon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import Download01Icon from "@hugeicons/core-free-icons/Download01Icon";
	import File01Icon from "@hugeicons/core-free-icons/File01Icon";
	import FormIcon from "@hugeicons/core-free-icons/FormIcon";
	import InboxIcon from "@hugeicons/core-free-icons/InboxIcon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import LockIcon from "@hugeicons/core-free-icons/LockIcon";
	import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
	import Notification01Icon from "@hugeicons/core-free-icons/Notification01Icon";
	import PencilEdit02Icon from "@hugeicons/core-free-icons/PencilEdit02Icon";
	import Shield01Icon from "@hugeicons/core-free-icons/Shield01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";

	import { Badge } from "#lib/components/ui/badge/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";

	let { screen, scenario, go }: {
		screen: string;
		scenario: string;
		go: (screen: string) => void;
		change: (scenario: string) => void;
	} = $props();

	const templateDefinitions = [
		{
			key: "endorsement",
			name: "Endorsement letter",
			version: "v2.1",
			published: "Feb 12, 2027",
			restricted: false,
			instructions:
				"Ask your program chair to endorse your application. Attach the letter to internal applications when the posting requires it."
		},
		{
			key: "acceptance",
			name: "Acceptance form",
			version: "v1.3",
			published: "Jan 18, 2027",
			restricted: false,
			instructions:
				"The company representative signs this form. Use the signed copy in your initial requirements folder."
		},
		{
			key: "moa",
			name: "Memorandum of Agreement (MOA)",
			version: "v3.0",
			published: "Jan 10, 2027",
			restricted: false,
			instructions:
				"The school and the company sign the MOA. Have it notarized before you submit the initial folder."
		},
		{
			key: "scr",
			name: "Statement of Co-Responsibility (SCR)",
			version: "v2.0",
			published: "Jan 10, 2027",
			restricted: false,
			instructions:
				"You and your parent or guardian sign the SCR. Secure the required attorney seal before submission."
		},
		{
			key: "ledger",
			name: "Apprentice Ledger",
			version: "v1.2",
			published: "Feb 01, 2027",
			restricted: false,
			instructions:
				"Record daily work in the ledger during OJT. Upload it under During OJT in Requirements. The ledger does not credit hours by itself."
		},
		{
			key: "war",
			name: "Weekly Accomplishment Report",
			version: "v4.1",
			published: "Feb 10, 2027",
			restricted: false,
			instructions:
				"Prepare each report from approved time records. Print the form, obtain the supervisor signature, then upload the signed copy."
		},
		{
			key: "pef",
			name: "Performance Evaluation Form",
			version: "v1.0",
			published: "Mar 01, 2027",
			restricted: true,
			instructions:
				"The evaluation opens after you complete the required approved hours. Download it from Requirements when it becomes available."
		}
	] as const;

	const announcements = [
		{
			key: "week7",
			title: "Week 7 submission reminder",
			date: "Feb 25, 2027",
			author: "Ana Cruz",
			audience: "My adviser",
			body: "Submit your signed Weekly Accomplishment Report for Week 7 by Feb 26, 2027. Prepare it from saved time records and upload the signed PDF under Weekly reports.",
			needsAcknowledgment: false
		},
		{
			key: "forms",
			title: "School forms update",
			date: "Feb 22, 2027",
			author: "School registrar",
			audience: "School-wide",
			body: "The endorsement letter and MOA templates have new versions. Download the current copies under Forms and templates before you prepare a new folder. Older submitted versions stay valid.",
			needsAcknowledgment: true
		}
	] as const;

	const requests = [
		{
			key: "placement",
			title: "Placement change",
			description:
				"Ask to cancel, transfer, or place a temporary hold on your current placement. The assigned adviser reviews the request.",
			confidential: false
		},
		{
			key: "account",
			title: "Account correction",
			description:
				"Request a correction to school information or account details that you cannot edit yourself. Admin reviews the request.",
			confidential: false
		},
		{
			key: "confidential",
			title: "Confidential concern",
			description:
				"Report a safety, harassment, or misconduct concern. Access is limited to assigned case staff.",
			confidential: true
		}
	] as const;

	let activeTemplate = $state<(typeof templateDefinitions)[number]>(templateDefinitions[0]);
	let downloadedTemplate = $state<string | null>(null);
	let activeAnnouncement = $state<(typeof announcements)[number]>(announcements[0]);
	let acknowledged = $state(false);
	let activeRequest = $state<(typeof requests)[number]>(requests[0]);
	let explanation = $state("");
	let stage = $state<"form" | "preview" | "submitted">("form");
	let trackingNumber = $state("");
	let requestCount = $state(0);

	const threads = [
		{
			key: "weekly",
			sender: "Ana Cruz",
			subject: "Weekly report",
			time: "Today, 9:42 AM",
			preview: "Please check the Week 7 report before submission.",
			body: "Hi Mika, please check the Week 7 report against your saved time records. Send it back with the signed copy once your supervisor has signed."
		},
		{
			key: "application",
			sender: "Northline Studio",
			subject: "Application",
			time: "Yesterday, 4:05 PM",
			preview: "We received your application for the student placement.",
			body: "Thank you for applying to Northline Studio. Our team received your application and will review it against the current placement slots. You will hear from us after the review."
		}
	] as const;

	const notifications = [
		{
			key: "requirements",
			title: "Requirements need attention",
			time: "Today, 8:15 AM",
			detail: "Your adviser returned a folder item. Review the note and update the flagged file.",
			action: "View requirements",
			screen: "requirements"
		},
		{
			key: "report",
			title: "Weekly report ready",
			time: "Feb 24, 2027",
			detail: "The Week 7 report is ready to review with your approved time records.",
			action: "View weekly report",
			screen: "war"
		}
	] as const;

	let activeThread = $state<(typeof threads)[number]>(threads[0]);

	let replyDraft = $state("");

	let localReplies = $state<{ thread: string; body: string }[]>([]);

	let readState = $state<Record<string, boolean>>({
		requirements: false,
		report: false
	});

	let markedAllRead = $state(false);

	let phone = $state("0917 555 0142");
	let skills = $state("Documentation, time tracking");
	let savedPhone = $state("0917 555 0142");
	let savedSkills = $state("Documentation, time tracking");
	let profileSaved = $state(false);

	let threadReplies = $derived(localReplies.filter((reply) => reply.thread === activeThread.key));
	let unreadCount = $derived(Object.values(readState).filter((read) => !read).length);
	let pefLocked = $derived(scenario !== "completed");

	const saveProfile = () => {
		savedPhone = phone.trim();
		savedSkills = skills.trim();
		profileSaved = true;
	};

	const sendReply = () => {
		localReplies.push({ thread: activeThread.key, body: replyDraft.trim() });
		replyDraft = "";
	};

	const markAllRead = () => {
		for (const notification of notifications) {
			readState[notification.key] = true;
		}

		markedAllRead = true;
	};
</script>

{#if screen === "templates"}
	<div class="space-y-5">
		<p class="flex items-center gap-2 text-sm text-muted-foreground">
			<HugeiconsIcon icon={FormIcon} class="size-4 shrink-0" aria-hidden="true" />
			Current school forms and instructions. Downloads are prepared locally in this prototype.
		</p>

		<div class="grid items-start gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
			<section class="rounded-xl border bg-card p-6">
				<h2 class="text-xl font-semibold">Forms and templates</h2>
				<p class="mt-1 text-sm text-muted-foreground">
					Select a form to read its instructions and version.
				</p>

				<div class="mt-5 space-y-1 border-t border-border pt-3">
					{#each templateDefinitions as template (template.key)}
						<Button
							type="button"
							variant="ghost"
							aria-pressed={activeTemplate.key === template.key}
							class="h-auto w-full justify-start rounded-lg px-3 py-3 text-left {activeTemplate.key === template.key
								? 'bg-muted'
								: ''}"
							onclick={() => {
								activeTemplate = template;
								downloadedTemplate = null;
							}}
						>
							<span class="flex w-full items-start justify-between gap-3">
								<span class="min-w-0">
									<span class="block text-sm font-medium">{template.name}</span>
									<span class="mt-0.5 block text-xs text-muted-foreground">
										{template.version} · Published {template.published}
									</span>
								</span>
								{#if template.key === "pef" && pefLocked}
									<HugeiconsIcon
										icon={LockIcon}
										class="mt-0.5 size-4 shrink-0 text-muted-foreground"
										aria-hidden="true"
									/>
								{:else}
									<HugeiconsIcon
										icon={ArrowRight01Icon}
										class="mt-0.5 size-4 shrink-0 text-muted-foreground"
										aria-hidden="true"
									/>
								{/if}
							</span>
						</Button>
					{/each}
				</div>
			</section>

			<section class="rounded-xl border bg-card p-6">
				<div class="flex flex-wrap items-start justify-between gap-3">
					<div class="min-w-0">
						<p class="flex items-center gap-2 text-xs text-muted-foreground">
							<HugeiconsIcon icon={File01Icon} class="size-4" aria-hidden="true" />
							School template
						</p>
						<h2 class="mt-2 text-xl font-semibold">{activeTemplate.name}</h2>
						<p class="mt-1 text-sm text-muted-foreground">
							{activeTemplate.version} · Published {activeTemplate.published}
						</p>
					</div>
					<Badge variant={activeTemplate.key === "pef" && pefLocked ? "secondary" : "outline"}>
						{activeTemplate.key === "pef" && pefLocked ? "Locked" : "Current version"}
					</Badge>
				</div>

				<div class="my-5 border-t border-border"></div>

				<h3 class="text-sm font-semibold">Instructions</h3>
				<p class="mt-2 text-sm text-muted-foreground">{activeTemplate.instructions}</p>

				<div class="my-5 border-t border-border"></div>

				{#if activeTemplate.key === "pef" && pefLocked}
					<div class="flex gap-3 rounded-lg border border-border bg-muted/40 p-4">
						<HugeiconsIcon
							icon={LockIcon}
							class="mt-0.5 size-5 shrink-0 text-muted-foreground"
							aria-hidden="true"
						/>
						<div class="text-sm">
							<p class="font-medium">Available after completion</p>
							<p class="mt-1 text-muted-foreground">
								The form unlocks when the required approved hours are complete. Return to
								Requirements when your placement is completed.
							</p>
						</div>
					</div>
				{:else}
					<div class="flex flex-wrap items-center gap-3">
						<Button
							type="button"
							onclick={() => {
								downloadedTemplate = activeTemplate.key;
							}}
						>
							<HugeiconsIcon icon={Download01Icon} aria-hidden="true" />
							Download template
						</Button>
						<span class="text-sm text-muted-foreground">
							PDF · {activeTemplate.version}
						</span>
					</div>
					{#if downloadedTemplate === activeTemplate.key}
						<p
							class="mt-4 flex items-start gap-2 text-sm text-muted-foreground"
							role="status"
						>
							<HugeiconsIcon
								icon={CheckmarkCircle01Icon}
								class="mt-0.5 size-4 shrink-0"
								aria-hidden="true"
							/>
							Demo download prepared for {activeTemplate.name} ({activeTemplate.version}). No
							file is stored.
						</p>
					{/if}
				{/if}
			</section>
		</div>
	</div>
{:else if screen === "announcements"}
	<div class="space-y-5">
		<p class="flex items-center gap-2 text-sm text-muted-foreground">
			<HugeiconsIcon icon={Calendar03Icon} class="size-4 shrink-0" aria-hidden="true" />
			School and adviser notices. Acknowledgment is separate from reading a notice.
		</p>

		<div class="grid items-start gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
			<section class="rounded-xl border bg-card p-6">
				<h2 class="text-xl font-semibold">Announcements</h2>
				<p class="mt-1 text-sm text-muted-foreground">Select a notice to read the full text.</p>

				<div class="mt-5 space-y-1 border-t border-border pt-3">
					{#each announcements as announcement (announcement.key)}
						<Button
							type="button"
							variant="ghost"
							aria-pressed={activeAnnouncement.key === announcement.key}
							class="h-auto w-full justify-start rounded-lg px-3 py-3 text-left {activeAnnouncement.key ===
							announcement.key
								? 'bg-muted'
								: ''}"
							onclick={() => {
								activeAnnouncement = announcement;
							}}
						>
							<span class="flex w-full items-start justify-between gap-3">
								<span class="min-w-0">
									<span class="block text-sm font-medium">{announcement.title}</span>
									<span class="mt-0.5 block text-xs text-muted-foreground">
										{announcement.date} · {announcement.author}
									</span>
								</span>
								{#if announcement.key === "forms" && acknowledged}
									<HugeiconsIcon
										icon={CheckmarkCircle01Icon}
										class="mt-0.5 size-4 shrink-0"
										aria-hidden="true"
									/>
								{:else}
									<HugeiconsIcon
										icon={ArrowRight01Icon}
										class="mt-0.5 size-4 shrink-0 text-muted-foreground"
										aria-hidden="true"
									/>
								{/if}
							</span>
						</Button>
					{/each}
				</div>
			</section>

			<section class="rounded-xl border bg-card p-6">
				<div class="flex flex-wrap items-start justify-between gap-3">
					<div class="min-w-0">
						<p class="text-xs text-muted-foreground">{activeAnnouncement.audience}</p>
						<h2 class="mt-2 text-xl font-semibold">{activeAnnouncement.title}</h2>
						<p class="mt-1 text-sm text-muted-foreground">
							{activeAnnouncement.date} · {activeAnnouncement.author}
						</p>
					</div>
					{#if activeAnnouncement.needsAcknowledgment}
						<Badge variant={acknowledged ? "outline" : "secondary"}>
							{acknowledged ? "Acknowledged" : "Acknowledgment requested"}
						</Badge>
					{/if}
				</div>

				<div class="my-5 border-t border-border"></div>

				<p class="text-sm leading-relaxed">{activeAnnouncement.body}</p>

				{#if activeAnnouncement.needsAcknowledgment}
					<div class="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-5">
						{#if acknowledged}
							<p class="flex items-start gap-2 text-sm" role="status">
								<HugeiconsIcon
									icon={CheckmarkCircle01Icon}
									class="mt-0.5 size-4 shrink-0"
									aria-hidden="true"
								/>
								You acknowledged this notice in this prototype.
							</p>
						{:else}
							<Button
								type="button"
								onclick={() => {
									acknowledged = true;
								}}
							>
								<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
								Acknowledge notice
							</Button>
							<span class="text-sm text-muted-foreground">
								Kept separate from read state and attendance.
							</span>
						{/if}
					</div>
				{/if}
			</section>
		</div>
	</div>
{:else if screen === "help"}
	<div class="space-y-5">
		<p class="flex items-center gap-2 text-sm text-muted-foreground">
			<HugeiconsIcon icon={Shield01Icon} class="size-4 shrink-0" aria-hidden="true" />
			Requests use a local preview. Nothing you type is saved or sent.
		</p>

		<div class="grid items-start gap-5 lg:grid-cols-[minmax(0,320px)_minmax(0,1fr)]">
			<section class="rounded-xl border bg-card p-6">
				<h2 class="text-xl font-semibold">Help and requests</h2>
				<p class="mt-1 text-sm text-muted-foreground">Choose the type of request.</p>

				<div class="mt-5 space-y-1 border-t border-border pt-3">
					{#each requests as request (request.key)}
						<Button
							type="button"
							variant="ghost"
							aria-pressed={activeRequest.key === request.key}
							class="h-auto w-full justify-start rounded-lg px-3 py-3 text-left {activeRequest.key ===
							request.key
								? 'bg-muted'
								: ''}"
							onclick={() => {
								activeRequest = request;
								explanation = "";
								stage = "form";
							}}
						>
							<span class="flex w-full items-start justify-between gap-3">
								<span class="min-w-0 text-sm font-medium">{request.title}</span>
								<HugeiconsIcon
									icon={request.confidential ? Shield01Icon : ArrowRight01Icon}
									class="mt-0.5 size-4 shrink-0 text-muted-foreground"
									aria-hidden="true"
								/>
							</span>
						</Button>
					{/each}
				</div>
			</section>

			<section class="rounded-xl border bg-card p-6">
				{#if stage === "form"}
					<h2 class="text-xl font-semibold">{activeRequest.title}</h2>
					<p class="mt-2 text-sm text-muted-foreground">{activeRequest.description}</p>

					<div class="my-5 border-t border-border"></div>

					{#if activeRequest.confidential}
						<div class="flex gap-3 rounded-lg border border-border bg-muted/40 p-4">
							<HugeiconsIcon
								icon={Shield01Icon}
								class="mt-0.5 size-5 shrink-0"
								aria-hidden="true"
							/>
							<div class="text-sm">
								<p class="font-medium">Limited access</p>
								<p class="mt-1 text-muted-foreground">
									Only assigned case staff can read a concern. We do not promise absolute
									confidentiality. This prototype does not store what you type.
								</p>
							</div>
						</div>

						<div class="mt-3 flex gap-3 rounded-lg border border-border p-4">
							<HugeiconsIcon
								icon={Alert01Icon}
								class="mt-0.5 size-5 shrink-0"
								aria-hidden="true"
							/>
							<div class="text-sm">
								<p class="font-medium">Urgent assistance</p>
								<p class="mt-1 text-muted-foreground">
									If you are in immediate danger, contact campus security or emergency
									services now. Reports may not be read right away.
								</p>
							</div>
						</div>
					{/if}

					<div class="mt-6 space-y-2">
						<label for="request-explanation" class="text-sm font-medium">Explanation</label>
						<Textarea
							id="request-explanation"
							bind:value={explanation}
							placeholder={activeRequest.confidential
								? "Describe your concern. Do not include details you cannot share."
								: "Explain what needs to change and why."}
							rows={5}
						/>
						<p class="text-sm text-muted-foreground">Required before you preview a submission.</p>
					</div>

					<div class="mt-6 flex flex-wrap items-center gap-3">
						<Button
							type="button"
							disabled={explanation.trim().length === 0}
							onclick={() => {
								stage = "preview";
							}}
						>
							<HugeiconsIcon icon={File01Icon} aria-hidden="true" />
							Preview submission
						</Button>
					</div>
				{:else if stage === "preview"}
					<h2 class="text-xl font-semibold">Preview submission</h2>
					<p class="mt-2 text-sm text-muted-foreground">
						Check the summary before you submit this request.
					</p>

					<div class="my-5 border-t border-border"></div>

					<dl class="space-y-4 text-sm">
						<div class="flex flex-wrap justify-between gap-2 border-b border-border pb-3">
							<dt class="text-muted-foreground">Request type</dt>
							<dd class="font-medium">{activeRequest.title}</dd>
						</div>
						<div class="flex flex-wrap justify-between gap-2 border-b border-border pb-3">
							<dt class="text-muted-foreground">Tracking number</dt>
							<dd class="font-medium">REQ-2027-{String(142 + requestCount)}</dd>
						</div>
						<div>
							<dt class="text-muted-foreground">Explanation</dt>
							<dd class="mt-1 whitespace-pre-wrap">
								{activeRequest.confidential
									? "Withheld from this preview. Sensitive details are not stored in this prototype."
									: explanation}
							</dd>
						</div>
					</dl>

					{#if activeRequest.confidential}
						<p class="mt-5 flex items-start gap-2 text-sm text-muted-foreground">
							<HugeiconsIcon
								icon={InformationCircleIcon}
								class="mt-0.5 size-4 shrink-0"
								aria-hidden="true"
							/>
							Access stays limited to assigned case staff. If you are in immediate danger,
							contact campus security or emergency services now.
						</p>
					{/if}

					<div class="mt-6 flex flex-wrap gap-3">
						<Button
							type="button"
							variant="outline"
							onclick={() => {
								stage = "form";
							}}
						>
							Back to edit
						</Button>
						<Button
							type="button"
							onclick={() => {
								trackingNumber = `REQ-2027-${String(142 + requestCount)}`;
								requestCount += 1;
								stage = "submitted";
							}}
						>
							Submit request
						</Button>
					</div>
				{:else}
					<div class="flex items-start gap-3">
						<HugeiconsIcon
							icon={CheckmarkCircle01Icon}
							class="mt-0.5 size-6 shrink-0"
							aria-hidden="true"
						/>
						<div>
							<h2 class="text-xl font-semibold">Request submitted in this prototype</h2>
							<p class="mt-2 text-sm text-muted-foreground">
								{activeRequest.title} · {trackingNumber}
							</p>
						</div>
					</div>

					<div class="my-5 border-t border-border"></div>

					<p class="text-sm text-muted-foreground">
						Use the tracking number with the responsible office. Nothing was stored or sent by
						this prototype.
					</p>

					<div class="mt-6">
						<Button
							type="button"
							variant="outline"
							onclick={() => {
								explanation = "";
								stage = "form";
							}}
						>
							New request
						</Button>
					</div>
				{/if}
			</section>
		</div>
	</div>
{:else if screen === "profile"}
	<div class="grid items-start gap-5 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
		<section class="rounded-xl border bg-card p-6">
			<h2 class="text-xl font-semibold">My profile</h2>
			<div class="mt-5 flex items-center gap-4">
				<div
					class="flex size-12 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold"
					aria-hidden="true"
				>
					MR
				</div>
				<div class="min-w-0">
					<p class="text-base font-medium">Mika Reyes</p>
					<p class="mt-0.5 text-sm text-muted-foreground">Student</p>
				</div>
			</div>

			<dl class="mt-5 space-y-4 border-t border-border pt-5 text-sm">
				<div>
					<dt class="text-muted-foreground">Program</dt>
					<dd class="mt-1 font-medium">BS Information Technology</dd>
				</div>
				<div>
					<dt class="text-muted-foreground">Year and section</dt>
					<dd class="mt-1 font-medium">4A</dd>
				</div>
				<div>
					<dt class="text-muted-foreground">Adviser</dt>
					<dd class="mt-1 font-medium">Ana Cruz</dd>
				</div>
			</dl>

			<p class="mt-5 flex items-start gap-2 text-xs text-muted-foreground">
				<HugeiconsIcon icon={LockIcon} class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
				Academic details are read-only in this prototype.
			</p>
		</section>

		<section class="rounded-xl border bg-card p-6">
			<div class="flex items-start gap-3">
				<HugeiconsIcon
					icon={PencilEdit02Icon}
					class="mt-0.5 size-5 shrink-0 text-muted-foreground"
					aria-hidden="true"
				/>
				<div>
					<h2 class="text-xl font-semibold">Contact and skills</h2>
					<p class="mt-1 text-sm text-muted-foreground">
						Edit these fields locally. Nothing is sent or stored.
					</p>
				</div>
			</div>

			<div class="my-5 border-t border-border"></div>

			<div class="space-y-2">
				<label for="profile-phone" class="text-sm font-medium">Phone number</label>
				<Input
					id="profile-phone"
					bind:value={phone}
					oninput={() => {
						profileSaved = false;
					}}
				/>
			</div>

			<div class="mt-5 space-y-2">
				<label for="profile-skills" class="text-sm font-medium">Skills</label>
				<Textarea
					id="profile-skills"
					bind:value={skills}
					oninput={() => {
						profileSaved = false;
					}}
					rows={3}
				/>
				<p class="text-sm text-muted-foreground">Separate skills with commas.</p>
			</div>

			<div class="mt-6 flex flex-wrap items-center gap-3 border-t border-border pt-5">
				<Button type="button" onclick={saveProfile}>Save changes</Button>
				{#if profileSaved}
					<p
						class="flex items-start gap-2 text-sm text-muted-foreground"
						role="status"
					>
						<HugeiconsIcon
							icon={CheckmarkCircle01Icon}
							class="mt-0.5 size-4 shrink-0"
							aria-hidden="true"
						/>
						Saved locally: phone {savedPhone || "not set"}. Skills: {savedSkills || "not set"}.
					</p>
				{/if}
			</div>
		</section>
	</div>
{:else if screen === "inbox"}
	<div class="grid items-start gap-5 lg:grid-cols-[minmax(0,340px)_minmax(0,1fr)]">
		<section class="rounded-xl border bg-card p-6">
			<div class="flex items-center gap-2">
				<HugeiconsIcon icon={InboxIcon} class="size-5 text-muted-foreground" aria-hidden="true" />
				<h2 class="text-xl font-semibold">Threads</h2>
			</div>
			<p class="mt-1 text-sm text-muted-foreground">Select a message to read and reply locally.</p>

			<div class="mt-5 space-y-1 border-t border-border pt-3">
				{#each threads as thread (thread.key)}
					<Button
						type="button"
						variant="ghost"
						aria-pressed={activeThread.key === thread.key}
						class="h-auto w-full justify-start rounded-lg px-3 py-3 text-left {activeThread.key ===
							thread.key
							? 'bg-muted'
							: ''}"
						onclick={() => {
							activeThread = thread;
							replyDraft = "";
						}}
					>
						<span class="flex w-full items-start justify-between gap-3">
							<span class="min-w-0">
								<span class="block text-sm font-medium">{thread.sender}</span>
								<span class="mt-0.5 block text-xs text-muted-foreground">
									{thread.time}
								</span>
								<span class="mt-1 block text-sm">{thread.subject}</span>
								<span class="mt-1 block text-xs text-muted-foreground">
									{thread.preview}
								</span>
							</span>
							<HugeiconsIcon
								icon={ArrowRight01Icon}
								class="mt-0.5 size-4 shrink-0 text-muted-foreground"
								aria-hidden="true"
							/>
						</span>
					</Button>
				{/each}
			</div>
		</section>

		<section class="rounded-xl border bg-card p-6">
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div class="min-w-0">
					<p class="flex items-center gap-2 text-xs text-muted-foreground">
						<HugeiconsIcon icon={Mail01Icon} class="size-4" aria-hidden="true" />
						{activeThread.sender} · {activeThread.time}
					</p>
					<h2 class="mt-2 text-xl font-semibold">{activeThread.subject}</h2>
				</div>
				<Badge variant="outline">Local preview</Badge>
			</div>

			<div class="my-5 border-t border-border"></div>

			<p class="text-sm leading-relaxed">{activeThread.body}</p>

			{#if threadReplies.length > 0}
				<div class="mt-5 space-y-3 border-t border-border pt-5">
					{#each threadReplies as reply, index (index)}
						<div class="rounded-lg border bg-muted/40 p-4">
							<p class="text-xs font-medium">You · local reply</p>
							<p class="mt-2 text-sm whitespace-pre-wrap">{reply.body}</p>
						</div>
					{/each}
				</div>
			{/if}

			<div class="mt-6 space-y-2 border-t border-border pt-5">
				<label for="inbox-reply" class="text-sm font-medium">
					Reply to {activeThread.sender}
				</label>
				<Textarea
					id="inbox-reply"
					bind:value={replyDraft}
					placeholder="Write a local reply. Nothing is sent."
					rows={3}
				/>
				<div class="flex flex-wrap items-center gap-3">
					<Button
						type="button"
						disabled={replyDraft.trim().length === 0}
						onclick={sendReply}
					>
						<HugeiconsIcon icon={ArrowRight01Icon} aria-hidden="true" />
						Send reply
					</Button>
					<span class="text-sm text-muted-foreground">Replies stay in this prototype.</span>
				</div>
			</div>
		</section>
	</div>
{:else if screen === "notifications"}
	<div class="space-y-5">
		<p class="flex items-center gap-2 text-sm text-muted-foreground">
			<HugeiconsIcon icon={Notification01Icon} class="size-4 shrink-0" aria-hidden="true" />
			Read state is local to this prototype. Opening an item also marks it as read.
		</p>

		<section class="rounded-xl border bg-card p-6">
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div>
					<h2 class="text-xl font-semibold">Recent activity</h2>
					<p class="mt-1 text-sm text-muted-foreground">
						{unreadCount} unread of {notifications.length} notifications
					</p>
				</div>
				<Button
					type="button"
					variant="outline"
					disabled={unreadCount === 0}
					onclick={markAllRead}
				>
					<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
					Mark all read
				</Button>
			</div>

			{#if markedAllRead && unreadCount === 0}
				<p
					class="mt-4 flex items-start gap-2 text-sm text-muted-foreground"
					role="status"
				>
					<HugeiconsIcon
						icon={CheckmarkCircle01Icon}
						class="mt-0.5 size-4 shrink-0"
						aria-hidden="true"
					/>
					All notifications are marked as read in this prototype.
				</p>
			{/if}

			<div class="mt-5 space-y-3 border-t border-border pt-5">
				{#each notifications as notification (notification.key)}
					<div class="rounded-lg border p-4">
						<div class="flex flex-wrap items-start justify-between gap-3">
							<div class="flex min-w-0 items-start gap-3">
								<HugeiconsIcon
									icon={notification.key === "requirements" ? Alert01Icon : File01Icon}
									class="mt-0.5 size-5 shrink-0 text-muted-foreground"
									aria-hidden="true"
								/>
								<div class="min-w-0">
									<p class="text-sm font-medium">{notification.title}</p>
									<p class="mt-1 text-xs text-muted-foreground">{notification.time}</p>
								</div>
							</div>
								<Badge variant={readState[notification.key] ? "outline" : "secondary"}>
									{readState[notification.key] ? "Read" : "Unread"}
								</Badge>
							</div>

							<p class="mt-3 text-sm text-muted-foreground">{notification.detail}</p>

							<div class="mt-4 flex flex-wrap gap-2">
								<Button
									type="button"
									onclick={() => {
										readState[notification.key] = true;
										go(notification.screen);
									}}
								>
									<HugeiconsIcon icon={ArrowRight01Icon} aria-hidden="true" />
									{notification.action}
								</Button>
								{#if !readState[notification.key]}
									<Button
										type="button"
										variant="ghost"
										onclick={() => {
											readState[notification.key] = true;
										}}
									>
										Mark as read
									</Button>
									{/if}
								</div>
							</div>
						{/each}
					</div>
			</section>
	</div>
{/if}
