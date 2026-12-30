import type { IdentityError } from "@core/modules/identity/application/identity-errors";
import { Context } from "effect";
import type { Effect } from "effect";

type WorkflowEffect<A> = Effect.Effect<A, IdentityError>;

export interface AuthorityAccountIdentity {
  readonly email: string;
  readonly id: string;
  readonly institutionId: string | null;
  readonly name: string;
  readonly role: string;
}

export interface AuthorityAccountContact {
  readonly email: string;
  readonly id: string;
  readonly role: string;
}

export interface AuthorityAccountWorkflowContract {
  readonly consumeAuthorityEmailProof: (input: {
    identifier: string;
    now: Date;
    value: string;
  }) => WorkflowEffect<boolean>;
  readonly deactivateRepresentativeAccount: (input: {
    userId: string;
  }) => WorkflowEffect<boolean>;
  readonly findAccountContact: (input: {
    userId: string;
  }) => WorkflowEffect<AuthorityAccountContact | null>;
  readonly findActiveAuthorityAccount: (input: {
    role: string;
    userId: string;
  }) => WorkflowEffect<AuthorityAccountIdentity | null>;
  readonly isEmailTaken: (input: {
    email: string;
    excludeUserId: string;
  }) => WorkflowEffect<boolean>;
  readonly issueAuthorityEmailProof: (input: {
    expiresAt: Date;
    identifier: string;
    now: Date;
    recentSince: Date;
    userId: string;
    value: string;
  }) => WorkflowEffect<boolean>;
  readonly lockActiveAuthorityAccount: (input: {
    institutionId: string;
    userId: string;
  }) => WorkflowEffect<AuthorityAccountIdentity | null>;
  readonly revokeAccountSessions: (input: {
    userId: string;
  }) => WorkflowEffect<number>;
  readonly updateAccountEmail: (input: {
    email: string;
    userId: string;
  }) => WorkflowEffect<void>;
  readonly updateAccountName: (input: {
    name: string;
    userId: string;
  }) => WorkflowEffect<void>;
}

export class AuthorityAccountWorkflow extends Context.Service<
  AuthorityAccountWorkflow,
  AuthorityAccountWorkflowContract
>()("catalyst-v2/identity/AuthorityAccountWorkflow") {}
