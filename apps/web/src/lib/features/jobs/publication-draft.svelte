<script lang="ts">
  import { enhance } from "$app/forms";
  import type { SubmitFunction } from "$app/forms";
  import type { CompanyLocationOption, PostingDetail, ProgramOption } from "@catalyst-v2/core/internships";
  import { allowanceCategoryLabels, jobMatchingSkillsForPrograms } from "@catalyst-v2/core/internships-client";
  import { onDestroy } from "svelte";

  import { Button } from "#lib/components/ui/button/index.js";
  import { Checkbox } from "#lib/components/ui/checkbox/index.js";
  import { Input } from "#lib/components/ui/input/index.js";
  import { Label } from "#lib/components/ui/label/index.js";
  import * as NativeSelect from "#lib/components/ui/native-select/index.js";
  import { Textarea } from "#lib/components/ui/textarea/index.js";
  import { settle } from "#lib/settle.ts";

  interface Props {
    applicationRequirements?: readonly { instructions: string | null; key: string; label: string }[];
    locations: readonly CompanyLocationOption[];
    programs: readonly ProgramOption[];
    posting: PostingDetail;
    skills: readonly { name: string; slug: string }[];
    preview: () => void;
    onEdit: () => void;
  }

  let { applicationRequirements = [], locations, programs, posting, skills, preview, onEdit }: Props = $props();
  let draft = $derived(posting.publication);

  const selectedProgramIds = $derived(
    draft?.eligibleAllPrograms
      ? []
      : (draft?.programIds ?? [posting.programId])
  );

  const suggestedSkillSlugs = $derived(
    new Set(jobMatchingSkillsForPrograms(selectedProgramIds))
  );

  const orderedSkills = $derived(
    skills.toSorted(
      (left, right) =>
        Number(suggestedSkillSlugs.has(right.slug)) -
        Number(suggestedSkillSlugs.has(left.slug))
    )
  );

  let formElement: HTMLFormElement;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let pending = $state(false);
  let dirty = $state(false);
  let feedback = $state("");

  const queueSave = () => {
    dirty = true;
    onEdit();
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!pending && dirty) {formElement.requestSubmit();}
    }, 900);
  };

  onDestroy(() => clearTimeout(timer));

  const save: SubmitFunction = ({ cancel, submitter }) => {
    if (pending) {
      cancel();

      return;
    }

    const showPreview = submitter?.getAttribute("value") === "preview";
    clearTimeout(timer);
    pending = true;
    dirty = false;
    feedback = "";

    return async ({ result, update }) => {
      const outcome = await settle(() => update({ reset: false, refreshAll: !dirty }));
      pending = false;

      if (outcome.ok && result.type === "success") {
        feedback = "Draft saved";

        if (showPreview && !dirty) {preview();}
      } else if (!outcome.ok || result.type === "error") {
        feedback = "Could not save the draft. Try again.";
      }

      if (dirty) {queueSave();}
    };
  };
</script>

<form class="grid gap-4" method="POST" action="?/saveDraft" bind:this={formElement} use:enhance={save} oninput={queueSave}>
  <div class="grid gap-4 sm:grid-cols-2">
    <div class="grid gap-2">
      <Label for="branch-title">Position title</Label>
      <Input id="branch-title" name="title" maxlength={140} value={posting.title} />
    </div>
    <div class="grid gap-2">
      <Label for="branch-department">Department (optional)</Label>
      <Input id="branch-department" name="department" maxlength={120} value={draft?.department ?? ""} />
    </div>
    <div class="grid gap-2">
      <Label for="branch-deadline">Application deadline</Label>
      <Input id="branch-deadline" name="deadline" type="date" value={draft?.deadline ?? ""} />
    </div>
    <div class="grid gap-2">
      <Label for="branch-start">Expected start (optional)</Label>
      <Input id="branch-start" name="expectedStart" type="date" value={draft?.expectedStart ?? ""} />
    </div>
    <div class="grid gap-2">
      <Label for="branch-allowance">Allowance classification</Label>
      <NativeSelect.Root id="branch-allowance" name="allowanceCategory" value={draft?.allowanceCategory ?? ""} class="w-full">
        <NativeSelect.Option value="">Choose a classification</NativeSelect.Option>
        {#each Object.entries(allowanceCategoryLabels) as [value, label] (value)}
          <NativeSelect.Option {value}>{label}</NativeSelect.Option>
        {/each}
      </NativeSelect.Root>
    </div>
  </div>
  <div class="grid gap-2">
    <Label for="branch-description">Description</Label>
    <Textarea id="branch-description" name="description" rows={4} maxlength={4000} value={posting.description} />
  </div>
  <div class="grid gap-2">
    <Label for="branch-responsibilities">Responsibilities</Label>
    <Textarea id="branch-responsibilities" name="responsibilities" rows={3} maxlength={3000} value={draft?.responsibilities ?? ""} />
  </div>
  <div class="grid gap-2">
    <Label for="branch-qualifications">Qualifications (optional)</Label>
    <Textarea id="branch-qualifications" name="qualifications" rows={3} maxlength={2000} value={posting.conditions ?? ""} />
  </div>

  <fieldset class="grid gap-2">
    <legend class="mb-1 font-medium">Registered onsite workplaces</legend>
    <p class="text-sm text-muted-foreground">Enter a positive target for each workplace to include.</p>
    {#each locations as location (location.id)}
      <div class="grid items-center gap-2 sm:grid-cols-[1fr_8rem]">
        <Label for={`target-${location.id}`}>Target for {location.address} (optional)</Label>
        <Input id={`target-${location.id}`} name={`target-${location.id}`} type="number" min={1} max={500}
          value={draft?.branches.find((branch) => branch.locationId === location.id)?.target ?? ""} />
      </div>
    {/each}
  </fieldset>

  <fieldset class="grid gap-2">
    <legend class="mb-1 font-medium">Program eligibility</legend>
    <Label class="flex gap-2">
      <Checkbox name="eligibleAllPrograms" checked={draft?.eligibleAllPrograms ?? false} onCheckedChange={queueSave} />
      Allow all programs
    </Label>
    {#each programs as program (program.id)}
      <Label class="flex gap-2">
        <Checkbox name="programId" value={program.id} checked={draft?.programIds.includes(program.id) ?? posting.programId === program.id} onCheckedChange={queueSave} />
        {program.code} — {program.name}
      </Label>
    {/each}
  </fieldset>

  {#if applicationRequirements.length > 0}
    <fieldset class="grid gap-2">
      <legend class="mb-1 font-medium">Additional school-approved application files</legend>
      <p class="text-sm text-muted-foreground">The school requires a resume and applies its endorsement setting. Select extra items from the school catalog. Later changes preserve submitted application versions.</p>
      {#each applicationRequirements as requirement (requirement.key)}
        <Label class="flex gap-2">
          <Checkbox
            name="requirement"
            value={requirement.key}
            checked={draft?.applicationRequirements?.some((item) => item.key === requirement.key) ?? false}
            onCheckedChange={queueSave}
          />
          {requirement.label}
        </Label>
      {/each}
    </fieldset>
  {/if}

  {#if orderedSkills.length > 0}
    <details class="grid gap-2">
      <summary class="font-medium">Skills (optional)</summary>
      <p class="text-sm text-muted-foreground">
        Skills for the selected programs and general work skills appear first.
      </p>
      {#each orderedSkills as skill (skill.slug)}
        <div class="mt-2 grid items-center gap-2 sm:grid-cols-[1fr_12rem]">
          <Label for={`skill-${skill.slug}`}>
            {skill.name} (optional)
            {#if suggestedSkillSlugs.has(skill.slug)}
              <span class="text-xs text-muted-foreground">Suggested</span>
            {/if}
          </Label>
          <NativeSelect.Root
            id={`skill-${skill.slug}`}
            name={`skill-${skill.slug}`}
            value={draft?.skills.find(({ slug }) => slug === skill.slug)?.type ?? ""}
          >
            <NativeSelect.Option value="">No preference</NativeSelect.Option>
            <NativeSelect.Option value="required">Required</NativeSelect.Option>
            <NativeSelect.Option value="preferred">Preferred</NativeSelect.Option>
          </NativeSelect.Root>
        </div>
      {/each}
    </details>
  {/if}

  <Label class="flex gap-2">
    <Checkbox name="allowReapply" checked={draft?.allowReapply ?? true} onCheckedChange={queueSave} />
    Allow reapplication (optional)
  </Label>
  <div class="flex flex-wrap items-center gap-2">
    <Button type="submit" disabled={pending} aria-busy={pending}>
      {pending ? "Saving draft…" : "Save draft"}
    </Button>
    <Button type="submit" variant="outline" name="view" value="preview" disabled={pending}>
      Preview posting
    </Button>
    <p class="text-sm text-muted-foreground" role="status">{feedback}</p>
  </div>
</form>
