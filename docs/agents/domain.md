# Domain Docs

Engineering skills read domain docs before they explore code. This file states the rules.

## Before exploration, read these

Read `GLOSSARY.md` at the repo root.

If `GLOSSARY-MAP.md` exists at the root, read it first. It points to one `GLOSSARY.md` per context. Read each file relevant to the topic.

Read ADRs in `docs/adr/` that touch the work area. In multi-context repos, also check `src/<context>/docs/adr/`.

If any of these files do not exist, proceed in silence. Do not flag the absence. Do not propose creation up front.

The `/domain-modeling` skill creates these files lazily when terms or decisions reach resolution.

## File structure

Single-context repos use one `GLOSSARY.md` plus `docs/adr/`.

```text
/
├── GLOSSARY.md
├── docs/adr/
│   ├── 0001-event-sourced-orders.md
│   └── 0002-postgres-for-write-model.md
└── src/
```

Multi-context repos use a root `GLOSSARY-MAP.md` plus one `GLOSSARY.md` per context.

```text
/
├── GLOSSARY-MAP.md
├── docs/adr/
└── src/
    ├── ordering/
    │   ├── GLOSSARY.md
    │   └── docs/adr/
    └── billing/
        ├── GLOSSARY.md
        └── docs/adr/
```

## Use the glossary vocabulary

Use glossary terms when output names a domain concept. This rule covers issue titles, refactor proposals, hypotheses, and test names. Do not drift to synonyms that the glossary avoids.

If the concept is missing from the glossary, treat the gap as a signal. Either the project uses other language, or the gap is real. Note a real gap for `/domain-modeling`.

## Flag ADR conflicts

If output contradicts an ADR, state the conflict in plain words. Do not override an ADR in silence.

> _Contradicts ADR-0007 (event-sourced orders). Worth a second look._
