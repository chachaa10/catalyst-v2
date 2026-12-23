export {
  EmailQueue,
  createEmailQueue,
  emailOutcomeLastError,
  emailQueueRetryDecision,
} from "./application/email-queue";

export type {
  EmailDeliveryOutcome,
  EmailQueueServiceContract,
  EmailRetryClass,
} from "./application/email-queue";

export { EmailQueueRepository } from "./application/ports/email-queue-repository";

export { relayEmailJobs } from "./application/relay-email-jobs";

export type { EmailJobSendResult } from "./application/relay-email-jobs";

export type {
  EmailQueueClaimInput,
  EmailQueueJobRecord,
  EmailQueueJobStatus,
  EmailQueueOutcomeInput,
  EmailQueueReleaseInput,
  EmailQueueRepositoryContract,
} from "./application/ports/email-queue-repository";
