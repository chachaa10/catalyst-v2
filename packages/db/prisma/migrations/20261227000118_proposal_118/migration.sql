CREATE TABLE proposal_reviews (
  reference TEXT NOT NULL,
  revision INTEGER NOT NULL,
  auditor_id BIGINT NOT NULL REFERENCES users(id),
  source TEXT NOT NULL,
  notes TEXT NOT NULL,
  evidence TEXT NOT NULL,
  PRIMARY KEY (reference, revision),
  FOREIGN KEY (reference, revision) REFERENCES registration_versions(reference, revision)
);
