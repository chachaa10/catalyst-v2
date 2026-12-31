import { describe, expect, it } from "vite-plus/test";

import {
  discoverySearchQueryIsEmpty,
  normalizeDiscoverySearchQuery,
  normalizeDiscoverySearchText,
} from "./discovery-search";

describe("discovery search normalization", () => {
  it("trims, collapses whitespace, removes accents and punctuation", () => {
    expect(normalizeDiscoverySearchText("  Café-NOIR / UI/UX_2026!! ")).toBe(
      "cafe noir ui ux 2026"
    );
  });

  it("treats punctuation-only queries as empty", () => {
    const query = normalizeDiscoverySearchQuery("  !!! ---  ");

    expect(discoverySearchQueryIsEmpty(query)).toBeTruthy();
    expect(query.tsQuery).toBe("");
  });

  it("keeps quoted phrases together", () => {
    const query = normalizeDiscoverySearchQuery('"data analysis"');

    expect(query.tsQuery).toContain("'data' <-> 'analysis'");
    expect(query.trigramTokens).toStrictEqual([]);
  });

  it("normalizes hyphenated skills to searchable tokens", () => {
    const hyphenated = normalizeDiscoverySearchQuery("data-analysis");
    const spaced = normalizeDiscoverySearchQuery("data analysis");

    expect(hyphenated.tsQuery).toBe(spaced.tsQuery);
    expect(hyphenated.tsQuery).toContain("('data')");
    expect(hyphenated.tsQuery).toContain("('analysis')");
  });

  it("handles short tokens and excludes them from trigram tokens", () => {
    const query = normalizeDiscoverySearchQuery("IT");

    expect(query.tsQuery).toContain("'it'");
    expect(query.tsQuery).toContain("'information' <-> 'technology'");
    expect(query.trigramTokens).toStrictEqual([]);
  });

  it("expands customer wording aliases", () => {
    const query = normalizeDiscoverySearchQuery("customer support");

    expect(query.tsQuery).toContain("'customer' <-> 'support'");
    expect(query.tsQuery).toContain("'customer' <-> 'service'");
  });

  it("expands common abbreviations", () => {
    const query = normalizeDiscoverySearchQuery("QA and HR");

    expect(query.tsQuery).toContain("'quality' <-> 'assurance'");
    expect(query.tsQuery).toContain("'human' <-> 'resources'");
  });

  it("expands program terms", () => {
    const query = normalizeDiscoverySearchQuery("BSBA");

    expect(query.tsQuery).toContain("'business' <-> 'administration'");
    expect(query.tsQuery).toContain("'business' <-> 'management'");
  });

  it("expands aliases inside quoted phrases", () => {
    const query = normalizeDiscoverySearchQuery('"customer support"');

    expect(query.tsQuery).toContain("'customer' <-> 'service'");
  });

  it("keeps unknown terms unchanged and safe", () => {
    const query = normalizeDiscoverySearchQuery(
      "alpha'; DROP TABLE postings; --"
    );

    expect(query.tsQuery).toContain("'alpha'");
    expect(query.tsQuery).not.toContain(";");
    expect(query.tsQuery).not.toContain("--");
  });
});
