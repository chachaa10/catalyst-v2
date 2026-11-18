# Domain Docs

Engineering skills read domain docs before they explore code. This file states the rules.

## Before exploration, read these

Read `docs/README.md` for the document index.

Read `docs/shared/glossary.md` for the domain terms.

Read `docs/design/shared/design-decisions.md` for the architecture decisions that touch the work area.

Read `docs/shared/overview-and-scope.md` for the product scope.

If a file does not exist, proceed in silence. Do not flag the absence. Do not propose creation up front.

## File structure

This repo uses one context.

```text
/
├── docs/
│   ├── README.md
│   ├── architecture.md
│   ├── ui-system.md
│   ├── shared/
│   ├── design/
│   ├── uiux/
│   ├── 01-admin/
│   ├── 02-ojt-adviser/
│   ├── 03-student/
│   ├── 04-employer/
│   ├── 05-auditor/
│   └── agents/
├── apps/
│   └── web/
└── packages/
    ├── core/
    └── db/
```

## Use the glossary vocabulary

Use glossary terms when output names a domain concept. This rule covers issue titles, refactor proposals, hypotheses, and test names. Do not drift to synonyms that the glossary avoids.

If the concept is missing from the glossary, treat the gap as a signal. Either the project uses other language, or the gap is real. Note a real gap for `/domain-modeling`.

## Flag ADR conflicts

If output contradicts an ADR, state the conflict in plain words. Do not override an ADR in silence.

> _Contradicts ADR-009 (one role per account). Worth a second look._
