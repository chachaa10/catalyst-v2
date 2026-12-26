<script lang="ts">
  import type { PostingDetail, ProgramOption } from "@catalyst-v2/core/internships";
  import { allowanceCategoryLabels } from "@catalyst-v2/core/internships-client";

  import { formatStudentDate } from "#lib/features/student/format.ts";

  interface Props {
    posting: PostingDetail;
    programs: readonly ProgramOption[];
  }

  let { posting, programs }: Props = $props();
  const terms = $derived(posting.publication);

  const eligiblePrograms = $derived(
    programs.filter((program) => terms?.programIds.includes(program.id))
  );
</script>

{#if terms}
  <article class="grid gap-4">
    <div>
      <h3 class="text-lg font-semibold">{posting.title || "Untitled internship"}</h3>
      <p class="text-sm text-muted-foreground">{posting.companyName}{terms.department ? ` · ${terms.department}` : ""} · Onsite</p>
    </div>
    <dl class="grid gap-3 sm:grid-cols-2">
      <div>
        <dt class="text-sm text-muted-foreground">Allowance</dt>
        <dd>{terms.allowanceCategory ? allowanceCategoryLabels[terms.allowanceCategory] : "Choose a classification"}</dd>
      </div>
      <div>
        <dt class="text-sm text-muted-foreground">Application deadline</dt>
        <dd>{terms.deadline ? formatStudentDate(terms.deadline) : "Choose a deadline"}</dd>
      </div>
      {#if terms.expectedStart}
        <div>
          <dt class="text-sm text-muted-foreground">Expected start</dt>
          <dd>{formatStudentDate(terms.expectedStart)}</dd>
        </div>
      {/if}
      <div>
        <dt class="text-sm text-muted-foreground">Eligible programs</dt>
        <dd>{terms.eligibleAllPrograms ? "All programs" : eligiblePrograms.map((program) => program.code).join(", ") || "Select programs"}</dd>
      </div>
      <div>
        <dt class="text-sm text-muted-foreground">Reapplication</dt>
        <dd>{terms.allowReapply ? "Allowed" : "Unavailable"}</dd>
      </div>
    </dl>
    {#if terms.applicationRequirements.length > 0}
      <div>
        <h4 class="font-medium">Additional application files</h4>
        <ul class="list-disc pl-5">
          {#each terms.applicationRequirements as requirement (requirement.key)}
            <li>{requirement.label}</li>
          {/each}
        </ul>
      </div>
    {/if}
    {#if terms.branches.length > 0}
      <div>
        <h4 class="font-medium">Onsite workplaces</h4>
        <ul class="list-disc pl-5">
          {#each terms.branches as branch (branch.id)}
            <li>{branch.address} · Target {branch.target}</li>
          {/each}
        </ul>
      </div>
    {/if}
    {#if terms.skills.length > 0}
      <div>
        <h4 class="font-medium">Skills</h4>
        <ul class="list-disc pl-5">
          {#each terms.skills as skill (skill.slug)}
            <li>{skill.name} · {skill.type === "required" ? "Required" : "Preferred"}</li>
          {/each}
        </ul>
      </div>
    {/if}
    <p class="whitespace-pre-line">{posting.description}</p>
    {#if terms.responsibilities}
      <div>
        <h4 class="font-medium">Responsibilities</h4>
        <p class="whitespace-pre-line">{terms.responsibilities}</p>
      </div>
    {/if}
    {#if posting.conditions}
      <div>
        <h4 class="font-medium">Qualifications</h4>
        <p class="whitespace-pre-line">{posting.conditions}</p>
      </div>
    {/if}
  </article>
{/if}
