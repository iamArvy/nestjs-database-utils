const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PrismaModelAction } = require('../dist/prisma');

class Users extends PrismaModelAction {}

function setup() {
  const calls = [];
  const record = (name, result) => async (args) => (calls.push([name, args]), result);
  const user = {
    create: record('create', {}),
    upsert: record('upsert', {}),
    updateMany: record('updateMany', { count: 1 }),
    deleteMany: record('deleteMany', { count: 1 }),
    findFirst: record('findFirst', null),
    findMany: record('findMany', [{ id: '1' }]),
    count: record('count', 25),
  };
  return { calls, users: new Users({ user }, 'user') };
}
const off = { useTransaction: false };

test('refuses identifiers that would match every row', async () => {
  const { calls, users } = setup();
  for (const identifierOptions of [{}, { id: undefined }, { a: 1, b: { c: undefined } }, undefined]) {
    await assert.rejects(users.delete({ identifierOptions, transactionOptions: off }));
    await assert.rejects(users.update({ identifierOptions, updatePayload: {}, transactionOptions: off }));
    await assert.rejects(users.get({ identifierOptions }));
  }
  assert.equal(calls.length, 0);
});

test('paginates', async () => {
  const { calls, users } = setup();
  const result = await users.list({ paginationPayload: { page: '2', limit: '10' } });
  assert.equal(calls[0][1].skip, 10);
  assert.equal(calls[0][1].take, 10);
  assert.deepEqual(result.paginationMeta, {
    total: 25, limit: 10, page: 2, total_pages: 3, has_next: true, has_previous: true,
  });
});

test('save creates without an id and upserts with one', async () => {
  const { calls, users } = setup();
  await users.save({ entity: { name: 'a' }, transactionOptions: off });
  await users.save({ entity: { id: '1' }, transactionOptions: off });
  assert.deepEqual(calls.map((c) => c[0]), ['create', 'upsert']);
});

test('uses the transaction client', async () => {
  const { calls, users } = setup();
  let used = false;
  const tx = { user: { create: async () => (used = true) } };
  await users.create({ createPayload: {}, transactionOptions: { useTransaction: true, transaction: tx } });
  assert.equal(used, true);
  assert.equal(calls.length, 0);
});

test('getOrThrow throws when nothing matches', async () => {
  const { users } = setup();
  await assert.rejects(users.getOrThrow({ identifierOptions: { id: '1' } }, 'User'), /User not found/);
});

test('soft delete sets both fields, and reads skip deleted rows', async () => {
  const calls = [];
  const record = (args) => (calls.push(args), Promise.resolve([]));
  const users = new Users({ user: { updateMany: record, findMany: record } }, 'user', { softDelete: true });
  await users.softDelete({ identifierOptions: { id: '1' }, transactionOptions: off });
  await users.list({});
  assert.equal(calls[0].data.isDeleted, true);
  assert.ok(calls[0].data.deletedAt instanceof Date);
  assert.deepEqual(calls[1].where, { AND: [{}, { deletedAt: null }] });
});

test('soft delete must be enabled', async () => {
  const { users } = setup();
  await assert.rejects(users.softDelete({ identifierOptions: { id: '1' }, transactionOptions: off }), /not enabled/);
});

test('createMany and getManyByIds', async () => {
  const calls = [];
  const record = (args) => (calls.push(args), Promise.resolve([]));
  const users = new Users({ user: { createMany: record, findMany: record } }, 'user');
  await users.createMany({ createPayloads: [{}], transactionOptions: off });
  await users.getManyByIds({ ids: ['1', '2'], queryOptions: { select: { id: true } } });
  assert.deepEqual(calls[1].where, { id: { in: ['1', '2'] } });
  assert.deepEqual(calls[1].select, { id: true });
  assert.deepEqual(await users.getManyByIds({ ids: [] }), []);
  await assert.rejects(users.getManyByIds({ ids: [undefined] }));
  assert.equal(calls.length, 2);
});
