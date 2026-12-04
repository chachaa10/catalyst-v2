# Internship matching proposal

Status: Not implemented. The [schema](../../../packages/db/prisma/schema/matching.prisma) has supporting records. It does not implement ranking or promise a release.

The panel asked for faster student discovery, not allocation (SYS-DD-019). Rank eligible postings only. Keep unranked browsing available and recheck eligibility against the [current application policy](../../../packages/core/src/modules/applications/domain/application-policy.ts) before implementation. Employer applicant ranking is deferred.

Use a deterministic weighted score rather than a learned model (SYS-DD-020). Starting weights: skills 50, location 15, work mode 10, date fit 15, and freshness 10. Renormalize weights when data is missing. The proposed bands are Strong (80–100), Good (60–79), and Possible (below 60).

Show students the band, up to two strengths, and one gap, not the raw score. Do not present a match as a slot or an offer. With no skills, use the other available factors and keep the label Possible until the student adds three skills. With no skill catalog, fall back to newest first. The school owns the controlled skill list and needs to supply it before rollout.
