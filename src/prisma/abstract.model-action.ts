import { NotFoundException } from '@nestjs/common';
import {
  assertSafeWhere,
  computePaginationMeta,
  PaginationMeta,
} from '../core';

/** The part of a Prisma model delegate (e.g. `prisma.user`) that is used. */
export interface PrismaDelegate {
  create(args: any): PromiseLike<any>;
  createMany(args: any): PromiseLike<{ count: number }>;
  upsert(args: any): PromiseLike<any>;
  updateMany(args: any): PromiseLike<{ count: number }>;
  deleteMany(args: any): PromiseLike<{ count: number }>;
  findFirst(args: any): PromiseLike<any>;
  findMany(args: any): PromiseLike<any[]>;
  count(args?: any): PromiseLike<number>;
}

export type TransactionOptions =
  | { useTransaction: false }
  /** The `tx` client given to `prisma.$transaction(async (tx) => ...)`. */
  | { useTransaction: true; transaction: object };

export interface QueryShape<TInclude, TOrderBy> {
  paginationPayload?: { limit: number; page: number };
  relations?: TInclude;
  order?: TOrderBy;
}

export interface PaginatedResult<T> {
  payload: T[];
  paginationMeta: Partial<PaginationMeta>;
}

export abstract class PrismaModelAction<
  T,
  TWhere extends object = Record<string, unknown>,
  TCreate = Partial<T>,
  TUpdate = Partial<T>,
  TInclude = Record<string, unknown>,
  TOrderBy = Record<string, unknown> | Record<string, unknown>[],
  TSelect = Record<string, unknown>,
> {
  /**
   * @param client your PrismaClient (or PrismaService)
   * @param model the delegate name, e.g. `'user'`
   * @param settings set `softDelete` if the model has `isDeleted` and
   * `deletedAt` fields. Reads then skip soft deleted rows.
   */
  constructor(
    protected readonly client: object,
    protected readonly model: string,
    protected readonly settings: { softDelete?: boolean } = {},
  ) {}

  private live(where: object | undefined): object | undefined {
    if (!this.settings.softDelete) return where;
    return { AND: [where ?? {}, { deletedAt: null }] };
  }

  protected delegate(options?: TransactionOptions): PrismaDelegate {
    const client = options?.useTransaction ? options.transaction : this.client;
    const delegate = (client as Record<string, PrismaDelegate | undefined>)[this.model];
    if (!delegate) throw new Error(`Unknown Prisma model "${this.model}"`);
    return delegate;
  }

  async create(options: {
    createPayload: TCreate;
    transactionOptions: TransactionOptions;
  }): Promise<T> {
    return this.delegate(options.transactionOptions).create({
      data: options.createPayload,
    });
  }

  /** Returns the number created, not the records (a Prisma limitation). */
  async createMany(options: {
    createPayloads: TCreate[];
    transactionOptions: TransactionOptions;
  }): Promise<{ count: number }> {
    if (options.createPayloads.length === 0) return { count: 0 };
    return this.delegate(options.transactionOptions).createMany({
      data: options.createPayloads,
    });
  }

  async softDelete(options: {
    identifierOptions: TWhere;
    transactionOptions: TransactionOptions;
  }): Promise<{ count: number }> {
    if (!this.settings.softDelete) {
      throw new Error(`Soft delete is not enabled for "${this.model}"`);
    }
    assertSafeWhere(options.identifierOptions);
    return this.delegate(options.transactionOptions).updateMany({
      where: this.live(options.identifierOptions),
      data: { isDeleted: true, deletedAt: new Date() },
    });
  }

  /**
   * Looks records up by their `id` field. Unknown ids are left out and the
   * result is not in the order of `ids`.
   */
  async getManyByIds(options: {
    ids: (string | number)[];
    relations?: TInclude;
    queryOptions?: { select?: TSelect };
    transactionOptions?: TransactionOptions;
  }): Promise<T[]> {
    const { ids, relations, queryOptions, transactionOptions } = options;
    if (ids.length === 0) return [];
    assertSafeWhere({ ids }, true);
    const select = queryOptions?.select;
    if (select && relations) {
      throw new Error('Prisma does not allow select and relations together');
    }
    return this.delegate(transactionOptions).findMany({
      where: this.live({ id: { in: ids } }),
      include: relations,
      select,
    });
  }

  /** Updates every match and returns the first one. Scalar fields only. */
  async update(options: {
    updatePayload: TUpdate;
    identifierOptions: TWhere;
    transactionOptions: TransactionOptions;
  }): Promise<T | null> {
    const where = options.identifierOptions;
    assertSafeWhere(where);
    const delegate = this.delegate(options.transactionOptions);
    await delegate.updateMany({ where, data: options.updatePayload });
    return delegate.findFirst({ where });
  }

  /** Hard deletes every match. */
  async delete(options: {
    identifierOptions: TWhere;
    transactionOptions: TransactionOptions;
  }): Promise<{ count: number }> {
    assertSafeWhere(options.identifierOptions);
    return this.delegate(options.transactionOptions).deleteMany({
      where: options.identifierOptions,
    });
  }

  async get(options: {
    identifierOptions: TWhere;
    relations?: TInclude;
    queryOptions?: { select?: TSelect };
  }): Promise<T | null> {
    const { identifierOptions: where, relations, queryOptions } = options;
    assertSafeWhere(where);
    const select = queryOptions?.select;
    if (select && relations) {
      throw new Error('Prisma does not allow select and relations together');
    }
    return this.delegate().findFirst({
      where: this.live(where),
      include: relations,
      select,
    });
  }

  async getOrThrow(
    options: Parameters<this['get']>[0],
    name: string = 'Item',
  ): Promise<T> {
    const item = await this.get(options);
    if (!item) throw new NotFoundException(`${name} not found`);
    return item;
  }

  async find(
    options: QueryShape<TInclude, TOrderBy> & {
      findOptions?: TWhere;
      transactionOptions: TransactionOptions;
    },
  ): Promise<PaginatedResult<T>> {
    return this.paginate(
      this.delegate(options.transactionOptions),
      options.findOptions,
      options,
    );
  }

  async list(
    options: QueryShape<TInclude, TOrderBy> & { filterRecordOptions?: TWhere },
  ): Promise<PaginatedResult<T>> {
    return this.paginate(this.delegate(), options.filterRecordOptions, options);
  }

  /** Upserts when the entity has an `id`, otherwise creates. Scalar fields only. */
  async save(options: {
    entity: T;
    transactionOptions: TransactionOptions;
  }): Promise<T> {
    const delegate = this.delegate(options.transactionOptions);
    const data = options.entity as T & { id?: unknown };
    if (data.id === undefined || data.id === null) {
      return delegate.create({ data });
    }
    return delegate.upsert({ where: { id: data.id }, create: data, update: data });
  }

  async count(options: { where?: TWhere } = {}): Promise<number> {
    return this.delegate().count({ where: this.live(options.where) });
  }

  private async paginate(
    delegate: PrismaDelegate,
    filter: TWhere | undefined,
    { paginationPayload, relations, order }: QueryShape<TInclude, TOrderBy>,
  ): Promise<PaginatedResult<T>> {
    const where = this.live(filter);
    const query = { where, include: relations, orderBy: order };

    if (!paginationPayload) {
      const payload: T[] = await delegate.findMany(query);
      return { payload, paginationMeta: { total: payload.length } };
    }

    const limit = +paginationPayload.limit;
    const page = +paginationPayload.page;
    const [payload, total] = await Promise.all([
      delegate.findMany({ ...query, take: limit, skip: limit * (page - 1) }),
      delegate.count({ where }),
    ]);

    return { payload, paginationMeta: computePaginationMeta(total, limit, page) };
  }
}
