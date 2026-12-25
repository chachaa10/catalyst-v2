CREATE TABLE registration_desks (
 applicant_id bigint PRIMARY KEY REFERENCES users(id),
 draft text,
 search text,
 blocked boolean NOT NULL DEFAULT false
);
CREATE TABLE registration_versions (
 id bigserial PRIMARY KEY,
 reference text NOT NULL REFERENCES verification_requests(reference),
 company_id bigint NOT NULL REFERENCES companies(id),
 revision integer NOT NULL,
 payload text NOT NULL,
 submitted_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(reference,revision)
);
CREATE INDEX registration_versions_company_id_idx ON registration_versions(company_id);
CREATE TABLE company_branches (
 id bigserial PRIMARY KEY,
 company_id bigint NOT NULL REFERENCES companies(id),
 address text NOT NULL,
 UNIQUE(company_id,address)
);
