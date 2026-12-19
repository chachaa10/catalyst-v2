import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const scenarios = JSON.parse(readFileSync(new URL('./scenarios.json', import.meta.url), 'utf8'));

const expectedKeys = ['new', 'offer', 'external', 'returned', 'cleared', 'active', 'completed', 'hold'];
assert.ok(scenarios !== null && typeof scenarios === 'object' && !Array.isArray(scenarios));
assert.deepEqual(Object.keys(scenarios), expectedKeys);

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
const approvedMinutes = { active: 14400, hold: 14400, completed: 28800 };
const pendingMinutes = { active: 1440, hold: 1440 };
const expectedRemaining = {
  new: 28800,
  offer: 28800,
  external: 28800,
  returned: 28800,
  cleared: 28800,
  active: 14400,
  completed: 0,
  hold: 14400
};

for (const name of expectedKeys) {
  const scenario = scenarios[name];

  for (const field of fields) {
    assert.ok(Object.hasOwn(scenario, field), `${name} is missing ${field}`);
  }

  assert.equal(scenario.student, 'Mika Reyes');
  assert.equal(scenario.program, 'BS Information Technology');
  assert.equal(scenario.section, '4A');
  assert.equal(scenario.company, name === 'new' ? null : 'Northline Studio');
  assert.equal(scenario.role, name === 'new' ? null : 'Web development intern');
  assert.equal(scenario.adviser, 'Ana Cruz');
  assert.equal(scenario.approvedMinutes, approvedMinutes[name] ?? 0);
  assert.equal(scenario.pendingMinutes, pendingMinutes[name] ?? 0);
  assert.equal(scenario.carryMinutes, 0);
  assert.equal(scenario.targetMinutes, 28800);
  assert.equal(scenario.attendanceAllowed, name === 'active');
  assert.equal(scenario.officialStart, beforeClearance.has(name) ? null : '2027-01-11');
  assert.equal(scenario.feedback, name === 'returned' ? 'Add the missing guardian signature to the SCR.' : null);

  const remainingMinutes = scenario.targetMinutes - scenario.approvedMinutes - scenario.carryMinutes;
  assert.equal(remainingMinutes, expectedRemaining[name]);

  if (scenario.pendingMinutes > 0) {
    const withPending = scenario.targetMinutes - scenario.approvedMinutes - scenario.pendingMinutes - scenario.carryMinutes;
    assert.notEqual(remainingMinutes, withPending);
  }
}
