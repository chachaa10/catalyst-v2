<script lang="ts">
	import { enhance } from "$app/forms";
	import AlertCircleIcon from "@hugeicons/core-free-icons/AlertCircleIcon";
	import CheckmarkCircle01Icon from "@hugeicons/core-free-icons/CheckmarkCircle01Icon";
	import ComputerIcon from "@hugeicons/core-free-icons/ComputerIcon";
	import InformationCircleIcon from "@hugeicons/core-free-icons/InformationCircleIcon";
	import KeyRoundIcon from "@hugeicons/core-free-icons/KeyRoundIcon";
	import LockKeyholeIcon from "@hugeicons/core-free-icons/LockKeyholeIcon";
	import Logout01Icon from "@hugeicons/core-free-icons/Logout01Icon";
	import Mail01Icon from "@hugeicons/core-free-icons/Mail01Icon";
	import SecurityCheckIcon from "@hugeicons/core-free-icons/SecurityCheckIcon";
	import ShieldCheckIcon from "@hugeicons/core-free-icons/ShieldCheckIcon";
	import UserRoundIcon from "@hugeicons/core-free-icons/UserRoundIcon";
	import { HugeiconsIcon } from "@hugeicons/svelte";
	import type { AccountSecurityView } from "@catalyst-v2/core/identity";

	import ConfirmDialog from "#lib/components/shared/confirm-dialog.svelte";
	import FeedbackState from "#lib/components/shared/feedback-state.svelte";
	import StatusBadge from "#lib/components/shared/status-badge.svelte";
	import * as Alert from "#lib/components/ui/alert/index.js";
	import { Button } from "#lib/components/ui/button/index.js";
	import * as Card from "#lib/components/ui/card/index.js";
	import * as Field from "#lib/components/ui/field/index.js";
	import { Input } from "#lib/components/ui/input/index.js";
	import { Spinner } from "#lib/components/ui/spinner/index.js";
	import { formatStudentDateTime, studentStatusLabel } from "#lib/features/student/format.ts";
	import { settle } from "#lib/settle.ts";

	import { deviceLabel } from "./helpers.ts";
	import SignOutSessionDialog from "./sign-out-session-dialog.svelte";
	import type { SecurityActionData } from "./types.ts";

	interface Props {
		form: SecurityActionData | undefined;
		roleLabel?: string;
		security: AccountSecurityView;
	}

	let { form, roleLabel = "Student", security }: Props = $props();

	let passwordBusy = $state(false);

	const passwordForm = $derived(
		form?.intent === "changePassword" ? form : undefined
	);

	const passwordError = $derived(passwordForm?.error);
	const passwordFieldErrors = $derived(passwordForm?.fieldErrors ?? {});

	const passwordSaved = $derived(
		passwordError === undefined ? passwordForm?.saved : undefined
	);

	const revokeForm = $derived(
		form?.intent === "revokeSession" || form?.intent === "revokeOthers"
			? form
			: undefined
	);

	const revokeError = $derived(revokeForm?.error);

	const sessions = $derived(security.sessions);

	const otherSessions = $derived(
		sessions.filter((session) => !session.isCurrent)
	);
</script>

<div class="flex flex-col gap-6">
	<Card.Root>
		<Card.Header>
			<div class="flex items-start gap-3">
				<span
					class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink"
					aria-hidden="true"
				>
					<HugeiconsIcon icon={ShieldCheckIcon} class="size-4" />
				</span>
				<div class="min-w-0">
					<Card.Title class="text-base">Account security</Card.Title>
					<Card.Description>
						Your sign-in email, verification state, two-factor status and account status.
					</Card.Description>
				</div>
			</div>
		</Card.Header>
		<Card.Content class="flex flex-col gap-4">
			<dl class="grid gap-3 sm:grid-cols-2">
				<div class="rounded-lg bg-muted/40 px-3 py-2.5 sm:col-span-2">
					<dt
						class="flex items-center gap-1.5 text-xs font-semibold tracking-wide text-muted-foreground uppercase"
					>
						<HugeiconsIcon icon={Mail01Icon} class="size-3.5" aria-hidden="true" />
						Sign-in email
					</dt>
					<dd class="mt-1 text-sm break-all">{security.email}</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Email verification
					</dt>
					<dd class="mt-1.5">
						<StatusBadge
							label={security.emailVerified ? "Verified" : "Not verified"}
							tone={security.emailVerified ? "success" : "warning"}
						/>
					</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Two-factor authentication
					</dt>
					<dd class="mt-1.5">
						<StatusBadge
							label={security.twoFactorEnabled ? "Enabled" : "Not enabled"}
							tone={security.twoFactorEnabled ? "success" : "neutral"}
						/>
					</dd>
				</div>
				<div class="rounded-lg bg-muted/40 px-3 py-2.5">
					<dt class="text-xs font-semibold tracking-wide text-muted-foreground uppercase">
						Account status
					</dt>
					<dd class="mt-1.5">
						<StatusBadge
							label={security.status === "active"
								? "Active"
								: studentStatusLabel(security.status)}
							tone={security.status === "active" ? "active" : "neutral"}
						/>
					</dd>
				</div>
			</dl>

			{#if security.twoFactorEnabled}
				<Alert.Root class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink">
					<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
					<Alert.Title>Email verification is required</Alert.Title>
					<Alert.Description class="text-foreground/80">
						At every sign-in, we email a 6-digit code to your verified address. Keep access
						to that inbox. Email verification cannot be turned off.
					</Alert.Description>
				</Alert.Root>
			{:else}
				<Alert.Root class="border-state-warning-ink/30 bg-state-warning-soft text-state-warning-ink">
					<HugeiconsIcon icon={InformationCircleIcon} aria-hidden="true" />
					<Alert.Title>Email verification activates at your next sign-in</Alert.Title>
					<Alert.Description class="text-foreground/80">
						Sign in again to activate required email verification codes. You cannot turn
						email verification off.
					</Alert.Description>
				</Alert.Root>
			{/if}

			{#if roleLabel === "Student"}
				<div
					class="flex flex-wrap items-center justify-between gap-3 border-t border-border pt-3"
				>
					<p class="max-w-2xl text-sm text-muted-foreground">
						To change your sign-in email, send a correction request from My profile. Admin
						reviews the request. Verification of a new address is outside this release.
					</p>
					<Button
						href="/student/profile?section=personal"
						variant="outline"
						class="min-h-11"
					>
						<HugeiconsIcon icon={UserRoundIcon} data-icon="inline-start" aria-hidden="true" />
						Request email correction
					</Button>
				</div>
			{/if}
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<div class="flex items-start gap-3">
				<span
					class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-warning-soft text-state-warning-ink"
					aria-hidden="true"
				>
					<HugeiconsIcon icon={LockKeyholeIcon} class="size-4" />
				</span>
				<div class="min-w-0">
					<Card.Title class="text-base">Change password</Card.Title>
					<Card.Description>
						Use at least 8 characters with one number and one symbol. Changing your password
						keeps your other sessions signed in.
					</Card.Description>
				</div>
			</div>
		</Card.Header>
		<Card.Content class="flex flex-col gap-4">
			{#if passwordError}
				<Alert.Root variant="destructive">
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>Password not changed</Alert.Title>
					<Alert.Description>{passwordError}</Alert.Description>
				</Alert.Root>
			{/if}

			{#if passwordSaved}
				<Alert.Root
					class="border-state-success-ink/30 bg-state-success-soft text-state-success-ink"
				>
					<HugeiconsIcon icon={CheckmarkCircle01Icon} aria-hidden="true" />
					<Alert.Title>{passwordSaved.title}</Alert.Title>
					<Alert.Description class="text-foreground/80">{passwordSaved.text}</Alert.Description>
				</Alert.Root>
			{/if}

			<form
				novalidate
				method="POST"
				action="?/changePassword"
				class="flex flex-col gap-5"
				use:enhance={() => {
					passwordBusy = true;
					return async ({ formElement, result, update }) => {
						const outcome = await settle(() => update({ reset: false }));
						passwordBusy = false;
						if (!outcome.ok) {
							throw outcome.error;
						}
						if (result.type === "success") {
							formElement.reset();
						}
					};
				}}
			>
				<Field.FieldGroup class="grid gap-4 sm:grid-cols-2">
					<Field.Field
						class="sm:col-span-2"
						data-invalid={passwordFieldErrors["currentPassword"] !== undefined}
					>
						<Field.FieldLabel for="security-current-password">
							Current password
						</Field.FieldLabel>
						<Input
							id="security-current-password"
							name="currentPassword"
							type="password"
							autocomplete="current-password"
							required
							placeholder="Enter your current password"
							aria-invalid={passwordFieldErrors["currentPassword"] !== undefined}
						/>
						{#if passwordFieldErrors["currentPassword"]}
							<Field.FieldError>
								{passwordFieldErrors["currentPassword"]}
							</Field.FieldError>
						{/if}
					</Field.Field>

					<Field.Field
						data-invalid={passwordFieldErrors["newPassword"] !== undefined}
					>
						<Field.FieldLabel for="security-new-password">New password</Field.FieldLabel>
						<Input
							id="security-new-password"
							name="newPassword"
							type="password"
							autocomplete="new-password"
							required
							placeholder="Enter a new password"
							aria-invalid={passwordFieldErrors["newPassword"] !== undefined}
						/>
						<Field.FieldDescription>
							At least 8 characters with one number and one symbol.
						</Field.FieldDescription>
						{#if passwordFieldErrors["newPassword"]}
							<Field.FieldError>{passwordFieldErrors["newPassword"]}</Field.FieldError>
						{/if}
					</Field.Field>

					<Field.Field
						data-invalid={passwordFieldErrors["confirmPassword"] !== undefined}
					>
						<Field.FieldLabel for="security-confirm-password">
							Confirm new password
						</Field.FieldLabel>
						<Input
							id="security-confirm-password"
							name="confirmPassword"
							type="password"
							autocomplete="new-password"
							required
							placeholder="Repeat the new password"
							aria-invalid={passwordFieldErrors["confirmPassword"] !== undefined}
						/>
						{#if passwordFieldErrors["confirmPassword"]}
							<Field.FieldError>
								{passwordFieldErrors["confirmPassword"]}
							</Field.FieldError>
						{/if}
					</Field.Field>
				</Field.FieldGroup>

				<div class="border-t border-border pt-4">
					<Button
						type="submit"
						class="min-h-11 w-full sm:w-auto"
						disabled={passwordBusy}
						aria-busy={passwordBusy}
					>
						{#if passwordBusy}
							<Spinner data-icon="inline-start" aria-label="Changing password" />
							Changing password…
						{:else}
							<HugeiconsIcon
								icon={KeyRoundIcon}
								data-icon="inline-start"
								aria-hidden="true"
							/>
							Change password
						{/if}
					</Button>
				</div>
			</form>
		</Card.Content>
	</Card.Root>

	<Card.Root>
		<Card.Header>
			<div class="flex flex-wrap items-start justify-between gap-3">
				<div class="flex items-start gap-3">
					<span
						class="grid size-9 shrink-0 place-items-center rounded-lg bg-state-info-soft text-state-info-ink"
						aria-hidden="true"
					>
						<HugeiconsIcon icon={ComputerIcon} class="size-4" />
					</span>
					<div class="min-w-0">
						<Card.Title class="text-base">Active sessions</Card.Title>
						<Card.Description>
							Devices signed in to your account. This session is marked below. Sign out any
							other session you do not recognize.
						</Card.Description>
					</div>
				</div>
				{#if otherSessions.length > 0}
					<ConfirmDialog
						action="?/revokeOtherSessions"
						label="Sign out other sessions"
						title="Sign out other sessions?"
						description={`Sign out ${otherSessions.length} other active ${otherSessions.length === 1 ? "session" : "sessions"}? This session stays signed in. Other devices must sign in again.`}
						submitLabel="Sign out other sessions"
						variant="destructive"
					/>
				{/if}
			</div>
		</Card.Header>
		<Card.Content class="flex flex-col gap-4">
			{#if revokeError}
				<Alert.Root variant="destructive">
					<HugeiconsIcon icon={AlertCircleIcon} aria-hidden="true" />
					<Alert.Title>Session not signed out</Alert.Title>
					<Alert.Description>{revokeError}</Alert.Description>
				</Alert.Root>
			{/if}

			<p class="text-sm text-muted-foreground">
				{sessions.length} active {sessions.length === 1 ? "session" : "sessions"} ·
				{otherSessions.length} other
			</p>

			{#if sessions.length === 0}
				<FeedbackState
					kind="empty"
					title="No active sessions"
					description="No active sessions were found for this account. Sign in again to start a new session."
				/>
			{:else}
				<ul class="flex flex-col gap-3">
					{#each sessions as session (session.id)}
						<li
							class="rounded-xl border p-4 {session.isCurrent
								? 'border-state-info-ink bg-state-info-soft'
								: 'border-border bg-card'}"
						>
							<div class="flex flex-wrap items-start justify-between gap-3">
								<div class="flex min-w-0 items-start gap-3">
									<span
										class="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg {session.isCurrent
											? 'bg-state-info-ink text-background'
											: 'bg-muted text-muted-foreground'}"
										aria-hidden="true"
									>
										<HugeiconsIcon
											icon={session.isCurrent ? SecurityCheckIcon : ComputerIcon}
											class="size-4"
										/>
									</span>
									<div class="min-w-0">
										<div class="flex flex-wrap items-center gap-2">
											<p class="text-sm font-medium break-words">
												{deviceLabel(session.userAgent)}
											</p>
											{#if session.isCurrent}
												<StatusBadge label="This session" tone="active" />
											{/if}
										</div>
										<dl
											class="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-xs {session.isCurrent
												? 'text-foreground/80'
												: 'text-muted-foreground'}"
										>
											<div>
												<dt class="inline">IP address:</dt>
												<dd class="inline break-all tabular-nums">
													{session.ipAddress ?? "Not recorded"}
												</dd>
											</div>
											<div>
												<dt class="inline">Signed in:</dt>
												<dd class="inline tabular-nums">
													{formatStudentDateTime(session.createdAt)}
												</dd>
											</div>
											<div>
												<dt class="inline">Expires:</dt>
												<dd class="inline tabular-nums">
													{formatStudentDateTime(session.expiresAt)}
												</dd>
											</div>
										</dl>
									</div>
								</div>
								{#if session.isCurrent}
									<form method="POST" action="/logout" novalidate>
										<Button
											type="submit"
											variant="outline"
											class="min-h-11"
											aria-label="Sign out of this session"
										>
											<HugeiconsIcon
												icon={Logout01Icon}
												data-icon="inline-start"
												aria-hidden="true"
											/>
											Sign out
										</Button>
									</form>
								{:else}
									<SignOutSessionDialog
										device={deviceLabel(session.userAgent)}
										ipAddress={session.ipAddress}
										sessionId={session.id}
									/>
								{/if}
							</div>
						</li>
					{/each}
				</ul>
			{/if}
		</Card.Content>
	</Card.Root>
</div>
