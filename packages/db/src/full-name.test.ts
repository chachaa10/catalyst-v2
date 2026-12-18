import { describe, expect, it } from "vite-plus/test";

import { deriveDisplayName, parseFullName } from "./full-name";

const parseCases: [string, ReturnType<typeof parseFullName>][] = [
  [
    "Ana Marie Reyes Santos",
    {
      givenName: "Ana Marie",
      middleName: "Reyes",
      surname: "Santos",
    },
  ],
  [
    "Ana Marie Clara Reyes Santos",
    {
      givenName: "Ana Marie Clara",
      middleName: "Reyes",
      surname: "Santos",
    },
  ],
  [
    "Maria Clara Santos",
    {
      givenName: "Maria",
      middleName: "Clara",
      surname: "Santos",
    },
  ],
  ["Juan Cruz", { givenName: "Juan", surname: "Cruz" }],
  [
    "Ana Marie Reyes Santos Jr.",
    {
      extensionName: "Jr.",
      givenName: "Ana Marie",
      middleName: "Reyes",
      surname: "Santos",
    },
  ],
  [
    "Ana Marie Reyes Santos Jr. III",
    {
      extensionName: "Jr. III",
      givenName: "Ana Marie",
      middleName: "Reyes",
      surname: "Santos",
    },
  ],
  [
    "Ana Marie Reyes Santos jr",
    {
      extensionName: "jr",
      givenName: "Ana Marie",
      middleName: "Reyes",
      surname: "Santos",
    },
  ],
  [
    "Mary Ann Smith-Jones Cruz",
    {
      givenName: "Mary Ann",
      middleName: "Smith-Jones",
      surname: "Cruz",
    },
  ],
  [
    "Juan Dela Peña",
    {
      givenName: "Juan",
      middleName: "Dela",
      surname: "Peña",
    },
  ],
  ["Juan O'Brien", { givenName: "Juan", surname: "O'Brien" }],
  [
    "Juan D. Cruz",
    {
      givenName: "Juan",
      middleName: "D.",
      surname: "Cruz",
    },
  ],
  [
    "Madonna Jr.",
    {
      extensionName: "Jr.",
      givenName: "Madonna",
      surname: "Madonna",
    },
  ],
  ["Madonna", { givenName: "Madonna", surname: "Madonna" }],
  ["Jr.", { givenName: "Jr.", surname: "Jr." }],
  ["  Juan   Cruz  ", { givenName: "Juan", surname: "Cruz" }],
  [
    "Juan\tCruz\nDela",
    { givenName: "Juan", middleName: "Cruz", surname: "Dela" },
  ],
];

describe("Parse full name", () => {
  it.each(parseCases)("parses %j", (input, expected) => {
    expect(parseFullName(input)).toStrictEqual(expected);
  });

  it("returns undefined for blank names", () => {
    expect(parseFullName("")).toBeUndefined();
    expect(parseFullName("  ")).toBeUndefined();
    expect(parseFullName(" \t\n ")).toBeUndefined();
  });
});

describe("Derive display name", () => {
  it("renders given name, middle initial, and surname", () => {
    expect(
      deriveDisplayName({
        givenName: "Ana Marie",
        middleName: "Reyes",
        surname: "Santos",
      })
    ).toBe("Ana Marie R. Santos");
  });

  it("omits the middle initial when there is no middle name", () => {
    expect(deriveDisplayName({ givenName: "Juan", surname: "Cruz" })).toBe(
      "Juan Cruz"
    );
    expect(
      deriveDisplayName({ givenName: "Juan", middleName: "", surname: "Cruz" })
    ).toBe("Juan Cruz");
    expect(
      deriveDisplayName({
        givenName: "Juan",
        middleName: "  ",
        surname: "Cruz",
      })
    ).toBe("Juan Cruz");
  });

  it("uses only the first initial of a multi-word middle name", () => {
    expect(
      deriveDisplayName({
        givenName: "Juan",
        middleName: "Maria Clara",
        surname: "Cruz",
      })
    ).toBe("Juan M. Cruz");
  });

  it("uppercases a lowercase or unicode middle initial", () => {
    expect(
      deriveDisplayName({
        givenName: "Juan",
        middleName: "dela",
        surname: "Cruz",
      })
    ).toBe("Juan D. Cruz");
    expect(
      deriveDisplayName({
        givenName: "Ana",
        middleName: "Peña",
        surname: "Santos",
      })
    ).toBe("Ana P. Santos");
  });

  it("preserves compound surnames and extensions as stored", () => {
    expect(
      deriveDisplayName({
        extensionName: "Jr.",
        givenName: "Juan",
        middleName: "Dela",
        surname: "Dela Cruz",
      })
    ).toBe("Juan D. Dela Cruz Jr.");
  });

  it("normalizes whitespace inside name parts", () => {
    expect(
      deriveDisplayName({
        givenName: "  Ana   Marie ",
        middleName: " Reyes  ",
        surname: " Santos ",
      })
    ).toBe("Ana Marie R. Santos");
  });
});

describe("Parse and derive round-trip", () => {
  it("is stable for a parsed name with an extension", () => {
    const parsed = parseFullName("Ana Marie Reyes Santos Jr.");

    const expectedParsed = {
      extensionName: "Jr.",
      givenName: "Ana Marie",
      middleName: "Reyes",
      surname: "Santos",
    };

    expect(parsed).toStrictEqual(expectedParsed);

    const displayName = deriveDisplayName(parsed ?? expectedParsed);

    expect(displayName).toBe("Ana Marie R. Santos Jr.");
    expect(parseFullName(displayName)).toStrictEqual({
      extensionName: "Jr.",
      givenName: "Ana Marie",
      middleName: "R.",
      surname: "Santos",
    });
    expect(
      deriveDisplayName(parseFullName(displayName) ?? expectedParsed)
    ).toBe(displayName);
  });
});
