<script lang="ts">
	import type { DiscoveryCriteria } from "@catalyst-v2/core/internships";

	interface Props {
		criteria: DiscoveryCriteria;
	}

	let { criteria }: Props = $props();
</script>

<input type="hidden" name="allowance" value={criteria.allowance} />
<input type="hidden" name="closing" value={criteria.closing} />
<input type="hidden" name="eligibility" value={criteria.eligibility} />
<input type="hidden" name="industry" value={criteria.industry} />
<input type="hidden" name="location" value={criteria.location} />
<input type="hidden" name="program" value={criteria.program} />
<input type="hidden" name="q" value={criteria.q} />
<input type="hidden" name="schedule" value={criteria.schedule} />
{#each criteria.skills as skill (skill)}
	<input type="hidden" name="skills" value={skill} />
{/each}
<input type="hidden" name="sort" value={criteria.sort} />
<input type="hidden" name="startFrom" value={criteria.startFrom} />
<input type="hidden" name="startTo" value={criteria.startTo} />
<input type="hidden" name="tab" value={criteria.tab} />
