const { test } = require('node:test');
const assert = require('node:assert/strict');
const { AbstractModelAction, bigintTransformer } = require('../dist/typeorm');

class Users extends AbstractModelAction {}

test('find paginates and counts', async () => {
  let query;
  const repository = {
    find: async (options) => ((query = options), []),
    count: async () => 25,
  };
  const result = await new Users(repository, 'User').find({
    transactionOptions: { useTransaction: false },
    paginationPayload: { page: 2, limit: 10 },
  });
  assert.equal(query.skip, 10);
  assert.equal(result.paginationMeta.total_pages, 3);
});

test('uses the transaction repository', async () => {
  const repo = { save: async () => 'from transaction' };
  const users = new Users({}, 'User');
  const result = await users.create({
    createPayload: {},
    transactionOptions: { useTransaction: true, transaction: { getRepository: () => repo } },
  });
  assert.equal(result, 'from transaction');
});

test('getOrThrow throws when nothing matches', async () => {
  const users = new Users({ findOne: async () => null }, 'User');
  await assert.rejects(users.getOrThrow({ identifierOptions: { id: '1' } }, 'User'), /User not found/);
});

test('bigintTransformer converts strings', () => {
  assert.equal(bigintTransformer.from('42'), 42);
  assert.equal(bigintTransformer.from(null), null);
});

const off = { useTransaction: false };

test('refuses undefined or null identifiers', async () => {
  const users = new Users({}, 'User');
  for (const id of [undefined, null]) {
    const identifierOptions = { id };
    await assert.rejects(users.get({ identifierOptions }), /Identifier/);
    await assert.rejects(users.delete({ identifierOptions, transactionOptions: off }), /Identifier/);
    await assert.rejects(users.softDelete({ identifierOptions, transactionOptions: off }), /Identifier/);
  }
});

test('softDelete sets both fields', async () => {
  let data;
  const users = new Users({ update: async (where, values) => (data = values) }, 'User');
  await users.softDelete({ identifierOptions: { id: '1' }, transactionOptions: off });
  assert.equal(data.isDeleted, true);
  assert.ok(data.deletedAt instanceof Date);
});

test('createMany and getManyByIds', async () => {
  let query;
  const users = new Users({ save: async (x) => x, find: async (q) => ((query = q), []) }, 'User');
  assert.equal((await users.createMany({ createPayloads: [{}, {}], transactionOptions: off })).length, 2);
  await users.getManyByIds({ ids: ['1'], relations: { posts: true }, queryOptions: { select: { id: true } } });
  assert.deepEqual(query.relations, { posts: true });
  assert.deepEqual(query.select, { id: true });
});
