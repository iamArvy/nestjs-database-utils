# @iamavy/nestjs-database-utils

Model actions, pagination and base entities for NestJS. Pick your ORM through
the import path.

| Import                                  | Contents                                             |
| --------------------------------------- | ---------------------------------------------------- |
| `@iamavy/nestjs-database-utils/typeorm` | `AbstractModelAction`, entities, types, transformers |
| `@iamavy/nestjs-database-utils/prisma`  | `PrismaModelAction`                                  |
| `@iamavy/nestjs-database-utils`         | pagination only, no ORM                              |

## Installation

One package covers both. Install it with the ORM you use:

```bash
npm install @iamavy/nestjs-database-utils @nestjs/swagger class-validator

# then, if you don't have it already
npm install typeorm          # TypeORM
npm install @prisma/client   # Prisma
```

## TypeORM

Supports TypeORM 0.3 and 1.x.

```ts
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Column, Entity, Repository } from 'typeorm';
import { AbstractModelAction, BaseEntity } from '@iamavy/nestjs-database-utils/typeorm';

@Entity()
export class User extends BaseEntity {
  @Column()
  email!: string;
}

@Injectable()
export class UserModelAction extends AbstractModelAction<User> {
  constructor(@InjectRepository(User) repository: Repository<User>) {
    super(repository, User);
  }
}
```

For transactions, pass the `EntityManager`:

```ts
await dataSource.transaction((manager) =>
  users.create({
    createPayload: { email: 'a@b.co' },
    transactionOptions: { useTransaction: true, transaction: manager },
  }),
);
```

### Soft delete

`softDelete()` sets `isDeleted` and `deletedAt` on entities that extend
`SoftDeleteEntity`, and returns the number of records deleted. TypeORM then
hides those rows from reads. `delete()` is still a hard delete.

Override `softDeletePayload` to change other fields at the same time, such as
unique ones that must be freed for reuse:

```ts
protected override softDeletePayload(user: User) {
  return { email: `deleted-${user.id}-${user.email}` };
}
```

Make sure the column is long enough for the new value.

### Get many records

Each object is one condition. A record matching **any** of them is returned.

```ts
await users.getManyByIds({
  identifierOptions: [{ id: firstId }, { id: secondId }],
  relations: { posts: true },
  queryOptions: { select: { id: true, email: true } },
});
```

The entity timestamps use the `timestamp` column type.

## Prisma

```ts
import { Injectable } from '@nestjs/common';
import { Prisma, User } from '@prisma/client'; // or your generated client path
import { PrismaModelAction } from '@iamavy/nestjs-database-utils/prisma';

@Injectable()
export class UserModelAction extends PrismaModelAction<
  User,
  Prisma.UserWhereInput,
  Prisma.UserCreateInput,
  Prisma.UserUpdateManyMutationInput,
  Prisma.UserInclude,
  Prisma.UserOrderByWithRelationInput
> {
  constructor(prisma: PrismaService) {
    super(prisma, 'user');
  }
}
```

`PrismaService` is your own injectable PrismaClient. For transactions, pass the
`tx` client:

```ts
await prisma.$transaction((tx) =>
  users.create({
    createPayload: { email: 'a@b.co' },
    transactionOptions: { useTransaction: true, transaction: tx },
  }),
);
```

Differences from the TypeORM version:

- `createMany` returns `{ count }`, not the records.
- `getManyByIds` and `get` take `relations` or `select`, not both.
- `update` and `save` handle scalar fields, not nested relation writes.
- `save` assumes the primary key is called `id`.
- There are no base entities; define fields in your Prisma schema.

For soft delete, add `isDeleted Boolean @default(false)` and
`deletedAt DateTime?` to the model, and enable it:

```ts
super(prisma, 'user', { softDelete: true });
```

`get`, `getManyByIds`, `find`, `list` and `count` then skip deleted rows.
Records loaded through `relations` are not filtered.

In the Prisma version, `getManyByIds` takes a list of ids, and `softDelete`
returns `{ count }`:

```ts
await users.getManyByIds({ ids: [firstId, secondId] });
```

## Methods

`create`, `createMany`, `update`, `delete`, `softDelete`, `get`, `getOrThrow`,
`getManyByIds`, `find`, `list`, `save`, `count`.

`get`, `update`, `delete` and `softDelete` reject empty or `undefined`
identifiers (TypeORM: `null` too, so use `IsNull()`).

`find` and `list` return `{ payload, paginationMeta }`. `PaginationValidator`
validates `page` and `limit` query parameters.

## Development

```bash
npm install
npm test
```