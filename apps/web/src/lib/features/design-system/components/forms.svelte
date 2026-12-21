<script lang="ts">
	import { toast } from "svelte-sonner";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Checkbox from "#lib/components/ui/checkbox/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import * as InputGroup from "#lib/components/ui/input-group/index.js";
	import * as InputOTP from "#lib/components/ui/input-otp/index.js";
	import { Label } from "#lib/components/ui/label/index.js";
	import * as RadioGroup from "#lib/components/ui/radio-group/index.js";
	import * as Select from "#lib/components/ui/select/index.js";
	import { Slider } from "#lib/components/ui/slider/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { Switch } from "#lib/components/ui/switch/index.js";
	import { Textarea } from "#lib/components/ui/textarea/index.js";
	import type { DesignSystemCatalogModel, DemoSnippet, HeadSnippet } from "@/lib/features/design-system/model.svelte.js";

	let { demo, head, model = $bindable() }: { demo: DemoSnippet; head: HeadSnippet; model: DesignSystemCatalogModel } = $props();
</script>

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
				<Select.Root type="single" bind:value={model.selectValue}>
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
					<Checkbox.Root id="ds-terms" bind:checked={model.checkboxChecked} />
					<Label for="ds-terms">Accept terms and conditions</Label>
				</div>
				<RadioGroup.Root bind:value={model.radioValue} class="flex gap-4">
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
					<Switch id="ds-airplane" bind:checked={model.switchChecked} />
					<Label for="ds-airplane">Airplane mode</Label>
				</div>
			</div>
		{/snippet}

		{#snippet RenderSliderOtp()}
			<div class="grid gap-5">
				<div class="grid gap-2">
					<Label>Volume — {model.sliderValue}</Label>
					<Slider type="single" bind:value={model.sliderValue} min={0} max={100} step={1} />
				</div>
				<InputOTP.Root maxlength={6} bind:value={model.otpValue}>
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
			<form novalidate onsubmit={model.submitDemo} class="grid gap-3">
				<div class="grid gap-1.5">
					<Label for="ds-demo-name">Name</Label>
					<Input id="ds-demo-name" bind:value={model.demoName} placeholder="Required — try empty" />
				</div>
				<div class="grid gap-1.5">
					<Label for="ds-demo-email">Email</Label>
					<Input id="ds-demo-email" type="email" bind:value={model.demoEmail} placeholder="you@example.com" />
				</div>
				<div class="flex gap-2">
					<Button type="submit" disabled={model.submitting}>
						{#if model.submitting}<Spinner />{/if}
						{model.submitting ? "Saving…" : "Save"}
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
