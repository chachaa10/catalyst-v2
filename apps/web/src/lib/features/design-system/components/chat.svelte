<script lang="ts">
	import Sun01Icon from "@hugeicons/core-free-icons/Sun01Icon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import * as Attachment from "#lib/components/ui/attachment/index.js";
	import * as Bubble from "#lib/components/ui/bubble/index.js";
	import * as CodeBlock from "#lib/components/ui/code-block/index.js";
	import * as Message from "#lib/components/ui/message/index.js";
	import * as MessageScroller from "#lib/components/ui/message-scroller/index.js";
	import * as Questionnaire from "#lib/components/ui/questionnaire/index.js";
	import * as Trace from "#lib/components/ui/trace/index.js";
	import type { DemoSnippet, HeadSnippet } from "@/lib/features/design-system/model.svelte.js";

	let { demo, head }: { demo: DemoSnippet; head: HeadSnippet } = $props();

	const exampleCode = "const total = 42;\nconsole.log(total);";
</script>

		<section>
			{@render head("chat", "Chat and utility", "Conversation primitives from the registry: bubble, message, message scroller, attachment, code block, trace, and questionnaire.")}

			<div class="grid gap-4 lg:grid-cols-2">
				{@render demo("bubble / message", RenderBubble)}
				{@render demo("message-scroller", RenderScroller)}
				{@render demo("attachment / code-block", RenderAttachCode)}
				{@render demo("trace", RenderTrace)}
				{@render demo("questionnaire", RenderQuestionnaire)}
			</div>
		</section>

		{#snippet RenderBubble()}
			<div class="grid gap-3">
				<Bubble.Group>
					<Message.Root>
						<Message.Content>
							<Message.Header>You</Message.Header>
							<Bubble.Root variant="ghost">
								<Bubble.Content>Can you help me prepare for my OJT interview?</Bubble.Content>
							</Bubble.Root>
						</Message.Content>
					</Message.Root>
					<Message.Root align="end">
						<Message.Content>
							<Message.Header>Catalyst Assistant</Message.Header>
							<Bubble.Root>
								<Bubble.Content>Sure — let us review your resume and practice answers.</Bubble.Content>
							</Bubble.Root>
						</Message.Content>
					</Message.Root>
				</Bubble.Group>
			</div>
		{/snippet}

		{#snippet RenderScroller()}
			<MessageScroller.Provider>
				<MessageScroller.Root class="h-44">
					<MessageScroller.Viewport>
						<MessageScroller.Content>
							{#each ["First message", "Second message", "Third message", "Latest message"] as text (text)}
								<MessageScroller.Item>
									<Bubble.Root variant="ghost">
										<Bubble.Content>{text}</Bubble.Content>
									</Bubble.Root>
								</MessageScroller.Item>
							{/each}
						</MessageScroller.Content>
					</MessageScroller.Viewport>
					<MessageScroller.Button />
				</MessageScroller.Root>
			</MessageScroller.Provider>
		{/snippet}

		{#snippet RenderAttachCode()}
			<div class="grid gap-4">
				<Attachment.Group>
					<Attachment.Root>
						<Attachment.Media variant="icon"><HugeiconsIcon icon={Sun01Icon} /></Attachment.Media>
						<Attachment.Content>
							<Attachment.Title>resume.pdf</Attachment.Title>
							<Attachment.Description>248 KB</Attachment.Description>
						</Attachment.Content>
						<Attachment.Actions>
							<Attachment.Action aria-label="Remove attachment">
								<HugeiconsIcon icon={Sun01Icon} />
							</Attachment.Action>
						</Attachment.Actions>
					</Attachment.Root>
				</Attachment.Group>
				<CodeBlock.Root>
					<CodeBlock.Header>
						<CodeBlock.Title>example.ts</CodeBlock.Title>
						<CodeBlock.Actions>
							<CodeBlock.CopyButton value={exampleCode} />
						</CodeBlock.Actions>
					</CodeBlock.Header>
					<CodeBlock.Content code={exampleCode} lineNumbers />
				</CodeBlock.Root>
			</div>
		{/snippet}

		{#snippet RenderTrace()}
			<Trace.Root>
				<Trace.Line>
					<Trace.Icon><HugeiconsIcon icon={Sun01Icon} /></Trace.Icon>
					<Trace.Title>Fetched postings</Trace.Title>
					<Trace.Description>12 results in 84 ms</Trace.Description>
				</Trace.Line>
				<Trace.Line>
					<Trace.Icon><HugeiconsIcon icon={Sun01Icon} /></Trace.Icon>
					<Trace.Title>Ranked matches</Trace.Title>
					<Trace.Description>Top match score 0.92</Trace.Description>
				</Trace.Line>
			</Trace.Root>
		{/snippet}

		{#snippet RenderQuestionnaire()}
			<Questionnaire.Root>
				<Questionnaire.Progress />
				<Questionnaire.Item name="company-size">
					<Questionnaire.Title>Preferred company size?</Questionnaire.Title>
					<Questionnaire.Description>Helps rank matching postings.</Questionnaire.Description>
					<Questionnaire.Choices>
						<Questionnaire.Choice value="small">
							<Questionnaire.ChoiceDescription>1–50 people</Questionnaire.ChoiceDescription>
						</Questionnaire.Choice>
						<Questionnaire.Choice value="large">
							<Questionnaire.ChoiceDescription>500+ people</Questionnaire.ChoiceDescription>
						</Questionnaire.Choice>
					</Questionnaire.Choices>
					<Questionnaire.Actions>
						<Questionnaire.Skip>Skip</Questionnaire.Skip>
						<Questionnaire.Next>Continue</Questionnaire.Next>
					</Questionnaire.Actions>
				</Questionnaire.Item>
			</Questionnaire.Root>
		{/snippet}
