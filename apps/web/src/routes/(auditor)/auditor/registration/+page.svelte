<script lang="ts">
import { enhance } from "$app/forms";
import { invalidateAll } from "$app/navigation";
import { resolve } from "$app/paths";
import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";

import { Button } from "#lib/components/ui/button/index.js";
import { Checkbox } from "#lib/components/ui/checkbox/index.js";
import { Input } from "#lib/components/ui/input/index.js";
import { Label } from "#lib/components/ui/label/index.js";
import * as RadioGroup from "#lib/components/ui/radio-group/index.js";
import * as Select from "#lib/components/ui/select/index.js";
import { Textarea } from "#lib/components/ui/textarea/index.js";
import RoleHomeShell from "#lib/features/role-home/components/role-home-shell.svelte";

import type { PageProps } from "./$types";

let { data, form }: PageProps = $props();
const review = $derived(data.review);
const comparison = $derived(review.duplicates);
let selected = $state("companyName");

const file = $derived(
  ["fullName", "jobTitle", "authority"].includes(selected)
    ? "authority"
    : "business"
);

let pending = $state(false);
let resolving = $state("");
let decision = $state("");

const decisions = $derived([
  {
    value: "approve",
    label: review.proposal ? "Verify host" : "Approve company and authority",
  },
  {
    value: "revision",
    label: review.proposal ? "Return for correction" : "Return whole package",
  },
  { value: "reject", label: review.proposal ? "Reject host" : "Reject registration" },
]);

const categories = $derived(
  data.categories
    .filter((value) => !review.proposal || value !== "Invalid authority")
    .map((value) => ({ value, label: value }))
);

const date = new Intl.DateTimeFormat("en-PH", {
  dateStyle: "medium",
  timeZone: "Asia/Manila",
});

const duplicateReasons = {
  address: "Same registered address",
  branches: "Shared branch address",
  contact_email: "Same business email",
  contact_phone: "Same business phone",
  email_domain: "Same business email domain",
  identifier: "Same registration number",
  name: "Similar registered name",
} satisfies Record<string, string>;

const verificationStatusLabel = (status: string) => {
  switch (status) {
    case "approved": {
      return "Approved";
    }

    case "rejected": {
      return "Rejected";
    }

    case "resubmitted": {
      return "Resubmitted";
    }

    case "revision": {
      return "Awaiting revision";
    }

    case "reviewing": {
      return "Under review";
    }

    case "submitted": {
      return "Submitted";
    }

    case "withdrawn": {
      return "Withdrawn";
    }

    default: {
      return status;
    }
  }
};

const historyActionLabel = (action: string) => {
  switch (action) {
    case "approve": {
      return "Approved";
    }

    case "reject": {
      return "Rejected";
    }

    case "resubmit": {
      return "Resubmitted";
    }

    case "revision": {
      return "Returned for correction";
    }

    case "submit": {
      return "Submitted";
    }

    case "withdraw": {
      return "Withdrawn";
    }

    default: {
      return action;
    }
  }
};
</script>

<svelte:head><title>Review registration · Catalyst</title></svelte:head>

<RoleHomeShell account={data.account} icon={ShieldCheckIcon}>
<section class="grid min-w-0 gap-5 wrap-anywhere">
<h2 class="text-xl font-semibold">{review.proposal ? "Review external host" : "Review registration"} · Version {review.revision}</h2>
<p>{review.reference} · {review.missing.length ? "Incomplete package" : "Complete package"}{#if !review.proposal} · Declaration: {review.fields["declaration"]}{/if}</p>
{#each review.history as event, index (index)}
<article class="border-l-2 pl-3">
<strong>Revision {index + 1}</strong>
{#each Object.entries(data.labels) as [key, label] (key)}
{#if event[key]}<p>{label}: {event[key]}</p>{/if}
{/each}
<p>{event["summary"]}</p>
</article>
{/each}

<section class="grid min-w-0 gap-4" aria-labelledby="duplicates-heading">
<h3 id="duplicates-heading" class="text-lg font-semibold">Possible duplicate companies</h3>
{#if form && "duplicateMessage" in form && form.duplicateMessage}
<p role="status" class="text-sm">{form.duplicateMessage}</p>
{/if}
{#if comparison.candidates.length === 0}
<p class="text-sm">No possible duplicates.</p>
{:else}
{#each comparison.candidates as candidate (candidate.companyId)}
<article class="grid min-w-0 gap-3 border-t pt-4">
<header class="grid gap-1">
<h4 class="font-semibold">Match: {candidate.name}</h4>
<p class="text-sm">
{candidate.statusLabel}
{#if candidate.reasons.length > 0}
 · Matched on: {candidate.reasons.map((reason) => duplicateReasons[reason] ?? reason).join(", ")}
{/if}
</p>
</header>
<div class="grid min-w-0 gap-4 lg:grid-cols-2">
{#each [{ title: "This submission", side: comparison.incoming }, { title: `Candidate: ${candidate.name}`, side: candidate }] as column (column.title)}
<section class="grid content-start gap-2 border p-3" aria-label={column.title}>
<h5 class="font-semibold">{column.title}</h5>
<dl class="grid gap-2 text-sm">
<div><dt class="font-medium">Name</dt><dd>{column.side.name || "Not recorded"}</dd></div>
<div><dt class="font-medium">Address</dt><dd>{column.side.address || "Not recorded"}</dd></div>
<div><dt class="font-medium">Registration number</dt><dd>{column.side.registrationNumber || "Not recorded"}</dd></div>
<div><dt class="font-medium">Branches</dt><dd>{column.side.branches.length > 0 ? column.side.branches.join(", ") : "None"}</dd></div>
<div>
<dt class="font-medium">Verification history</dt>
<dd>
{#if column.side.history.length === 0}
No verification history.
{:else}
<ul class="grid gap-1">
{#each column.side.history as item (item.reference)}
<li>
<span class="font-medium">{item.reference}</span>
 · {item.kind === "proposal" ? "External host proposal" : "Company registration"}
 · {verificationStatusLabel(item.status)}
{#if item.events.length > 0}
 · {#each item.events as event, index (index)}{historyActionLabel(event.action)} {date.format(new Date(event.at))}{#if index < item.events.length - 1}, {/if}{/each}
{/if}
</li>
{/each}
</ul>
{/if}
</dd>
</div>
</dl>
</section>
{/each}
</div>
{#if candidate.status !== "possible" && candidate.reason}
<p class="text-sm">
Resolution: {candidate.reason}
{#if candidate.resolvedByName} · {candidate.resolvedByName}{/if}
{#if candidate.resolvedAt} · {date.format(new Date(candidate.resolvedAt))}{/if}
</p>
{/if}
<form
  method="POST"
  action={`${resolve("auditor/registration")}?reference=${encodeURIComponent(review.reference)}`}
  class="grid min-w-0 gap-3 border-t pt-3"
  use:enhance={({ formData }) => {
    const outcome = formData.get("status");
    resolving = `${candidate.companyId}:${typeof outcome === "string" ? outcome : ""}`;
    return async ({ update }) => {
      await update();
      await invalidateAll();
      resolving = "";
    };
  }}
>
<Input type="hidden" name="intent" value="resolveDuplicate" />
<Input type="hidden" name="reference" value={review.reference} />
<Input type="hidden" name="candidateCompanyId" value={candidate.companyId} />
<Label for={`duplicate-reason-${candidate.companyId}`}>Resolution note (optional)</Label>
<Textarea id={`duplicate-reason-${candidate.companyId}`} name="reason" maxlength={2000} />
<div class="flex flex-wrap gap-2">
<Button
  type="submit"
  name="status"
  value="confirmed"
  disabled={resolving !== ""}
  aria-busy={resolving === `${candidate.companyId}:confirmed`}
>{resolving === `${candidate.companyId}:confirmed` ? "Confirming…" : "Confirm duplicate"}</Button>
<Button
  type="submit"
  name="status"
  value="dismissed"
  variant="outline"
  disabled={resolving !== ""}
  aria-busy={resolving === `${candidate.companyId}:dismissed`}
>{resolving === `${candidate.companyId}:dismissed` ? "Dismissing…" : "Dismiss match"}</Button>
</div>
</form>
</article>
{/each}
{/if}
</section>

<form method="POST" enctype="multipart/form-data" action={`${resolve("auditor/registration")}?reference=${encodeURIComponent(review.reference)}`} class="grid min-w-0 gap-4" use:enhance={() => { pending = true; return async ({ update }) => { pending = false; await update(); }; }}>
<Input type="hidden" name="reference" value={review.reference} /><Input type="hidden" name="revision" value={review.revision} />
<div class="flex flex-wrap gap-2">
{#each Object.entries(data.labels) as [key, label] (key)}
<Button type="button" variant={selected === key ? "default" : "outline"} aria-pressed={selected === key} onclick={() => (selected = key)}>{label}</Button>
{/each}
</div>
<div class="grid min-w-0 gap-4 lg:grid-cols-2">
<div>
{#each Object.entries(data.labels) as [key, label] (key)}
<div hidden={selected !== key}>
<h3 class="font-semibold">{label}</h3>
{#if key !== file}<p class="my-3 whitespace-pre-line">{review.fields[key]}</p>{/if}
<Label for={key}>Feedback for {label} (optional unless returned)</Label>
<Textarea id={key} name={key} />
</div>
{/each}
</div>
<figure>
<figcaption>{data.labels[file]} preview</figcaption>
<img class="h-96 w-full object-contain" src={`${resolve("auditor/registration/preview")}?${new URLSearchParams({ reference: review.reference, revision: String(review.revision), item: file })}`} alt={data.labels[file]} />
</figure>
</div>
{#if review.proposal}
{#each review.reviews as record (record.revision)}
<p>Version {record.revision} · {record.source} · {record.notes}</p>
{/each}
<h3 class="font-semibold">Private verification record</h3>
<p>To verify this business, record your findings and provide an official reference or an additional document. Only the host becomes eligible. The adviser reviews placement evidence separately.</p>
<Label for="source">Official source reference (optional with document)</Label><Input id="source" name="source" maxlength={1000} />
<Label for="evidence">Supporting JPEG (optional with reference, up to 1.2 MB)</Label><Input id="evidence" type="file" name="evidence" accept="image/jpeg" />
<Label for="notes">Verification notes (optional unless approving)</Label><Textarea id="notes" name="notes" required={decision === "approve"} maxlength={4000} />
{/if}
<h3 id="decision" class="font-semibold">{review.proposal ? "Business verification" : "Combined decision"}</h3>
<RadioGroup.Root aria-labelledby="decision" name="decision" required bind:value={decision}>
{#each decisions as item (item.value)}
<div class="flex items-center gap-2"><RadioGroup.Item id={item.value} value={item.value} disabled={item.value === "approve" && review.missing.length > 0} /><Label for={item.value}>{item.label}</Label></div>
{/each}
</RadioGroup.Root>
{#if decision === "reject"}
<Label for="category">Reason category</Label>
<Select.Root type="single" required name="category" items={categories}><Select.Trigger id="category"><Select.Value placeholder="Choose reason" /></Select.Trigger><Select.Content>{#each categories as item (item.value)}<Select.Item value={item.value}>{item.label}</Select.Item>{/each}</Select.Content></Select.Root>
{/if}
<Label for="summary">{decision === "reject" ? "Explanation" : "Summary (optional)"}</Label>
<Textarea id="summary" name="summary" required={decision === "reject"} />
{#if form && "message" in form}<p role="alert">{form.message}</p>{/if}
{#key decision}
<div class="flex gap-2"><Checkbox id="confirm" name="confirm" required disabled={!decision} /><Label for="confirm">{review.proposal ? "Confirm this host decision" : "Confirm this decision for company legitimacy and representative authority"}</Label></div>
{/key}
<Button type="submit" disabled={pending || !decision} aria-busy={pending}>{pending ? "Recording…" : "Record decision"}</Button>
</form>
</section>
</RoleHomeShell>
