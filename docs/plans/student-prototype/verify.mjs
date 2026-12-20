import { Effect, Schema } from 'effect';

import rawScenarios from './scenarios.json' with { type: 'json' };

const Scenario = Schema.Struct({
  student: Schema.String,
  program: Schema.String,
  section: Schema.String,
  company: Schema.NullOr(Schema.String),
  role: Schema.NullOr(Schema.String),
  adviser: Schema.String,
  approvedMinutes: Schema.Finite,
  pendingMinutes: Schema.Finite,
  carryMinutes: Schema.Finite,
  targetMinutes: Schema.Finite,
  attendanceAllowed: Schema.Boolean,
  officialStart: Schema.NullOr(Schema.String),
  feedback: Schema.NullOr(Schema.String)
});

const Scenarios = Schema.Struct({
  new: Scenario,
  offer: Scenario,
  external: Scenario,
  returned: Scenario,
  cleared: Scenario,
  active: Scenario,
  completed: Scenario,
  hold: Scenario
});

const fail = (message = 'Assertion failed') => {
  Effect.runSync(Effect.die(new Error(message)));
};

const scenarios = Schema.decodeSync(Scenarios, { onExcessProperty: 'error' })(rawScenarios);

const expectedKeys = ['new', 'offer', 'external', 'returned', 'cleared', 'active', 'completed', 'hold'];

const rawKeys = Object.keys(rawScenarios);

if (rawKeys.length !== expectedKeys.length || rawKeys.some((key, index) => key !== expectedKeys[index])) {
  fail(`Expected scenario keys ${rawKeys.join(', ')} to equal ${expectedKeys.join(', ')}`);
}

const fields = [
  'student',
  'program',
  'section',
  'company',
  'role',
  'adviser',
  'approvedMinutes',
  'pendingMinutes',
  'carryMinutes',
  'targetMinutes',
  'attendanceAllowed',
  'officialStart',
  'feedback'
];

const beforeClearance = new Set(['new', 'offer', 'external', 'returned']);

const approvedMinutes = new Map([
  ['active', 14_400],
  ['hold', 14_400],
  ['completed', 28_800]
]);

const pendingMinutes = new Map([
  ['active', 1440],
  ['hold', 1440]
]);

const expectedRemaining = new Map([
  ['new', 28_800],
  ['offer', 28_800],
  ['external', 28_800],
  ['returned', 28_800],
  ['cleared', 28_800],
  ['active', 14_400],
  ['completed', 0],
  ['hold', 14_400]
]);

for (const [name, scenario] of Object.entries(scenarios)) {
  for (const field of fields) {
    if (!Object.hasOwn(scenario, field)) {
      fail(`${name} is missing ${field}`);
    }
  }

  if (!Object.is(scenario.student, 'Mika Reyes')) {
    fail(`${name} student is ${scenario.student}`);
  }

  if (!Object.is(scenario.program, 'BS Information Technology')) {
    fail(`${name} program is ${scenario.program}`);
  }

  if (!Object.is(scenario.section, '4A')) {
    fail(`${name} section is ${scenario.section}`);
  }

  if (!Object.is(scenario.company, name === 'new' ? null : 'Northline Studio')) {
    fail(`${name} company is ${scenario.company}`);
  }

  if (!Object.is(scenario.role, name === 'new' ? null : 'Web development intern')) {
    fail(`${name} role is ${scenario.role}`);
  }

  if (!Object.is(scenario.adviser, 'Ana Cruz')) {
    fail(`${name} adviser is ${scenario.adviser}`);
  }

  if (!Object.is(scenario.approvedMinutes, approvedMinutes.get(name) ?? 0)) {
    fail(`${name} approvedMinutes is ${scenario.approvedMinutes}`);
  }

  if (!Object.is(scenario.pendingMinutes, pendingMinutes.get(name) ?? 0)) {
    fail(`${name} pendingMinutes is ${scenario.pendingMinutes}`);
  }

  if (!Object.is(scenario.carryMinutes, 0)) {
    fail(`${name} carryMinutes is ${scenario.carryMinutes}`);
  }

  if (!Object.is(scenario.targetMinutes, 28_800)) {
    fail(`${name} targetMinutes is ${scenario.targetMinutes}`);
  }

  if (!Object.is(scenario.attendanceAllowed, name === 'active')) {
    fail(`${name} attendanceAllowed is ${scenario.attendanceAllowed}`);
  }

  if (!Object.is(scenario.officialStart, beforeClearance.has(name) ? null : '2027-01-11')) {
    fail(`${name} officialStart is ${scenario.officialStart}`);
  }

  if (!Object.is(scenario.feedback, name === 'returned' ? 'Add the missing guardian signature to the SCR.' : null)) {
    fail(`${name} feedback is ${scenario.feedback}`);
  }

  const remainingMinutes = scenario.targetMinutes - scenario.approvedMinutes - scenario.carryMinutes;

  if (!Object.is(remainingMinutes, expectedRemaining.get(name))) {
    fail(`${name} remainingMinutes is ${remainingMinutes}`);
  }

  if (scenario.pendingMinutes > 0) {
    const withPending = scenario.targetMinutes - scenario.approvedMinutes - scenario.pendingMinutes - scenario.carryMinutes;

    if (Object.is(remainingMinutes, withPending)) {
      fail(`${name} remainingMinutes matches withPending ${withPending}`);
    }
  }
}
