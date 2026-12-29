export { deactivateExpiredGraduates } from "./application/graduate-access";

export {
  IdentityConflictError,
  IdentityDatabaseError,
  IdentityForbiddenError,
  IdentityNotFoundError,
  IdentityValidationError,
  identityConflictError,
  identityDatabaseError,
  identityErrorFromIdentity,
  identityForbiddenError,
  identityNotFoundError,
  identityValidationError,
  isIdentityError,
} from "./application/identity-errors";

export type {
  IdentityConflictReason,
  IdentityDatabaseReason,
  IdentityError,
  IdentityForbiddenReason,
  IdentityNotFoundReason,
  IdentityValidationReason,
} from "./application/identity-errors";

export type { Actor } from "@core/shared/actor";

export type { Role, ScopeType } from "@core/shared/roles";

export { roles, scopeTypes } from "@core/shared/roles";

export type { AuthorizeInput, Can, RecordScope } from "./application/authorize";

export {
  authorize,
  getActorGrants,
  grantsForActor,
} from "./application/authorize";

export type { AssignRoleInput } from "./application/assign-role";

export { assignRole } from "./application/assign-role";

export { getActor } from "./application/get-actor";

export { acknowledgeTerms, termsAcknowledgement } from "./application/terms";

export type { AcknowledgeTermsInput } from "./application/terms";

export type { BuiltInCopy, TermsSection } from "./domain/built-in-copy";

export { builtInPrivacyNotice, builtInTerms } from "./domain/built-in-copy";

export type {
  AcknowledgementSnapshot,
  ApprovedCopy,
  TermsAcknowledgement,
  TermsHold,
} from "./domain/terms-policy";

export {
  buildTermsAcknowledgement,
  builtInUpdated,
  builtInVersion,
  completeCopyWordCount,
  isCompleteCopy,
  stampCopy,
  termsHoldToken,
  wordsIn,
} from "./domain/terms-policy";

export {
  listPermissionMatrix,
  savePermissionGroup,
  savePermissionMatrix,
} from "./application/permission-matrix";

export type {
  PermissionAction,
  PermissionGrant,
  PermissionGrantRow,
  PermissionResource,
} from "./domain/permissions";

export {
  allGrantKeys,
  blocksAdminLockout,
  defaultGrantsFor,
  grantKey,
  grantKeysForResource,
  isPermissionAction,
  isPermissionResource,
  lockoutCriticalGrants,
  permissionActions,
  permissionResources,
} from "./domain/permissions";

export type {
  GrantKey,
  NewRoleAssignment,
  RoleAssignment,
} from "./domain/role-assignment";

export {
  deactivateAccount,
  inviteStaff,
  listStaffAccounts,
  reactivateAccount,
} from "./application/staff-accounts";

export type {
  AccountTargetInput,
  InviteStaffInput,
  ListStaffAccountsInput,
} from "./application/staff-accounts";

export type {
  NewInvitation,
  StaffAccount,
  StaffAccountDetail,
  StaffAccountState,
  StaffInvitation,
  StaffRole,
} from "./domain/staff";

export {
  activeAdminCap,
  invitationRoles,
  invitationTtlHours,
  isStaffRole,
  reasonMaxLength,
  reasonMinLength,
  staffRoles,
} from "./domain/staff";

export {
  acknowledgeTermsSchema,
  actorSchema,
  assignRoleSchema,
  deactivateAccountSchema,
  inviteStaffSchema,
  permissionGrantSchema,
  roleSchema,
  savePermissionMatrixSchema,
  scopeTypeSchema,
  staffRoleSchema,
  termsAcknowledgementSchema,
} from "./identity.contract";

export type {
  AcknowledgeTermsPayload,
  AssignRolePayload,
  DeactivateAccountPayload,
  InviteStaffPayload,
  SavePermissionMatrixPayload,
  TermsAcknowledgementPayload,
} from "./identity.contract";

export { validateRoleScope } from "./domain/role-policy";

export type {
  AccountSecurityView,
  AccountSessionView,
  RevokeOthersSummary,
  RevokedSessionSummary,
} from "./domain/security-account";

export {
  readAccountSecurity,
  revokeAccountSession,
  revokeOtherAccountSessions,
} from "./application/security-account";

export { AdviserDeactivationGuard } from "./application/ports/adviser-deactivation-guard";

export { RepresentativeDeactivationContinuity } from "./application/ports/representative-deactivation-continuity";

export type {
  RepresentativeDeactivationContinuityContract,
  RepresentativeVacancyOutcome,
} from "./application/ports/representative-deactivation-continuity";

export type { AdviserDeactivationGuardContract } from "./application/ports/adviser-deactivation-guard";

export { AuditorDeactivationContinuity } from "./application/ports/auditor-deactivation-continuity";

export type {
  AuditorDeactivationContinuityContract,
  AuditorDeactivationRelease,
} from "./application/ports/auditor-deactivation-continuity";

export { DenialAuditWriter } from "./application/ports/denial-audit-writer";

export type { DenialAuditWriterContract } from "./application/ports/denial-audit-writer";

export { IdentityRepository } from "./application/ports/identity-repository";

export { AuthorityAccountWorkflow } from "./application/ports/authority-account-workflow";

export type {
  AuthorityAccountContact,
  AuthorityAccountIdentity,
  AuthorityAccountWorkflowContract,
} from "./application/ports/authority-account-workflow";

export type { IdentityRepositoryContract } from "./application/ports/identity-repository";

export { validatePasswordChange } from "./application/security-password";

export type {
  PasswordChangeFieldReason,
  PasswordChangeFields,
  PasswordChangeProblem,
  PasswordChangeReady,
  PasswordChangeResult,
} from "./application/security-password";

export { activateInvitation } from "./application/activation";

export { dispatchInvitation } from "./application/invitation-delivery";

export { reissueInvitation } from "./application/reissue-invitation";

export {
  issueRecovery,
  replaceRecoveryPassword,
} from "./application/assisted-recovery";

export { DeploymentFailed, deployAdmin } from "./application/deployment-admin";

export type { DeployAdminInput } from "./application/deployment-admin";

export { updateDisplayName } from "./application/account-profile";

export type { UpdateDisplayNameInput } from "./application/account-profile";

export {
  clearMfaEnrollmentSetup,
  loadMfaEnrollmentSetup,
  saveMfaEnrollmentSetup,
} from "./application/mfa-enrollment-setup";

export type {
  LoadMfaEnrollmentSetupInput,
  SaveMfaEnrollmentSetupInput,
} from "./application/mfa-enrollment-setup";
