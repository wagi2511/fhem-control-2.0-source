import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';

registerHooks({ resolve(specifier, context, nextResolve) {
  return nextResolve(specifier.startsWith('.') && !/\.[cm]?[jt]sx?$/.test(specifier) ? `${specifier}.ts` : specifier, context);
} });

const { LocalDataController, localDataKeys, confirmLocalDataDeletion } = await import('../src/services/localData.ts');
const { isOwnedBackupFilename } = await import('../src/services/localBackupFiles.ts');
const { parseServerStore } = await import('../src/services/serverProfiles.ts');

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  let fails = new Set();
  return {
    values,
    fail(keys) { fails = new Set(keys); },
    async getItemAsync(key) { return values.get(key) ?? null; },
    async setItemAsync(key, value) { values.set(key, value); },
    async deleteItemAsync(key) {
      if (fails.has(key)) throw new Error('simulated deletion error');
      values.delete(key);
    },
  };
}

test('all owned Keychain entries, including legacy credentials, are removed, not overwritten', async () => {
  assert.equal(new Set(localDataKeys).size, 7);
  const initial = Object.fromEntries(localDataKeys.map((key) => [key, `secret-${key}`]));
  const storage = memoryStorage({ ...initial, 'other.application': 'untouched' });
  const controller = new LocalDataController(storage);
  assert.deepEqual(await controller.deleteAll(), []);
  for (const key of localDataKeys) assert.equal(storage.values.has(key), false, key);
  assert.equal(storage.values.get('other.application'), 'untouched');
  assert.equal(controller.isLocked, true);
});

test('cancel leaves storage unchanged and does not engage the deletion barrier', async () => {
  const storage = memoryStorage({ [localDataKeys[0]]: 'secret' });
  const controller = new LocalDataController(storage);
  await confirmLocalDataDeletion(false, () => controller.deleteAll());
  assert.equal(storage.values.get(localDataKeys[0]), 'secret');
  assert.equal(controller.isLocked, false);
  await confirmLocalDataDeletion(true, () => controller.deleteAll());
  assert.equal(storage.values.has(localDataKeys[0]), false);
});

test('individual deletion failures are reported and other keys are still deleted; retry succeeds', async () => {
  const storage = memoryStorage(Object.fromEntries(localDataKeys.map((key) => [key, 'value'])));
  const failing = localDataKeys[1];
  storage.fail([failing]);
  const controller = new LocalDataController(storage);
  assert.deepEqual(await controller.deleteAll(), [failing]);
  assert.deepEqual([...storage.values.keys()], [failing]);
  assert.equal(await controller.getItemAsync(failing), null);
  storage.fail([]);
  assert.deepEqual(await controller.deleteAll(), []);
  assert.equal(storage.values.size, 0);
});

test('queued and running writes cannot repopulate the Keychain after deletion', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const storage = memoryStorage();
  const original = storage.setItemAsync;
  storage.setItemAsync = async (key, value) => { await gate; await original(key, value); };
  const controller = new LocalDataController(storage);
  const running = controller.setItemAsync(localDataKeys[0], 'secret');
  await Promise.resolve();
  await Promise.resolve();
  const queued = controller.setItemAsync(localDataKeys[1], 'secret');
  const deletion = controller.deleteAll();
  await assert.rejects(controller.setItemAsync(localDataKeys[2], 'secret'), /deletion is in progress/);
  release();
  await running.catch(() => {});
  await assert.rejects(queued, /deletion is in progress/);
  assert.deepEqual(await deletion, []);
  assert.equal(storage.values.size, 0);
});

test('late read results are suppressed and a new initialization has empty credentials', async () => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const storage = memoryStorage({ [localDataKeys[0]]: JSON.stringify({ profiles: [{ id: 'one', name: 'Test', url: 'https://example.invalid', username: 'user', password: 'secret' }], activeId: 'one' }) });
  const rawGet = storage.getItemAsync;
  storage.getItemAsync = async (key) => { const value = await rawGet(key); await gate; return value; };
  const controller = new LocalDataController(storage);
  const pendingRead = controller.getItemAsync(localDataKeys[0]);
  const deletion = controller.deleteAll();
  release();
  assert.equal(await pendingRead, null);
  assert.deepEqual(await deletion, []);
  const fresh = new LocalDataController(storage);
  const value = await fresh.getItemAsync(localDataKeys[0]);
  assert.equal(value, null);
  const empty = parseServerStore(value, null, { name: 'Home', url: '', username: '', password: '' });
  assert.equal(empty.profiles[0].password, '');
  assert.equal(empty.profiles[0].url, '');
});

test('cache matching is restricted to own export filenames, not other app files', () => {
  assert.equal(isOwnedBackupFilename('fhem-control-einstellungen-123456.json'), true);
  for (const name of ['other.json', 'fhem-control-einstellungen-1.json.bak', 'fhem-control-einstellungen-../2.json', 'fhem-control-einstellungen-abc.json']) {
    assert.equal(isOwnedBackupFilename(name), false);
  }
});
