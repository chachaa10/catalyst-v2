export interface DiscoverySearchAlias {
  readonly alias: string;
  readonly skillSlug?: string;
  readonly terms: readonly string[];
}

export interface DiscoverySearchQuery {
  readonly normalizedText: string;
  readonly trigramText: string;
  readonly trigramTokens: readonly string[];
  readonly tsQuery: string;
}

export const discoverySearchAliases: readonly DiscoverySearchAlias[] = [
  {
    alias: "customer support",
    skillSlug: "customer-service",
    terms: ["customer service"],
  },
  {
    alias: "customer care",
    skillSlug: "customer-service",
    terms: ["customer service"],
  },
  {
    alias: "client support",
    skillSlug: "customer-service",
    terms: ["customer service"],
  },
  {
    alias: "client care",
    skillSlug: "customer-service",
    terms: ["customer service"],
  },
  { alias: "csr", skillSlug: "customer-service", terms: ["customer service"] },
  {
    alias: "tech support",
    skillSlug: "technical-support",
    terms: ["technical support"],
  },
  {
    alias: "technical help",
    skillSlug: "technical-support",
    terms: ["technical support"],
  },
  {
    alias: "help desk",
    skillSlug: "help-desk-operations",
    terms: ["help desk operations", "technical support"],
  },
  {
    alias: "sysadmin",
    skillSlug: "system-administration",
    terms: ["system administration"],
  },
  {
    alias: "netadmin",
    skillSlug: "network-administration",
    terms: ["network administration"],
  },
  {
    alias: "data viz",
    skillSlug: "data-visualization",
    terms: ["data visualization"],
  },
  {
    alias: "bi",
    skillSlug: "business-intelligence",
    terms: ["business intelligence"],
  },
  {
    alias: "crm",
    skillSlug: "customer-relationship-management",
    terms: ["customer relationship management"],
  },
  { alias: "erp", skillSlug: "erp-systems", terms: ["erp systems"] },
  {
    alias: "ui ux",
    skillSlug: "ui-ux-design",
    terms: ["ui ux design", "ui ux"],
  },
  { alias: "js", skillSlug: "javascript", terms: ["javascript"] },
  {
    alias: "ms office",
    skillSlug: "microsoft-office",
    terms: ["microsoft office"],
  },
  {
    alias: "google suite",
    skillSlug: "google-workspace",
    terms: ["google workspace"],
  },
  {
    alias: "g suite",
    skillSlug: "google-workspace",
    terms: ["google workspace"],
  },
  { alias: "hr", skillSlug: "human-resources", terms: ["human resources"] },
  { alias: "pr", skillSlug: "public-relations", terms: ["public relations"] },
  { alias: "qa", skillSlug: "quality-assurance", terms: ["quality assurance"] },
  { alias: "qc", skillSlug: "quality-control", terms: ["quality control"] },
  { alias: "it", terms: ["information technology"] },
  {
    alias: "social media",
    skillSlug: "social-media-management",
    terms: ["social media management"],
  },
  {
    alias: "front desk",
    skillSlug: "front-desk-operations",
    terms: ["front desk operations"],
  },
  {
    alias: "office admin",
    skillSlug: "office-administration",
    terms: ["office administration"],
  },
  {
    alias: "admin support",
    skillSlug: "administrative-support",
    terms: ["administrative support"],
  },
  {
    alias: "computer literacy",
    skillSlug: "digital-literacy",
    terms: ["digital literacy"],
  },
  {
    alias: "computer skills",
    skillSlug: "digital-literacy",
    terms: ["digital literacy"],
  },
  {
    alias: "spreadsheets",
    skillSlug: "spreadsheet-tools",
    terms: ["spreadsheet tools"],
  },
  { alias: "excel", skillSlug: "advanced-excel", terms: ["advanced excel"] },
  { alias: "ojt", terms: ["internship", "on the job training"] },
  { alias: "on the job training", terms: ["internship"] },
  { alias: "bsa", terms: ["accountancy", "accounting"] },
  {
    alias: "bsais",
    terms: ["accounting information systems", "information systems"],
  },
  { alias: "bsat", terms: ["accounting technology"] },
  { alias: "bsba", terms: ["business administration", "business management"] },
  { alias: "bsce", terms: ["civil engineering"] },
  { alias: "bscrim", terms: ["criminology", "criminal justice"] },
  { alias: "bael", terms: ["english language", "english"] },
  {
    alias: "bshm",
    skillSlug: "hotel-management",
    terms: ["hospitality management", "hotel management"],
  },
  { alias: "bsis", terms: ["information systems"] },
  { alias: "bspsych", terms: ["psychology"] },
  {
    alias: "beed",
    terms: ["elementary education", "early childhood education"],
  },
  { alias: "bsed", terms: ["secondary education"] },
  {
    alias: "bped",
    skillSlug: "physical-education",
    terms: ["physical education"],
  },
];

export const normalizeDiscoverySearchText = (value: string) =>
  value
    .normalize("NFKD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replaceAll(/[^a-z0-9]+/gu, " ")
    .trim();

const normalizedTokens = (value: string) => {
  const normalized = normalizeDiscoverySearchText(value);

  return normalized.length === 0 ? [] : normalized.split(" ");
};

interface SearchUnit {
  readonly quoted: boolean;
  readonly tokens: readonly string[];
}

interface SearchAlternative {
  readonly phrase: boolean;
  readonly tokens: readonly string[];
}

interface SearchGroup {
  readonly alternatives: readonly SearchAlternative[];
}

interface PreparedAlias {
  readonly alternatives: readonly SearchAlternative[];
  readonly tokens: readonly string[];
}

const parseUnits = (input: string) => {
  const units: SearchUnit[] = [];
  let buffer = "";
  let inQuote = false;

  const pushUnquoted = () => {
    for (const token of normalizedTokens(buffer)) {
      units.push({ quoted: false, tokens: [token] });
    }

    buffer = "";
  };

  const pushQuoted = () => {
    const tokens = normalizedTokens(buffer);

    if (tokens.length > 0) {
      units.push({ quoted: true, tokens });
    }

    buffer = "";
  };

  for (const character of input) {
    if (character === '"') {
      if (inQuote) {
        pushQuoted();
        inQuote = false;
      } else {
        pushUnquoted();
        inQuote = true;
      }
    } else {
      buffer += character;
    }
  }

  pushUnquoted();

  return units;
};

const alternativeKey = (tokens: readonly string[]) => tokens.join(" ");

const uniqueAlternatives = (alternatives: readonly SearchAlternative[]) => {
  const seen = new Set<string>();
  const result: SearchAlternative[] = [];

  for (const alternative of alternatives) {
    const key = alternativeKey(alternative.tokens);

    if (alternative.tokens.length > 0 && !seen.has(key)) {
      seen.add(key);
      result.push(alternative);
    }
  }

  return result;
};

const aliasAlternative = (term: string) => {
  const tokens = normalizedTokens(term);

  return { phrase: tokens.length > 1, tokens };
};

const prepareAliases = (aliases: readonly DiscoverySearchAlias[]) => {
  const map = new Map<string, PreparedAlias>();
  let maxLength = 1;

  for (const entry of aliases) {
    const tokens = normalizedTokens(entry.alias);

    if (tokens.length === 0) {
      continue;
    }

    const alternatives = uniqueAlternatives([
      { phrase: tokens.length > 1, tokens },
      ...entry.terms.map(aliasAlternative),
    ]);

    map.set(alternativeKey(tokens), { alternatives, tokens });
    maxLength = Math.max(maxLength, tokens.length);
  }

  return { map, maxLength };
};

const originalAlternative = (tokens: readonly string[]) => ({
  phrase: tokens.length > 1,
  tokens,
});

const groupWithAlias = (
  tokens: readonly string[],
  alias: PreparedAlias | undefined
) => {
  const base = [originalAlternative(tokens)];

  return {
    alternatives:
      alias === undefined
        ? base
        : uniqueAlternatives([...base, ...alias.alternatives]),
  };
};

const findUnquotedMatch = (
  units: readonly SearchUnit[],
  index: number,
  prepared: ReturnType<typeof prepareAliases>
) => {
  const maxLength = Math.min(prepared.maxLength, units.length - index);

  for (let length = maxLength; length >= 1; length -= 1) {
    const slice = units.slice(index, index + length);

    const valid = slice.every(
      (candidate) => !candidate.quoted && candidate.tokens.length === 1
    );

    if (!valid) {
      continue;
    }

    const tokens = slice.map((candidate) => candidate.tokens[0] ?? "");
    const alias = prepared.map.get(alternativeKey(tokens));

    if (alias !== undefined) {
      return { alias, length, tokens };
    }
  }

  return null;
};

const buildSearchGroups = (
  units: readonly SearchUnit[],
  aliases: readonly DiscoverySearchAlias[]
) => {
  const prepared = prepareAliases(aliases);
  const groups: SearchGroup[] = [];
  let index = 0;

  while (index < units.length) {
    const unit = units[index];

    if (unit === undefined) {
      break;
    }

    if (unit.quoted) {
      const alias = prepared.map.get(alternativeKey(unit.tokens));

      groups.push(groupWithAlias(unit.tokens, alias));
      index += 1;
      continue;
    }

    const match = findUnquotedMatch(units, index, prepared);

    if (match === null) {
      groups.push({
        alternatives: [originalAlternative([unit.tokens[0] ?? ""])],
      });
      index += 1;
      continue;
    }

    groups.push(groupWithAlias(match.tokens, match.alias));
    index += match.length;
  }

  return groups;
};

const tokenExpression = (token: string) => `'${token}'`;

const alternativeExpression = (alternative: SearchAlternative) =>
  alternative.tokens.map(tokenExpression).join(" <-> ");

const groupExpression = (group: SearchGroup) => {
  const alternatives = group.alternatives.map((alternative) => {
    const expression = alternativeExpression(alternative);

    return alternative.tokens.length > 1 ? `(${expression})` : expression;
  });

  return alternatives.length === 1
    ? (alternatives[0] ?? "")
    : `(${alternatives.join(" | ")})`;
};

const tsQueryOf = (groups: readonly SearchGroup[]) => {
  if (groups.length === 0) {
    return "";
  }

  return groups.map((group) => `(${groupExpression(group)})`).join(" & ");
};

const uniqueTokens = (tokens: readonly string[]) =>
  [...new Set(tokens.filter((token) => token.length >= 3))].slice(0, 6);

export const normalizeDiscoverySearchQuery = (
  input: string,
  aliases: readonly DiscoverySearchAlias[] = discoverySearchAliases
) => {
  const units = parseUnits(input);
  const groups = buildSearchGroups(units, aliases);
  const normalizedText = normalizeDiscoverySearchText(input);
  const hasQuoted = units.some((unit) => unit.quoted);

  const trigramTokens = hasQuoted
    ? []
    : uniqueTokens(units.flatMap((unit) => unit.tokens));

  return {
    normalizedText,
    trigramText: normalizedText,
    trigramTokens,
    tsQuery: tsQueryOf(groups),
  } satisfies DiscoverySearchQuery;
};

export const discoverySearchQueryIsEmpty = (query: DiscoverySearchQuery) =>
  query.tsQuery.length === 0;

export interface DiscoverySearchMetadata {
  readonly candidateCount: number | null;
  readonly durationMs: number;
  readonly mode: "empty" | "postgres" | "fallback";
}

export interface DiscoverySearchMatch {
  readonly kind: "matched";
  readonly postingIds: readonly string[];
  readonly durationMs: number;
}

export interface DiscoverySearchFallback {
  readonly durationMs: number;
  readonly kind: "fallback";
}

export type DiscoverySearchOutcome =
  | DiscoverySearchFallback
  | DiscoverySearchMatch;
