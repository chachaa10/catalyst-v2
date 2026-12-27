<script lang="ts">
	import { enhance } from "$app/forms";
	import type { SubmitFunction } from "$app/forms";
	import { resolve } from "$app/paths";
	import Building02Icon from "@hugeicons/core-free-icons/Building02Icon";
	import { toast } from "svelte-sonner";

	import ConfirmAction from "#lib/admin/components/confirm-action.svelte";
	import {
		Alert,
		AlertDescription,
		AlertTitle,
	} from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import {
		Card,
		CardContent,
		CardHeader,
	} from "#lib/components/ui/card/index.js";
	import {
		optionLabel,
		postingCapabilities,
		postingNextAction,
		postingStatusText,
		postingTakedownDisplayed,
	} from "#lib/features/company/postings/presentation.ts";
	import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import PublicationDraft from "#lib/features/company/postings/publication-draft.svelte";
  import PublicationPreview from "#lib/features/company/postings/publication-preview.svelte";
  import PostingFields from "#lib/features/company/postings/posting-fields.svelte";
	import { actionToast } from "#lib/feedback/action-toast.ts";
	import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";
	import { settle } from "#lib/settle.ts";

	import type { PageProps } from "./$types";

	let { data, form }: PageProps = $props();
	let pendingAction = $state("");
	let toasted = $state("");
  const posting = $derived(data.posting);
  let previewing = $state(false);
  let editingSincePreview = $state(false);
  const privateDraft = $derived(posting.status === "draft" && posting.publishedAt === null && posting.takedownStatus === null);
  const scheduled = $derived(posting.publication?.scheduledAt ?? null);

  const publicationTime = new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Manila",
  });

  const intakeCutoff = $derived(posting.intakeCutoff ? publicationTime.format(new Date(posting.intakeCutoff)) : null);
  const canManageIntake = $derived((posting.status === "published" || posting.status === "closed") && (posting.takedownStatus === null || posting.takedownStatus === "cleared"));

  const canCorrect = $derived(Boolean(posting.publishedAt) &&
    (posting.status === "published" || posting.status === "closed" ||
      posting.takedownStatus === "taken_down" || posting.takedownStatus === "returned"));

	const capabilities = $derived(postingCapabilities(posting));
	const statusLabel = $derived(postingStatusText(posting.status));

	const takedownLabel = $derived(
		optionLabel(data.statuses, posting.takedownStatus, "")
	);

	const categoryLabel = $derived(
		optionLabel(data.categories, posting.takedownCategory)
	);

	const nextAction = $derived(postingNextAction(posting.takedownStatus));

	$effect(() => {
		if (
			form?.ok &&
			"message" in form &&
			form.message &&
			form.message.length > 0 &&
			!("changes" in form) &&
			toasted !== form.message
		) {
			toasted = form.message;
			toast.success(form.message);
		}
	});

	const enhanceAction: (name: string) => SubmitFunction =
		(name) =>
		() => {
			pendingAction = name;

			return async ({ update }) => {
				const outcome = await settle(() => update({ reset: false }));
				pendingAction = "";

				if (!outcome.ok) {
					toast.error("The posting action could not be completed.");
				}
			};
		};

    $effect(() => {
      if (data.flash) {actionToast(data.flash);}
    });
  </script>

<svelte:head>
	<title>{posting.title} · Catalyst</title>
</svelte:head>

<RoleHomeShell account={data.account} icon={Building02Icon}>
	<div class="flex flex-col gap-4">
		<div class="flex flex-wrap items-center justify-between gap-3">
			<div>
				<h1 class="text-2xl leading-8 font-semibold">{posting.title || "Untitled internship"}</h1>
				<p class="text-sm text-muted-foreground">
					{scheduled ? "Scheduled" : statusLabel}{posting.location ? ` · ${posting.location}` : ""}{posting.programCode ? ` · ${posting.programCode}` : ""}
				</p>
			</div>
			<Button href={resolve("company-representative/postings")} variant="outline">
				All postings
			</Button>
		</div>

		{#if form && "changes" in form && Array.isArray(form.changes)}
			<Alert>
				<AlertTitle>
					{form.changes.length > 0 ? "Posting updated" : "No fields changed"}
				</AlertTitle>
				<AlertDescription>
					{#if form.changes.length > 0}
						<p>
							Fields changed: {form.changes
								.map((change) => change.label)
								.join(", ")}.
						</p>
						<dl class="mt-2 grid gap-1">
							{#each form.changes as change (change.label)}
								<div>
									<dt class="font-medium">{change.label}</dt>
									<dd>{change.before || "Not set"} → {change.after || "Not set"}</dd>
								</div>
							{/each}
						</dl>
					{:else}
						<p>{form.message}</p>
					{/if}
				</AlertDescription>
			</Alert>
		{:else if form && "error" in form && form.error}
			<Alert variant="destructive">
				<AlertTitle>Action not completed</AlertTitle>
				<AlertDescription>
					<p>{form.error}</p>
					{#if "fieldErrors" in form && form.fieldErrors}
						<ul class="mt-2 list-disc pl-5">
							{#each Object.entries(form.fieldErrors) as [field, text] (field)}
								<li>{text}</li>
							{/each}
						</ul>
					{/if}
				</AlertDescription>
			</Alert>
		{/if}

		{#if postingTakedownDisplayed(posting.takedownStatus)}
			<Alert variant="destructive">
				<AlertTitle>Posting takedown: {takedownLabel}</AlertTitle>
				<AlertDescription>
					<p>Category: {categoryLabel}</p>
					{#if posting.takedownExplanation !== null}
						<p>Explanation: {posting.takedownExplanation}</p>
					{/if}
					{#if posting.takedownReviewNote !== null}
						<p>Auditor note: {posting.takedownReviewNote}</p>
					{/if}
					<p>Next step: {nextAction}</p>
				</AlertDescription>
			</Alert>
		{/if}

    {#if form && "inline" in form && form.inline}
      <p class="text-sm" role="status">{form.inline}</p>
    {/if}
    {#if posting.publication?.failure}
      <Alert variant="destructive">
        <AlertTitle>Scheduled publication failed</AlertTitle>
        <AlertDescription>{posting.publication.failure} Review the draft and publish it manually.</AlertDescription>
      </Alert>
    {/if}

    {#if privateDraft}
      {#if scheduled}
        <Card>
          <CardHeader><h2 class="text-lg font-semibold">Scheduled publication</h2></CardHeader>
          <CardContent class="grid gap-3">
            <p>{publicationTime.format(new Date(scheduled))} Philippine time</p>
            <form method="POST" action="?/cancelSchedule" use:enhance={enhanceAction("cancel")}>
              <Button type="submit" variant="outline" disabled={pendingAction !== ""} aria-busy={pendingAction === "cancel"}>
                {pendingAction === "cancel" ? "Cancelling…" : "Cancel scheduled publication"}
              </Button>
            </form>
          </CardContent>
        </Card>
      {:else}
        <Card>
          <CardHeader><h2 class="text-lg font-semibold">Private draft</h2></CardHeader>
          <CardContent>
            <PublicationDraft
              applicationRequirements={data.publicationOptions.applicationRequirements}
              {posting}
              locations={data.publicationOptions.locations}
              skills={data.publicationOptions.skills}
              programs={data.publicationOptions.programs}
              preview={() => { previewing = true; editingSincePreview = false; }}
              onEdit={() => { previewing = false; editingSincePreview = true; }}
            />
          </CardContent>
        </Card>
      {/if}

      {#if posting.publication && (previewing || scheduled || (!editingSincePreview && form && "preview" in form && form.preview))}
        <Card>
          <CardHeader><h2 class="text-lg font-semibold">Student preview</h2></CardHeader>
          <CardContent class="grid gap-4">
            <PublicationPreview {posting} programs={data.publicationOptions.programs} />
            {#if !scheduled}
              <div class="flex flex-wrap items-end gap-4">
                <form method="POST" action="?/publish" use:enhance={enhanceAction("publish")}>
                  <Button type="submit" disabled={pendingAction !== ""} aria-busy={pendingAction === "publish"}>
                    {pendingAction === "publish" ? "Publishing…" : "Publish posting"}
                  </Button>
                </form>
                {#if !posting.publication.failure}
                  <form class="flex flex-wrap items-end gap-2" method="POST" action="?/schedule" use:enhance={enhanceAction("schedule")}>
                    <div class="grid gap-2">
                      <Label for="publication-time">Publication date and time (Philippine time)</Label>
                      <Input id="publication-time" type="datetime-local" name="scheduledFor" required />
                    </div>
                    <Button type="submit" variant="outline" disabled={pendingAction !== ""} aria-busy={pendingAction === "schedule"}>
                      {pendingAction === "schedule" ? "Scheduling…" : "Schedule publication"}
                    </Button>
                  </form>
                {/if}
              </div>
            {/if}
          </CardContent>
        </Card>
      {/if}
      {#if !scheduled}
        <div>
          <ConfirmAction
            action="?/deleteDraft"
            label="Delete draft"
            title="Delete this private draft?"
            description="This deletes the draft and its saved terms."
            submitLabel="Delete draft"
            variant="destructive"
          />
        </div>
      {/if}
    {:else}
      {#if posting.publication}
        <Card>
          <CardHeader><h2 class="text-lg font-semibold">Posting terms</h2></CardHeader>
          <CardContent>
            <PublicationPreview {posting} programs={data.publicationOptions.programs} />
          </CardContent>
        </Card>
      {/if}
      {#if canCorrect && (posting.publication || !capabilities.canRequestReview)}
        <Card>
          <CardHeader><h2 class="text-lg font-semibold">Correct the posting</h2></CardHeader>
          <CardContent>
            <form class="grid gap-4" method="POST" action="?/correct" use:enhance={enhanceAction("correct")}>
              <div class="grid gap-2">
                <Label for="correction-description">Description</Label>
                <Textarea id="correction-description" name="description" required minlength={20} maxlength={4000} rows={4} value={posting.description} />
              </div>
              <div class="grid gap-2">
                <Label for="correction-deadline">Application deadline</Label>
                <Input id="correction-deadline" name="deadline" type="date" min={posting.applicationDeadline.slice(0, 10)} value={posting.applicationDeadline.slice(0, 10)} required />
              </div>
              <div>
                <Button type="submit" disabled={pendingAction !== ""} aria-busy={pendingAction === "correct"}>
                  {pendingAction === "correct" ? "Saving corrections…" : "Save corrections"}
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      {/if}
      <form method="POST" action="?/duplicate" use:enhance={enhanceAction("duplicate")}>
        <Button type="submit" variant="outline" disabled={pendingAction !== ""} aria-busy={pendingAction === "duplicate"}>
          {pendingAction === "duplicate" ? "Duplicating…" : "Duplicate as private draft"}
        </Button>
      </form>
    {/if}

		{#if !privateDraft && !posting.publication && capabilities.canEdit && capabilities.canRequestReview}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">Correct posting details</h2>
				</CardHeader>
				<CardContent>
					<form
						class="grid gap-4"
						method="POST"
						action="?/save"
						use:enhance={enhanceAction("save")}
					>
						<PostingFields programs={data.programs} values={data.values} />
						<div class="flex flex-wrap gap-2">
							<Button
								type="submit"
								disabled={pendingAction !== ""}
								aria-busy={pendingAction === "save"}
							>
								{pendingAction === "save" ? "Saving changes…" : "Save changes"}
							</Button>
						</div>
					</form>
				</CardContent>
			</Card>
		{/if}

		{#if capabilities.canRequestReview}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">Request Auditor review</h2>
				</CardHeader>
				<CardContent>
					<form
						class="grid gap-3"
						method="POST"
						action="?/requestReview"
						use:enhance={enhanceAction("review")}
					>
						<p class="text-sm text-muted-foreground">
							The posting stays hidden until the Company Auditor approves the correction and you publish it.
						</p>
						<div>
							<Button
								type="submit"
								disabled={pendingAction !== ""}
								aria-busy={pendingAction === "review"}
							>
								{pendingAction === "review" ? "Requesting review…" : "Request Auditor review"}
							</Button>
						</div>
					</form>
				</CardContent>
			</Card>
		{/if}

		{#if capabilities.canPublish && !privateDraft}
			<Card>
				<CardHeader>
					<h2 class="text-lg leading-6 font-semibold">
						{posting.takedownStatus === "approved"
							? "Republish posting"
							: "Publish posting"}
					</h2>
				</CardHeader>
				<CardContent>
					<form
						class="grid gap-3"
						method="POST"
						action="?/publish"
						use:enhance={enhanceAction("publish")}
					>
						<p class="text-sm text-muted-foreground">
							{posting.takedownStatus === "approved"
								? "Publishing makes the reviewed posting visible to students again."
								: "Ordinary drafts publish directly. Eligibility is rechecked at publication."}
						</p>
						<div>
							<Button
								type="submit"
								disabled={pendingAction !== ""}
								aria-busy={pendingAction === "publish"}
							>
								{pendingAction === "publish"
									? "Publishing…"
									: posting.takedownStatus === "approved"
										? "Publish corrected posting"
										: "Publish posting"}
							</Button>
						</div>
					</form>
				</CardContent>
			</Card>
		{/if}

		{#if posting.status === "closed"}
			<Card>
				<CardHeader>
					<h2 class="text-lg font-semibold">Archive posting</h2>
				</CardHeader>
				<CardContent class="grid gap-3">
					{#if data.remainingApplications === 0}
						<p class="text-sm text-muted-foreground">
							Every remaining application is resolved. Archiving keeps placement and audit history.
						</p>
						<div>
							<ConfirmAction
								action="?/archive"
								label="Archive posting"
								title="Archive this closed posting?"
								description="The posting leaves active lists. Placements and audit history stay."
								submitLabel="Archive posting"
								reasonLabel="Archive reason (optional)"
							/>
						</div>
					{:else}
						<Alert>
							<AlertTitle>Resolve remaining applications first</AlertTitle>
							<AlertDescription>
								{data.remainingApplications === null
									? "Resolve every remaining application individually before archiving."
									: `${data.remainingApplications} application${data.remainingApplications === 1 ? "" : "s"} still need an individual decision before archiving.`}
							</AlertDescription>
						</Alert>
						<div>
							<Button href={resolve("company-representative/applications") + `?postingId=${encodeURIComponent(posting.id)}`} variant="outline">
								Review applications
							</Button>
						</div>
					{/if}
				</CardContent>
			</Card>
		{/if}

    {#if canManageIntake}
      <Card>
        <CardHeader>
          <h2 class="text-lg font-semibold">Application intake</h2>
        </CardHeader>
        <CardContent class="grid gap-4">
          {#if intakeCutoff}
            <p class="text-sm text-muted-foreground">Deadline cutoff {intakeCutoff} Philippine time.</p>
          {/if}
          {#if form && "intakeMessage" in form && form.intakeMessage}
            <p role="status" class="text-sm">{form.intakeMessage}</p>
          {/if}
          {#if posting.publication?.branches.length}
            <ul class="divide-y divide-border">
              {#each posting.publication.branches as branch (branch.id)}
                {@const closed = posting.status === "closed" || branch.closedAt || data.deadlineElapsed || (branch.cutoff && Date.parse(branch.cutoff) <= data.checkedAt)}
                <li class="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p class="text-sm font-medium">{branch.address}</p>
                    <p class="text-sm text-muted-foreground">
                      Target {branch.target} · {closed ? "Closed" : "Accepting applications"}
                    </p>
                    {#if branch.cutoff && !closed}
                      <p class="text-sm text-muted-foreground">Intake closes {publicationTime.format(new Date(branch.cutoff))} Philippine time.</p>
                    {/if}
                    {#if branch.closeReason}
                      <p class="text-sm text-muted-foreground">{branch.closeReason}</p>
                    {/if}
                  </div>
                  {#if closed}
                    <form method="POST" action="?/reopen" use:enhance={enhanceAction(branch.id)}>
                      <input type="hidden" name="branchId" value={branch.id} />
                      {#if branch.reached}<input type="hidden" name="intent" value="overrideTarget" />{/if}
                      <Button type="submit" variant="outline" disabled={pendingAction !== ""} aria-busy={pendingAction === branch.id}>
                        {pendingAction === branch.id ? "Reopening…" : branch.reached ? "Reopen above target" : "Reopen location"}
                      </Button>
                    </form>
                  {:else}
                    {#if branch.reached && !branch.keptOpen}
                      <form method="POST" action="?/reopen" use:enhance={enhanceAction(branch.id)}>
                        <input type="hidden" name="branchId" value={branch.id} />
                        <input type="hidden" name="intent" value="keepOpen" />
                        <Button type="submit" variant="outline" disabled={pendingAction !== ""} aria-busy={pendingAction === branch.id}>
                          {pendingAction === branch.id ? "Keeping open…" : "Keep open"}
                        </Button>
                      </form>
                    {/if}
                    <ConfirmAction
                      action="?/close"
                      label="Close location"
                      title={`Close intake at ${branch.address}?`}
                      description="Existing applications, interviews and offers continue."
                      fields={{ branchId: branch.id }}
                      submitLabel="Close location"
                      reasonLabel="Closure reason"
                      reasonRequired
                    />
                  {/if}
                </li>
              {/each}
            </ul>
          {:else if posting.status === "closed"}
            <form method="POST" action="?/reopen" use:enhance={enhanceAction("reopen")}>
              <Button type="submit" variant="outline" disabled={pendingAction !== ""} aria-busy={pendingAction === "reopen"}>
                {pendingAction === "reopen" ? "Reopening…" : "Reopen intake"}
              </Button>
            </form>
          {/if}
          {#if capabilities.canClose && !data.deadlineElapsed}
            <div>
              <ConfirmAction
                action="?/close"
                label="Close intake"
                title="Close intake for this posting?"
                description="All locations close. Existing applications, interviews, offers and confirmed placements continue."
                submitLabel="Close intake"
                reasonLabel="Closure reason"
                reasonRequired
              />
            </div>
          {/if}
        </CardContent>
      </Card>
    {/if}

		{#if !privateDraft && !canCorrect && !capabilities.canEdit && !capabilities.canPublish && !capabilities.canRequestReview && !canManageIntake}
			<Card>
				<CardContent class="py-6 text-sm text-muted-foreground">
					{#if posting.takedownStatus === "pending_review"}
						This posting is waiting for Company Auditor review.
					{:else if posting.status === "closed"}
						This posting is closed. Existing applications and confirmed placements remain available.
					{:else}
						No posting action is available.
					{/if}
				</CardContent>
			</Card>
		{/if}
	</div>
</RoleHomeShell>
