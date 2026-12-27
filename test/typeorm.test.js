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

function softDeleteRepo(records) {
  const updates = [];
  const repo = {
    find: async () => records,
    update: async (where, values) => updates.push([where, values]),
  };
  repo.manager = { transaction: (run) => run({ getRepository: () => repo }) };
  return { repo, updates };
}

test('softDelete sets both fields on every match', async () => {
  const { repo, updates } = softDeleteRepo([{ id: '1' }, { id: '2' }]);
  const count = await new Users(repo, 'User').softDelete({ identifierOptions: { role: 'x' }, transactionOptions: off });
  assert.equal(count, 2);
  assert.deepEqual(updates.map(([where]) => where), [{ id: '1' }, { id: '2' }]);
  assert.equal(updates[0][1].isDeleted, true);
  assert.ok(updates[0][1].deletedAt instanceof Date);
});

test('softDeletePayload is applied per record', async () => {
  class Emails extends AbstractModelAction {
    softDeletePayload(user) {
      return { email: `deleted-${user.id}-${user.email}` };
    }
  }
  const { repo, updates } = softDeleteRepo([{ id: '1', email: 'a@b.co' }]);
  await new Emails(repo, 'User').softDelete({ identifierOptions: { id: '1' }, transactionOptions: off });
  assert.equal(updates[0][1].email, 'deleted-1-a@b.co');
});

test('createMany', async () => {
  const users = new Users({ save: async (x) => x }, 'User');
  assert.equal((await users.createMany({ createPayloads: [{}, {}], transactionOptions: off })).length, 2);
});

test('getManyByIds passes the conditions, relations and select', async () => {
  let query;
  const users = new Users({ find: async (q) => ((query = q), []) }, 'User');
  const identifierOptions = [{ id: '1' }, { id: '2' }];
  await users.getManyByIds({ identifierOptions, relations: { posts: true }, queryOptions: { select: { id: true } } });
  assert.deepEqual(query, { where: identifierOptions, relations: { posts: true }, select: { id: true } });
  assert.deepEqual(await users.getManyByIds({ identifierOptions: [] }), []);
  await assert.rejects(users.getManyByIds({ identifierOptions: [{ id: undefined }] }), /Identifier/);
});