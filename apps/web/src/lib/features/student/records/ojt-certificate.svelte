<script lang="ts">
  import StatusBadge from "#lib/components/shared/status-badge.svelte";
  import { Button } from "#lib/components/ui/button/index.js";
  import { formatStudentDateTime } from "#lib/features/student/format.ts";
  import type { OjtRecordsDetailView } from "./types.ts";

  let { certificate, receipt }: {
    certificate: OjtRecordsDetailView["certificate"];
    receipt: OjtRecordsDetailView["certificateReceipt"];
  } = $props();
</script>

<section class="flex flex-col gap-3 rounded-xl border border-border bg-card p-4 sm:p-5" aria-labelledby="ojt-certificate-heading">
  <div class="flex flex-wrap items-center justify-between gap-3">
    <h2 id="ojt-certificate-heading" class="text-lg font-semibold">Certificate of Completion</h2>
    {#if receipt}
      <StatusBadge label={receipt.satisfied ? "Requirement satisfied" : "Below required hours"} tone={receipt.satisfied ? "success" : "warning"} />
    {/if}
  </div>
  {#if receipt}
    <p class="text-sm"><strong>{receipt.certifiedHours} certified hours</strong> · Received by your adviser on {formatStudentDateTime(receipt.receivedAt)}</p>
    {#if !receipt.satisfied}
      <p class="text-sm">Ask the company for a corrected certificate and deliver it to your adviser in person.</p>
    {/if}
  {:else}
    <p class="text-sm">No physical receipt recorded. Once you reach your official hours target, deliver the company-issued paper certificate to your adviser in person.</p>
  {/if}
  <p class="text-sm text-muted-foreground">Certified hours do not change official credit. A scanned copy cannot replace physical delivery.</p>
  {#if certificate}
    <Button href={certificate.href} variant="outline" class="min-h-11 self-start">Open certificate file</Button>
    {#if certificate.feedback}<p class="text-sm">Adviser feedback: {certificate.feedback}</p>{/if}
  {/if}
</section>
