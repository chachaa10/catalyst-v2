<script lang="ts">
  import { createForm } from "@tanstack/svelte-form";
  import { createQuery, useQueryClient } from "@tanstack/svelte-query";
  import CircleAlertIcon from "@lucide/svelte/icons/circle-alert";
  import CircleCheckIcon from "@lucide/svelte/icons/circle-check";
  import DownloadIcon from "@lucide/svelte/icons/download";
  import FileTextIcon from "@lucide/svelte/icons/file-text";
  import FolderUpIcon from "@lucide/svelte/icons/folder-up";
  import InfoIcon from "@lucide/svelte/icons/info";
  import SaveIcon from "@lucide/svelte/icons/save";
  import XIcon from "@lucide/svelte/icons/x";
  import { onDestroy, untrack } from "svelte";
  import { z } from "zod";

  import {
    Banner,
    FileUpload,
    FormActions,
    LiveRegion,
    LoadingButton,
    StatusBadge,
    UndoBar,
  } from "#lib/components/app/index.js";
  import { StudentPageHeader } from "#lib/components/student/index.js";
  import { Button } from "#lib/components/ui/button/index.js";
  import * as Field from "#lib/components/ui/field/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import {
    RadioGroup,
    RadioGroupItem,
  } from "#lib/components/ui/radio-group/index.js";
  import {
    checkFolderInput,
    clearanceDocumentRules,
    folderSlotKinds,
    folderSlotMarkers,
  } from "#lib/ojt/clearance.js";
  import type { FolderRoute, FolderSlotKey } from "#lib/ojt/clearance.js";
  import { clearanceTone, formatDate, statusLabel } from "#lib/ojt/format.js";
  import { formatManilaDateTime } from "#lib/ojt/manila.js";
  import type {
    ClearanceSubmissionRow,
    ClearanceView,
    FolderDraftFileView,
    FolderDraftRead,
    FolderDraftView,
  } from "#lib/ojt/views.js";
  import type { OjtFailure } from "#lib/server/ojt/result.server.js";
  import { cn } from "#lib/utils.js";
  import { settle } from "#lib/settle.ts";

  import { folderOptions, writeFolder } from "./folder-query.js";
  import type { FolderPredicted, FolderRecord } from "./folder-query.js";
  import type { PageProps } from "./$types";

  interface FolderValuesView {
    outsideCompanyAddress?: string;
    outsideCompanyName?: string;
    route?: string;
  }

  interface FolderFormResult {
    draftError?: string;
    draftFieldErrors?: Record<string, string>;
    draftSaved?: FolderDraftView;
    fieldErrors?: Record<string, string>;
    message?: string;
    notice?: string;
    unchanged?: boolean;
    values?: FolderValuesView;
  }

  
  interface SlotState {
    file: File | null;
    pickerOpen: boolean;
    saved: FolderDraftFileView | null;
  }

  interface FolderFormValues {
    companyAcceptance: File | null;
    memorandum: File | null;
    outsideCompanyAddress: string;
    outsideCompanyName: string;
    route: FolderRoute | "";
    statementOfCoResponsibility: File | null;
  }

  const unavailable: OjtFailure = {
    code: "UNAVAILABLE",
    message: "The folder is not available.",
  };

  const docKindSchema = z.enum([
    "company_acceptance",
    "memorandum_of_agreement",
    "statement_of_co_responsibility",
  ]);

  const clearanceSubmissionSchema = z.object({
    decidedAt: z.string().nullable(),
    decision: z.enum(["cleared", "in_review", "returned"]),
    evidence: z.array(
      z.object({
        file: z.object({
          fileName: z.string(),
          href: z.string(),
          sizeBytes: z.number(),
        }),
        kind: docKindSchema,
      })
    ),
    id: z.string(),
    returnReason: z.string().nullable(),
    revision: z.number(),
    submittedAt: z.string(),
  }) satisfies z.ZodType<ClearanceSubmissionRow>;

  const clearanceViewSchema = z.object({
    adviserName: z.string().nullable(),
    hostName: z.string(),
    requiredKinds: z.array(docKindSchema),
    route: z.enum(["outside", "portal"]),
    state: z.enum(["cleared", "needs_review", "none", "returned"]),
    submissions: z.array(clearanceSubmissionSchema),
  }) satisfies z.ZodType<ClearanceView>;

  const folderDraftSchema = z.object({
    files: z.array(
      z.object({
        documentId: z.string(),
        fileName: z.string(),
        kind: docKindSchema,
        sizeBytes: z.number(),
      })
    ),
    outsideCompanyAddress: z.string(),
    outsideCompanyName: z.string(),
    route: z.union([z.null(), z.literal("outside"), z.literal("portal")]),
    savedAt: z.string(),
  }) satisfies z.ZodType<FolderDraftView>;

  const folderDraftReadSchema = z.object({
    draft: folderDraftSchema.nullable(),
    heldReason: z.enum(["cleared", "in_review"]).nullable(),
    open: z.boolean(),
    restore: z.boolean(),
  }) satisfies z.ZodType<FolderDraftRead>;

  const emptyDraft = () => ({
    files: [],
    outsideCompanyAddress: "",
    outsideCompanyName: "",
    route: null,
    savedAt: "",
  }) satisfies FolderDraftView;

  const isOkResult = <T>(result: {
    ok: boolean;
    value?: T;
  }): result is { ok: true; value: T } =>
    result.ok && "value" in result && result.value !== undefined;

  const isFailedResult = <T>(result: {
    ok: boolean;
    failure?: T;
  }): result is { ok: false; failure: T } =>
    !result.ok && "failure" in result && result.failure !== undefined;

  const isFolderFormResult = (value: unknown): value is FolderFormResult =>
    typeof value === "object" && value !== null;

  const isFolderRoute = (value: string): value is FolderRoute =>
    value === "outside" || value === "portal";

  let { data, form }: PageProps = $props();

  const actionForm = $derived(isFolderFormResult(form) ? form : null);
  const queryClient = useQueryClient();

  const clearanceResult = () => {
    const source = data.clearance;

    if (isFailedResult<OjtFailure>(source)) {
      return source;
    }

    if (isOkResult<unknown>(source)) {
      const parsed = clearanceViewSchema.nullable().safeParse(source.value);

      return parsed.success
        ? { ok: true as const, value: parsed.data }
        : { failure: unavailable, ok: false as const };
    }

    return { failure: unavailable, ok: false as const };
  };

  const draftResult = () => {
    const source = data.draft;

    if (isFailedResult<OjtFailure>(source)) {
      return source;
    }

    if (isOkResult<unknown>(source)) {
      const parsed = folderDraftReadSchema.safeParse(source.value);

      return parsed.success
        ? { ok: true as const, value: parsed.data }
        : { failure: unavailable, ok: false as const };
    }

    return { failure: unavailable, ok: false as const };
  };

  const folderRecord = () =>
    ({ clearance: clearanceResult(), draft: draftResult() }) satisfies FolderRecord;

  const initialFolder = untrack(folderRecord);

  const options = $derived(folderOptions(data.scope, initialFolder));
  const query = createQuery(() => options);
  const folder = $derived(query.data ?? initialFolder);

  const fieldErrors = $derived.by(() => {
    const fromServer = {
      ...actionForm?.draftFieldErrors,
      ...actionForm?.fieldErrors,
    };

    return { ...fromServer, ...clientErrors };
  });

  const clearance = $derived(folder.clearance.ok ? folder.clearance.value : null);
  const placement = $derived(data.placement.ok ? data.placement.value : null);
  const acceptedOffer = $derived(data.acceptedOffer);
  const templates = $derived(data.templates.ok ? data.templates.value : []);
  const latest = $derived(clearance?.submissions.at(-1) ?? null);

  const receipt = $derived(
    clearance?.state === "needs_review" ? latest : null
  );

  const canSubmit = $derived(
    folder.clearance.ok &&
      (clearance === null ||
        clearance.state === "none" ||
        clearance.state === "returned")
  );

  const restoredDraft: FolderDraftView | null = untrack(() =>
    data.draft.ok && data.draft.value.restore ? data.draft.value.draft : null
  );

  const initialRoute: () => FolderRoute | "" = () => {
    const saved = actionForm?.values?.route;

    if (saved === "outside" || saved === "portal") {
      return saved;
    }

    if (restoredDraft?.route) {
      return restoredDraft.route;
    }

    return acceptedOffer ? "portal" : "outside";
  };

  const savedFileFor = (key: FolderSlotKey) =>
    restoredDraft?.files.find((file) => file.kind === folderSlotKinds[key]) ??
    null;

  let slots = $state<Record<FolderSlotKey, SlotState>>({
    companyAcceptance: {
      file: null,
      pickerOpen: false,
      saved: savedFileFor("companyAcceptance"),
    },
    memorandum: {
      file: null,
      pickerOpen: false,
      saved: savedFileFor("memorandum"),
    },
    statementOfCoResponsibility: {
      file: null,
      pickerOpen: false,
      saved: savedFileFor("statementOfCoResponsibility"),
    },
  });

  let lastChosen = $state<Record<FolderSlotKey, File | null>>({
    companyAcceptance: null,
    memorandum: null,
    statementOfCoResponsibility: null,
  });

  let sending = $state(false);
  let savingDraft = $state(false);
  let unknown = $state(false);
  let checkingSend = $state(false);
  let slow = $state(false);
  let draftOutage = $state(false);
  let savedAt = $state(restoredDraft?.savedAt ?? "");
  let clientErrors = $state<Record<string, string>>({});
  let status = $state("");
  let submitAction = $state<"submit" | "saveDraft" | "removeDraft">("submit");

  let undo = $state<{
    fileName: string;
    previous: SlotState;
    slot: FolderSlotKey;
  } | null>(null);

  let undoOpen = $state(false);
  let slowTimer: ReturnType<typeof setTimeout> | undefined;

  onDestroy(() => clearTimeout(slowTimer));

  const templateFor = (kind: string) =>
    templates.find((row) => row.kind === kind) ?? null;

  const errorFor = (field: string) => {
    const parsed = z.record(z.string(), z.string()).safeParse(fieldErrors);

    return parsed.success ? (parsed.data[field] ?? "") : "";
  };

  
  const submissionTone = (decision: "cleared" | "in_review" | "returned") =>
    clearanceTone[decision === "in_review" ? "needs_review" : decision];

  const slotSavedFile = (key: FolderSlotKey) => slots[key].saved;

  const slotFileName = (key: FolderSlotKey) =>
    slots[key].file?.name ?? slots[key].saved?.fileName ?? "";

  const formatSize = (size: number) => {
    const mb = size / (1024 * 1024);

    return mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.ceil(size / 1024)} KB`;
  };

  
  const openSlotPicker = (key: FolderSlotKey) => {
    slots[key] = { ...slots[key], pickerOpen: true };
  };

  const offerUndo = (slot: FolderSlotKey, previous: SlotState) => {
    const fileName = previous.file?.name ?? previous.saved?.fileName ?? "";

    if (!fileName) {
      return;
    }

    undo = { fileName, previous, slot };
    undoOpen = true;
  };

  const onSlotSelect = (key: FolderSlotKey, file: File | null) => {
    if (file) {
      lastChosen[key] = file;
      undo = null;
      undoOpen = false;

      return;
    }

    const previous: SlotState = {
      file: lastChosen[key],
      pickerOpen: false,
      saved: slots[key].saved,
    };

    slots[key] = { file: null, pickerOpen: false, saved: null };
    lastChosen[key] = null;
    offerUndo(key, previous);
  };

  
  const removeSavedFile = (key: FolderSlotKey) => {
    const previous = slots[key];
    slots[key] = { file: null, pickerOpen: false, saved: null };
    offerUndo(key, previous);
  };

  const undoRemoval = () => {
    if (!undo) {
      return;
    }

    slots[undo.slot] = undo.previous;
    lastChosen[undo.slot] = undo.previous.file;
    undo = null;
    undoOpen = false;
  };

  
  const applySavedDraft = (draft: FolderDraftView | null) => {
    const { files, savedAt: savedTime } = draft ?? emptyDraft();
    savedAt = savedTime;

    for (const row of folderSlotMarkers) {
      slots[row.field] = {
        file: null,
        pickerOpen: false,
        saved: files.find((file) => file.kind === folderSlotKinds[row.field]) ?? null,
      };
      lastChosen[row.field] = null;
    }

    undo = null;
    undoOpen = false;
  };

  const kept = () =>
    folderSlotMarkers
      .filter(
        (row) =>
          slots[row.field].saved !== null && slots[row.field].file === null
      )
      .map((row) => row.field) satisfies FolderSlotKey[];

  const predicted: (value: {
    outsideCompanyAddress: string;
    outsideCompanyName: string;
    route: string;
  }) => FolderPredicted = (value) => ({
    outsideCompanyAddress: value.outsideCompanyAddress,
    outsideCompanyName: value.outsideCompanyName,
    route: value.route,
    savedAt: new Date().toISOString(),
  });

  const beginWrite = (draftAction: boolean) => {
    if (draftAction) {
      sending = true;
      unknown = false;
      slow = false;
      clearTimeout(slowTimer);
      slowTimer = setTimeout(() => {
        if (sending) {
          slow = true;
        }
      }, 8000);

      return;
    }

    savingDraft = true;
    draftOutage = false;
  };

  const applyWriteFailure = (
    text: string,
    action: "submit" | "saveDraft" | "removeDraft"
  ) => {
    status = "";

    if (action === "submit") {
      unknown = text.includes("did not reach");
      draftError = unknown ? "" : text;

      return;
    }

    if (text.includes("did not reach")) {
      draftOutage = true;
    }

    draftError = text;
  };

  const folderDefaults: FolderFormValues = {
    companyAcceptance: null,
    memorandum: null,
    outsideCompanyAddress: untrack(
      () =>
        actionForm?.values?.outsideCompanyAddress ??
        restoredDraft?.outsideCompanyAddress ??
        ""
    ),
    outsideCompanyName: untrack(
      () =>
        actionForm?.values?.outsideCompanyName ??
        restoredDraft?.outsideCompanyName ??
        ""
    ),
    route: untrack(initialRoute),
    statementOfCoResponsibility: null,
  };

  const folderForm = createForm(() => ({
    defaultValues: folderDefaults,
    onSubmit: async ({ value }) => {
      const action = submitAction;
      clientErrors = {};

      if (action === "submit") {
        const check = checkFolderInput(
          {
            companyAcceptance: value.companyAcceptance,
            memorandum: value.memorandum,
            outsideCompanyAddress: value.outsideCompanyAddress,
            outsideCompanyName: value.outsideCompanyName,
            route: value.route,
            statementOfCoResponsibility: value.statementOfCoResponsibility,
          },
          { hasAcceptedOffer: acceptedOffer !== null, kept: kept() }
        );

        if (!check.ok) {
          clientErrors = check.fieldErrors;
          status = "";

          return;
        }
      }

      if (!formElement) {
        unknown = true;

        return;
      }

      const draftAction = action === "submit";
      beginWrite(draftAction);

      status = draftAction ? "Sending the folder…" : "Saving the draft…";

      const result = await writeFolder(
        queryClient,
        options,
        data.scope,
        formElement,
        action,
        action === "saveDraft" ? predicted(value) : null
      );

      clearTimeout(slowTimer);
      sending = false;
      savingDraft = false;
      slow = false;

      if (!result.ok) {
        applyWriteFailure(result.message, action);

        return;
      }

      draftError = "";
      status = result.notice;

      if (result.draft !== undefined) {
        applySavedDraft(result.draft);
      }
    },
  }));

  const folderValues = folderForm.useSelector((state) => state.values);

  let formElement = $state<HTMLFormElement>();
  let draftError = $state("");

  const rememberForm = (element: HTMLFormElement) => {
    formElement = element;

    return () => {
      formElement = undefined;
    };
  };

  const checkSend = async (event: MouseEvent) => {
    event.preventDefault();

    if (checkingSend) {
      return;
    }

    checkingSend = true;
    const checked = await settle(() => query.refetch());
    checkingSend = false;

    if (
      checked.ok &&
      checked.value.isSuccess &&
      checked.value.data.clearance.ok
    ) {
      unknown = false;
      status = "";
    }
  };

  const onFormSubmit = (event: SubmitEvent) => {
    const { submitter } = event;

    const action =
      submitter !== null && "getAttribute" in submitter
        ? submitter.getAttribute("formaction")
        : null;

    if (action === "?/saveDraft") {
      submitAction = "saveDraft";
    } else if (action === "?/removeDraft") {
      submitAction = "removeDraft";
    } else {
      submitAction = "submit";
    }

    event.preventDefault();

    if (sending || savingDraft || folderForm.state.isSubmitting) {
      return;
    }

    void folderForm.handleSubmit();
  };
</script>

<svelte:head>
  <title>Initial folder · Catalyst</title>
  <meta
    name="description"
    content="Send the signed initial folder to your OJT Adviser."
  />
</svelte:head>

<div class="space-y-6">
  <StudentPageHeader
    description="Send the company acceptance form, the MOA, and the SCR in one folder. Your adviser checks the folder. Receipt is not permission to start."
    title="Initial folder"
    titleClass="text-wallet-deep"
  >
    {#snippet actions()}
      <Button href="/student/templates" variant="outline">Read the forms</Button>
    {/snippet}
  </StudentPageHeader>

  <LiveRegion
    message={sending
      ? "Sending the folder."
      : savingDraft
        ? "Saving the draft."
        : unknown
          ? "The send result is unknown. Check the send before you try again."
          : (status || actionForm?.notice || "")}
  />

  {#if clearance?.state === "cleared"}
    <div class="flex items-start gap-3 rounded-2xl bg-primary-soft p-5 sm:p-6">
      <CircleCheckIcon
        class="mt-1 size-5 shrink-0 text-wallet-deep"
        aria-hidden="true"
      />
      <div class="grid gap-1">
        <h2 class="text-xl font-semibold text-wallet-deep sm:text-2xl">
          Cleared to start
        </h2>
        <p class="text-sm leading-6 text-foreground">
          The adviser cleared the folder. You can start OJT and keep the
          original signed papers.
        </p>
      </div>
    </div>
  {:else if clearance?.state === "returned"}
    <div class="flex items-start gap-3 rounded-2xl bg-primary-soft p-5 sm:p-6">
      <CircleAlertIcon
        class="mt-1 size-5 shrink-0 text-wallet-deep"
        aria-hidden="true"
      />
      <div class="grid gap-1">
        <h2 class="text-xl font-semibold text-wallet-deep sm:text-2xl">
          The adviser returned the folder
        </h2>
        <p class="text-sm leading-6 text-foreground">
          Read the reason beside the checklist. Then send the full corrected
          set. Earlier versions stay in the folder history.
        </p>
        <p
          class="mt-2 max-w-[65ch] text-sm leading-6 font-semibold text-foreground"
        >
          {latest?.returnReason ?? "The adviser named an item to correct."}
        </p>
      </div>
    </div>
  {:else if clearance?.state === "needs_review"}
    <div class="flex items-start gap-3 rounded-2xl bg-primary-soft p-5 sm:p-6">
      <InfoIcon
        class="mt-1 size-5 shrink-0 text-wallet-deep"
        aria-hidden="true"
      />
      <div class="grid gap-1">
        <h2 class="text-xl font-semibold text-wallet-deep sm:text-2xl">
          The folder is with your adviser
        </h2>
        <p class="text-sm leading-6 text-foreground">
          No action is needed while the adviser checks the folder. OJT has not
          begun.
        </p>
      </div>
    </div>
  {:else if clearance}
    <div class="flex items-start gap-3 rounded-2xl bg-primary-soft p-5 sm:p-6">
      <InfoIcon
        class="mt-1 size-5 shrink-0 text-wallet-deep"
        aria-hidden="true"
      />
      <div class="grid gap-1">
        <h2 class="text-xl font-semibold text-wallet-deep sm:text-2xl">
          {statusLabel(clearance.state)}
        </h2>
        <p class="text-sm leading-6 text-foreground">
          OJT has not begun. Receipt is not permission to start.
        </p>
      </div>
    </div>
  {/if}

  {#if restoredDraft && canSubmit}
    <Banner
      class="border-0"
      description={`Your saved work from ${formatManilaDateTime(restoredDraft.savedAt)} is below. Add the missing papers, then send one folder. A draft is not a submission.`}
      title="Draft restored"
      tone="info"
    />
  {/if}

  {#if draftError && !actionForm?.message}
    <Banner class="border-0" description={draftError} title="The folder was not changed" tone="error" />
  {/if}
  {#if actionForm?.message}
    <Banner class="border-0"
      description={actionForm.message}
      title="The folder was not sent"
      tone="error"
    />
  {/if}
  {#if Object.keys(clientErrors).length > 0 && !actionForm?.message}
    <Banner class="border-0"
      description="Check the marked fields. Your other entries stay."
      title="The folder was not sent"
      tone="error"
    />
  {/if}
  {#if actionForm?.notice && !status}
    <Banner class="border-0" description={actionForm.notice} tone="success" />
  {/if}
  {#if unknown}
    <Banner class="border-0"
      description="The connection failed before the receipt arrived. Check the send before you try again. The receipt shows here if the adviser has the folder."
      title="The send result is unknown"
      tone="warning"
    >
      {#snippet action()}
        <Button
          aria-busy={checkingSend}
          href="/student/placement"
          onclick={checkSend}
          variant="outline"
        >
          Check the send
        </Button>
      {/snippet}
    </Banner>
  {:else if slow && sending}
    <Banner class="border-0"
      description="The connection is slow. Keep this page open. If the connection fails, check the send before you try again."
      title="The send is still in progress"
      tone="info"
    />
  {/if}
  {#if draftOutage}
    <Banner class="border-0"
      description="Your entries stay in this tab until you close it. Save the draft again when the connection returns. Nothing was sent."
      title="The draft is not saved"
      tone="warning"
    />
  {:else if actionForm?.draftError}
    <Banner class="border-0"
      description={actionForm.draftError}
      title="The draft was not saved"
      tone="error"
    />
  {/if}
  {#if !folder.clearance.ok}
    <Banner class="border-0"
      description={folder.clearance.failure.message}
      title="The folder record is not available"
      tone="warning"
    />
  {/if}
  {#if query.isRefetchError}
    <Banner class="border-0"
      description="The folder could not refresh. Reopen the initial folder to check the state."
      tone="warning"
    />
  {/if}

  {#if placement}
    <section aria-label="Placement on record" class="max-w-[40rem] space-y-1">
      <h2 class="text-base font-semibold text-foreground">Placement on record</h2>
      <p class="text-sm text-muted-foreground">
        {placement.companyName} · {placement.programCode} · started {formatDate(
          placement.startedAt
        )}
      </p>
      <p class="text-sm text-muted-foreground">
        Adviser {placement.adviserName} · Supervisor {placement.supervisorName ??
          "not named"}
      </p>
    </section>
  {/if}

  {#if receipt}
    <section aria-labelledby="receipt-heading" class="max-w-[40rem] space-y-4">
      <div class="space-y-1">
        <h2 id="receipt-heading" class="text-base font-semibold text-foreground">
          Send receipt
        </h2>
        <p class="max-w-[65ch] text-sm leading-6 text-muted-foreground">
          The adviser holds this folder. A repeat send returns this same
          receipt.
        </p>
      </div>

      <p class="text-sm font-semibold text-wallet-deep tabular-nums">
        Revision {receipt.revision}
      </p>

      <dl class="grid gap-2 text-sm">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <dt class="text-muted-foreground">Company</dt>
          <dd class="text-foreground">{clearance?.hostName}</dd>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <dt class="text-muted-foreground">Received</dt>
          <dd class="text-foreground">
            {formatManilaDateTime(receipt.submittedAt)}
          </dd>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2">
          <dt class="text-muted-foreground">Next actor</dt>
          <dd class="text-foreground">
            {clearance?.adviserName ?? "Your OJT Adviser"}
          </dd>
        </div>
      </dl>

      <ul class="grid gap-3">
        {#each receipt.evidence as evidence (evidence.kind)}
          <li class="flex flex-wrap items-center justify-between gap-2">
            <div class="flex min-w-0 items-center gap-3">
              <span
                class="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted"
              >
                <FileTextIcon
                  class="size-5 text-muted-foreground"
                  aria-hidden="true"
                />
              </span>
              <div class="min-w-0">
                <p class="truncate text-sm text-foreground">
                  {evidence.file.fileName}
                </p>
                <p class="text-sm text-muted-foreground">
                  {statusLabel(evidence.kind)} · {formatSize(evidence.file.sizeBytes)}
                </p>
              </div>
            </div>
            <Button href={evidence.file.href} size="sm" variant="ghost">
              Download
            </Button>
          </li>
        {/each}
      </ul>

      <Banner
        class="border-0"
        description="The adviser must clear the folder before OJT starts. A receipt or an accepted offer is not permission to start."
        title="Do not start OJT yet"
        tone="warning"
      />
    </section>
  {/if}

  {#if clearance && clearance.submissions.length > 0}
    <section aria-labelledby="history-heading" class="max-w-[40rem] space-y-4">
      <div class="space-y-1">
        <h2 id="history-heading" class="text-base font-semibold text-foreground">
          Folder history
        </h2>
        <p class="max-w-[65ch] text-sm leading-6 text-muted-foreground">
          Every copy stays in the record. The adviser reads the newest copy, and
          an earlier version keeps its reason and its files.
        </p>
      </div>
      <ul class="grid gap-4">
        {#each [...clearance.submissions].reverse() as copy (copy.id)}
          <li class="space-y-1">
            <div class="flex flex-wrap items-center justify-between gap-2">
              <p
                class="text-sm font-semibold text-wallet-deep tabular-nums"
              >
                Revision {copy.revision}
              </p>
              <StatusBadge
                label={statusLabel(copy.decision)}
                tone={submissionTone(copy.decision)}
              />
            </div>
            <p class="text-sm text-muted-foreground">
              Sent {formatManilaDateTime(copy.submittedAt)}
            </p>
            {#if copy.returnReason}
              <p class="text-sm text-foreground">{copy.returnReason}</p>
            {/if}
            <ul class="grid gap-1 pt-1">
              {#each copy.evidence as evidence (evidence.kind)}
                <li class="flex flex-wrap items-center justify-between gap-2 text-sm">
                  <span class="truncate text-foreground">{evidence.file.fileName}</span>
                  <Button href={evidence.file.href} size="sm" variant="ghost">
                    Download
                  </Button>
                </li>
              {/each}
            </ul>
          </li>
        {/each}
      </ul>
    </section>
  {/if}

  {#if canSubmit}
    <form
      action="?/submit"
      {@attach rememberForm}
      class="w-full max-w-[40rem] space-y-8"
      enctype="multipart/form-data"
      method="POST"
      novalidate
      onsubmit={onFormSubmit}
    >
      <section aria-labelledby="company-heading" class="space-y-4">
        <div class="space-y-1">
          <h2 id="company-heading" class="text-base font-semibold text-foreground">
            1. Choose the company
          </h2>
          <p class="max-w-[65ch] text-sm leading-6 text-muted-foreground">
            Use a Catalyst offer when you accepted one. Use the outside company
            fields only when the company has no Catalyst posting.
          </p>
        </div>
        <folderForm.Field name="route">
          {#snippet children(field)}
            <Field.Set>
              <Field.Legend class="text-sm font-normal text-foreground">Placement route</Field.Legend>
              <RadioGroup
                value={field.state.value}
                class="grid gap-3 sm:grid-cols-2"
                name={field.name}
                onValueChange={(value) => {
                  if (isFolderRoute(value)) {
                    field.handleChange(value);
                  }
                }}
              >
                <Label
                  class={cn(
                    "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg bg-muted p-3 text-sm font-normal",
                    field.state.value === "portal" && "bg-primary-soft",
                    !acceptedOffer && "cursor-not-allowed opacity-60"
                  )}
                  for="route-portal"
                >
                  <RadioGroupItem
                    class="mt-1"
                    disabled={!acceptedOffer}
                    id="route-portal"
                    value="portal"
                  />
                  <span class="grid gap-0.5">
                    <span class="text-sm font-semibold text-foreground">
                      Catalyst offer
                    </span>
                    <span
                      class={cn(
                        "text-sm leading-6 text-muted-foreground",
                        field.state.value === "portal" && "text-primary-ink"
                      )}
                    >
                      {#if acceptedOffer}
                        {acceptedOffer.companyName} · {acceptedOffer.postingTitle}
                      {:else}
                        No accepted offer yet. Accept an offer first, or choose an
                        outside company.
                      {/if}
                    </span>
                  </span>
                </Label>

                <Label
                  class={cn(
                    "flex min-h-11 cursor-pointer items-start gap-3 rounded-lg bg-muted p-3 text-sm font-normal",
                    field.state.value === "outside" && "bg-primary-soft"
                  )}
                  for="route-outside"
                >
                  <RadioGroupItem
                    class="mt-1"
                    id="route-outside"
                    value="outside"
                  />
                  <span class="grid gap-0.5">
                    <span class="text-sm font-semibold text-foreground">
                      Outside company
                    </span>
                    <span
                      class={cn(
                        "text-sm leading-6 text-muted-foreground",
                        field.state.value === "outside" && "text-primary-ink"
                      )}
                    >
                      The company needs no Catalyst account. Enter its name and
                      address.
                    </span>
                  </span>
                </Label>
              </RadioGroup>
              {#if errorFor("route")}
                <Field.Error>{errorFor("route")}</Field.Error>
              {/if}
            </Field.Set>
          {/snippet}
        </folderForm.Field>

        {#if folderValues.current.route === "outside"}
          <div class="grid gap-3 sm:grid-cols-2">
            <folderForm.Field name="outsideCompanyName">
              {#snippet children(field)}
                <div class="grid gap-1.5">
                  <Label class="text-sm font-normal" for="outside-name">Outside company name</Label>
                  <Input
                    aria-describedby={errorFor("outsideCompanyName")
                      ? "outside-name-error"
                      : undefined}
                    aria-invalid={errorFor("outsideCompanyName") ? "true" : undefined}
                    id="outside-name"
                    name={field.name}
                    value={field.state.value}
                    onblur={field.handleBlur}
                    oninput={(event) => field.handleChange(event.currentTarget.value)}
                  />
                  {#if errorFor("outsideCompanyName")}
                    <p
                      class="text-sm font-normal text-destructive"
                      id="outside-name-error"
                      role="alert"
                    >
                      {errorFor("outsideCompanyName")}
                    </p>
                  {/if}
                </div>
              {/snippet}
            </folderForm.Field>
            <folderForm.Field name="outsideCompanyAddress">
              {#snippet children(field)}
                <div class="grid gap-1.5">
                  <Label class="text-sm font-normal" for="outside-address">Outside company address</Label>
                  <Input
                    aria-describedby={errorFor("outsideCompanyAddress")
                      ? "outside-address-error"
                      : undefined}
                    aria-invalid={errorFor("outsideCompanyAddress") ? "true" : undefined}
                    id="outside-address"
                    name={field.name}
                    value={field.state.value}
                    onblur={field.handleBlur}
                    oninput={(event) => field.handleChange(event.currentTarget.value)}
                  />
                  {#if errorFor("outsideCompanyAddress")}
                    <p
                      class="text-sm font-normal text-destructive"
                      id="outside-address-error"
                      role="alert"
                    >
                      {errorFor("outsideCompanyAddress")}
                    </p>
                  {/if}
                </div>
              {/snippet}
            </folderForm.Field>
          </div>
        {/if}
      </section>

      <section aria-label="The three items" class="space-y-4">
        <div class="space-y-1">
          <h2 class="text-base font-semibold text-foreground">2. Add the three items</h2>
          <p class="max-w-[65ch] text-sm leading-6 text-muted-foreground">
            One file for each item. Save the draft to add the other papers on
            another day. The school keeps the signed and sealed paper copies. A
            download or a template is not a signature.
          </p>
        </div>
        <div class="grid gap-8">
          {#if clearance?.state === "returned"}
            <Banner class="border-0"
              description={latest?.returnReason ?? "The adviser named an item to correct."}
              title="The adviser returned this copy"
              tone="error"
            />
          {/if}
          {#each folderSlotMarkers as row (row.field)}
            {@const rule = clearanceDocumentRules.find(
              (item) => item.field === row.field
            )}
            {@const template = rule ? templateFor(rule.templateKind) : null}
            {#if rule}
              <div class="grid gap-3">
                <div class="flex flex-wrap items-start justify-between gap-2">
                  <div class="grid gap-0.5">
                    <h3 class="text-base font-semibold text-foreground">
                      {rule.label}
                    </h3>
                    <p class="max-w-[65ch] text-sm leading-6 text-muted-foreground">
                      {rule.rule}
                    </p>
                  </div>
                  {#if template}
                    <Button
                      href={template.file.href}
                      size="sm"
                      variant="outline"
                    >
                      <DownloadIcon class="size-4" aria-hidden="true" />
                      Open the template
                    </Button>
                  {:else}
                    <Button href="/student/templates" size="sm" variant="outline">
                      Read the forms
                    </Button>
                  {/if}
                </div>

                {#if slotSavedFile(row.field) && !slots[row.field].pickerOpen}
                  {@const saved = slots[row.field].saved}
                  <div class="flex flex-wrap items-center justify-between gap-3">
                    <div class="flex min-w-0 items-center gap-3">
                      <span
                        class="flex size-12 shrink-0 items-center justify-center rounded-lg bg-muted"
                      >
                        <FileTextIcon
                          class="size-5 text-muted-foreground"
                          aria-hidden="true"
                        />
                      </span>
                      <div class="min-w-0">
                        <p class="truncate text-sm text-foreground">
                          {saved?.fileName}
                        </p>
                        <p class="text-sm text-muted-foreground">
                          Saved in your draft
                          {#if saved}
                            · {formatSize(saved.sizeBytes)}
                          {/if}
                        </p>
                      </div>
                    </div>
                    <div class="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onclick={() => openSlotPicker(row.field)}
                      >
                        Replace
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Remove ${slotFileName(row.field)}`}
                        onclick={() => removeSavedFile(row.field)}
                      >
                        <XIcon class="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  </div>
                {:else}
                  {#if slotSavedFile(row.field)}
                    <p class="text-sm text-muted-foreground">
                      The saved file stays until you choose a new one.
                    </p>
                  {/if}
                  <folderForm.Field name={row.field}>
                    {#snippet children(field)}
                      <FileUpload
                        value={field.state.value}
                        description={row.field === "companyAcceptance"
                          ? "One PDF, up to 10 MB. The company representative signs this form."
                          : row.field === "memorandum"
                            ? "One PDF, up to 10 MB. The signed MOA carries the attorney seal."
                            : "One PDF, up to 10 MB. The signed SCR carries the attorney seal and the guardian permission."}
                        error={errorFor(row.field)}
                        id={row.field === "companyAcceptance"
                          ? "company-acceptance"
                          : row.field === "memorandum"
                            ? "moa"
                            : "scr"}
                        label={row.field === "companyAcceptance"
                          ? "Company acceptance form file"
                          : row.field === "memorandum"
                            ? "MOA file"
                            : "SCR file"}
                        name={field.name}
                        onSelect={(file) => {
                          field.handleChange(file);
                          onSlotSelect(row.field, file);
                        }}
                      />
                    {/snippet}
                  </folderForm.Field>
                {/if}

                {#if !slots[row.field].file && slotSavedFile(row.field)}
                  <input name={row.marker} type="hidden" value="draft" />
                {/if}
              </div>
            {/if}
          {/each}
        </div>
      </section>

      <section aria-labelledby="draft-heading" class="space-y-4">
        <div class="space-y-1">
          <h2 id="draft-heading" class="text-base font-semibold text-foreground">
            3. Save the draft
          </h2>
          <p class="max-w-[65ch] text-sm leading-6 text-muted-foreground">
            Keep the papers you hold now. Add the rest on another day. A draft
            is not a submission, and it never sends on its own.
          </p>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-3">
          <div class="grid gap-1">
            {#if savedAt}
              <p
                class="text-sm font-normal text-success"
                data-testid="draft-status"
              >
                Draft saved · {formatManilaDateTime(savedAt)}
              </p>
              <p class="text-sm leading-6 text-muted-foreground">
                The files kept in your draft stay on your account.
              </p>
            {:else}
              <p class="text-sm font-normal text-muted-foreground">
                No draft is saved yet.
              </p>
              <p class="text-sm leading-6 text-muted-foreground">
                A save answers here only after the school record holds it.
              </p>
            {/if}
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <Button
              disabled={sending || savingDraft}
              formaction="?/saveDraft"
              type="submit"
              variant="outline"
            >
              <SaveIcon class="size-4" aria-hidden="true" />
              {savingDraft ? "Saving the draft..." : "Save draft"}
            </Button>
            {#if savedAt}
              <Button
                disabled={sending || savingDraft}
                formaction="?/removeDraft"
                type="submit"
                variant="ghost"
              >
                Remove the saved draft
              </Button>
            {/if}
          </div>
        </div>
      </section>

      <FormActions class="sm:flex-wrap">
        <UndoBar
          bind:open={undoOpen}
          class="order-1 sm:order-0 sm:basis-full"
          inline
          message={undo ? `${undo.fileName} removed. It is not sent.` : ""}
          onUndo={undoRemoval}
          onDismiss={() => {
            undo = null;
          }}
        />
        <p class="text-sm leading-6 text-muted-foreground sm:mr-auto sm:max-w-md">
          One send covers all three items. Valid files stay here if one file
          needs a correction.
        </p>
        <LoadingButton
          disabled={sending || savingDraft || unknown}
          loading={sending}
          loadingLabel="Sending the folder..."
          type="submit"
        >
          <FolderUpIcon class="size-4" aria-hidden="true" />
          Send the full folder
        </LoadingButton>
      </FormActions>
    </form>
  {:else if clearance?.state === "cleared"}
    <section aria-labelledby="next-step-heading" class="max-w-[40rem] space-y-4">
      <div class="space-y-1">
        <h2 id="next-step-heading" class="text-base font-semibold text-foreground">
          Next step
        </h2>
        <p class="max-w-[65ch] text-sm leading-6 text-muted-foreground">
          Keep private notes during the week, then report each week for the
          supervisor signature.
        </p>
      </div>
      <div class="flex flex-wrap gap-2">
        <Button href="/student/war">Open weekly reports</Button>
        <Button href="/student/journal" variant="outline">Open the journal</Button>
      </div>
    </section>
  {/if}
</div>
