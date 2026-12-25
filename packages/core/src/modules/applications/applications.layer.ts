import { Layer } from "effect";

import { ApplicationReviewPort } from "./application/ports/application-review-port";
import { ApplicationSubmissionPort } from "./application/ports/application-submission-port";
import { OfferManagementPort } from "./application/ports/offer-management-port";
import { PostingTakedownPort } from "./application/ports/posting-takedown-port";
import { StudentApplicationPort } from "./application/ports/student-application-port";
import { StudentDocumentPort } from "./application/ports/student-document-port";
import { StudentOfferPort } from "./application/ports/student-offer-port";
import { createPrismaApplicationsAdapter } from "./persistence/prisma-applications-repository";

export const ApplicationsLayer = Layer.suspend(() => {
  const adapter = createPrismaApplicationsAdapter();

  return Layer.mergeAll(
    Layer.succeed(
      ApplicationSubmissionPort,
      ApplicationSubmissionPort.of(adapter)
    ),
    Layer.succeed(ApplicationReviewPort, ApplicationReviewPort.of(adapter)),
    Layer.succeed(OfferManagementPort, OfferManagementPort.of(adapter)),
    Layer.succeed(PostingTakedownPort, PostingTakedownPort.of(adapter)),
    Layer.succeed(StudentApplicationPort, StudentApplicationPort.of(adapter)),
    Layer.succeed(StudentDocumentPort, StudentDocumentPort.of(adapter)),
    Layer.succeed(StudentOfferPort, StudentOfferPort.of(adapter))
  );
});
