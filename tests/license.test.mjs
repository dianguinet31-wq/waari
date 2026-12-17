import test from 'node:test';
import assert from 'node:assert/strict';
import * as lic from '../public/js/license.js';

const NOW = new Date('2026-12-17T10:00:00Z').getTime();
const DAY = 86400000;
const device = (extra = {}) => ({ id: 'WR-ABCD-2345', installedAt: new Date(NOW).toISOString(), lastSeenAt: null, licenseCode: null, ...extra });

test('essai de 30 jours puis blocage', async () => {
  assert.deepEqual((await lic.licenseStatus(device(), '', NOW)).state, 'essai');
  assert.equal((await lic.licenseStatus(device(), '', NOW + 29 * DAY)).daysLeft, 1);
  assert.equal((await lic.licenseStatus(device(), '', NOW + 30 * DAY)).state, 'expire');
});

test('reculer la date du téléphone ne prolonge pas l’essai', async () => {
  const d = device({ lastSeenAt: new Date(NOW + 40 * DAY).toISOString() });
  assert.equal((await lic.licenseStatus(d, '', NOW)).state, 'expire');
});

test('un code valable active le bon téléphone seulement', async () => {
  const { publicKey, secretKey } = await lic.generateKeys();
  const until = lic.epochDay(NOW) + 60;
  const code = await lic.signCode(secretKey, 'WR-ABCD-2345', until);
  assert.deepEqual(await lic.verifyCode(publicKey, 'WR-ABCD-2345', `  ${code}\n`), { kind: 'W1', day: until });
  assert.equal(await lic.verifyCode(publicKey, 'WR-ZZZZ-2345', code), null);
  assert.equal(await lic.verifyCode(publicKey, 'WR-ABCD-2345', code.replace('W1.', 'R1.')), null);
  assert.equal(await lic.verifyCode(publicKey, 'WR-ABCD-2345', 'n’importe quoi'), null);
  const other = await lic.generateKeys();
  assert.equal(await lic.verifyCode(other.publicKey, 'WR-ABCD-2345', code), null);

  const paid = device({ licenseCode: code });
  assert.equal((await lic.licenseStatus(paid, publicKey, NOW + 45 * DAY)).state, 'actif');
  assert.equal((await lic.licenseStatus(paid, publicKey, NOW + 61 * DAY)).state, 'expire');
});

test('identifiant du téléphone', () => {
  const id = lic.makeDeviceId();
  assert.equal(lic.normalizeDeviceId(id.toLowerCase()), id);
  assert.equal(lic.normalizeDeviceId('wr abcd 2345'), 'WR-ABCD-2345');
  assert.equal(lic.normalizeDeviceId('WR-12'), null);
});
