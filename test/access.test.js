const test = require('node:test');
const assert = require('node:assert/strict');
const A = require('../src/access.js');

const SALT = 'test-salt';

test('coach code decodes to coach', async () => {
  const code = await A.makeCode('coach', SALT);
  assert.equal(await A.roleForCode(code, SALT), 'coach');
});

test('athlete code decodes to athlete', async () => {
  const code = await A.makeCode('athlete', SALT);
  assert.equal(await A.roleForCode(code, SALT), 'athlete');
});

test('code signed with another salt is rejected', async () => {
  const code = await A.makeCode('coach', 'other-salt');
  assert.equal(await A.roleForCode(code, SALT), null);
});

test('payload swapped onto another signature is rejected', async () => {
  const coach = await A.makeCode('coach', SALT);
  const athlete = await A.makeCode('athlete', SALT);
  assert.equal(await A.roleForCode(coach.split('.')[0] + '.' + athlete.split('.')[1], SALT), null);
});

test('role not coach or athlete is rejected even if signed', async () => {
  const code = await A.makeCode('admin', SALT);
  assert.equal(await A.roleForCode(code, SALT), null);
});

test('garbage and empty input give null', async () => {
  assert.equal(await A.roleForCode('', SALT), null);
  assert.equal(await A.roleForCode('abc', SALT), null);
  assert.equal(await A.roleForCode('!!.!!', SALT), null);
});

test('codes for the same role differ (random nonce)', async () => {
  assert.notEqual(await A.makeCode('coach', SALT), await A.makeCode('coach', SALT));
});

test('surrounding spaces are ignored', async () => {
  const code = await A.makeCode('athlete', SALT);
  assert.equal(await A.roleForCode('  ' + code + '  ', SALT), 'athlete');
});

test('readCode returns role and name from signed code', async () => {
  const code = await A.makeCode('coach', SALT, 'Coach Mee');
  assert.deepEqual(await A.readCode(code, SALT), { role: 'coach', name: 'Coach Mee' });
});

test('readCode gives empty name when none was given', async () => {
  const code = await A.makeCode('athlete', SALT);
  assert.deepEqual(await A.readCode(code, SALT), { role: 'athlete', name: '' });
});

test('readCode keeps non-ASCII names intact', async () => {
  const code = await A.makeCode('athlete', SALT, 'สมชาย');
  assert.equal((await A.readCode(code, SALT)).name, 'สมชาย');
});

test('readCode rejects tampered name', async () => {
  const code = await A.makeCode('athlete', SALT, 'Ann');
  const other = await A.makeCode('athlete', SALT, 'Bob');
  assert.equal(await A.readCode(code.split('.')[0] + '.' + other.split('.')[1], SALT), null);
});
