<!-- ste-disable-next-line paragraph-length -->
<script lang="ts">
  import RoleDashboard from "../../../components/role-dashboard.svelte"
  import type { PageProps } from "./$types"

  let { data }: PageProps = $props()

  const cards = [
    { description: "Assigned to you.", label: "Section courses", value: "0" },

    { description: "In your section courses.", label: "Students", value: "0" },

    { description: "Assigned to you.", label: "Placements", value: "0" },

    { description: "Wait for your approval.", label: "Reports to review", value: "0" },
  ]

  const quickActions = [
    { description: "Read the report after the employer comments.", label: "Approve a weekly report", planned: true },

    { description: "Submit one evaluation for an assigned placement.", label: "Submit an evaluation", planned: true },

    { description: "Confirm completion after the employer confirmation.", label: "Confirm completion", planned: true },

    { description: "Read the workload report for your section courses.", label: "Review your workload", planned: true },
  ]

  const planned = [
    "Section course students and placements.",

    "Weekly report approval after the employer comment.",

    "Adviser evaluation and completion decisions.",

    "Adviser workload report.",
  ]
</script>

<svelte:head>
  <title>Adviser dashboard · Catalyst</title>
  <meta name="description" content="Your sections, students, placements, and reports." />
</svelte:head>

<RoleDashboard
  cards={cards}
  description="Your assigned sections, students, placements, and reports."
  eyebrow="OJT adviser"
  planned={planned}
  quickActions={quickActions}
  scopeLabel={data.actor.scopeType}
  scopeValue={data.actor.scopeId ?? "Not assigned"}
  title="Adviser dashboard"
/>
