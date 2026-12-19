cd "$(dirname "$0")" && node verify.mjs &&
cmp scenarios.json ../../../apps/web/src/lib/features/student-preview/scenarios.json
