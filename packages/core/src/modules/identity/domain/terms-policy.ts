interface PublishedTerms {
  readonly effectiveAt: Date;
  readonly publishedAt: Date;
  readonly version: string;
}

const compareTerms = (left: PublishedTerms, right: PublishedTerms) =>
  left.effectiveAt.getTime() - right.effectiveAt.getTime() ||
  left.publishedAt.getTime() - right.publishedAt.getTime() ||
  left.version.localeCompare(right.version, "en");

export const termsToAccept = <A extends PublishedTerms>(
  current: A | null,
  latestMaterial: A | null,
  latestAccepted: PublishedTerms | null
) => {
  if (latestAccepted === null) {
    return current;
  }

  if (
    latestMaterial !== null &&
    compareTerms(latestAccepted, latestMaterial) < 0
  ) {
    return current;
  }

  return null;
};
