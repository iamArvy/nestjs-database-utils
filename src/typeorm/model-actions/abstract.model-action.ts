import {
  DeepPartial,
  DeleteResult,
  EntityManager,
  EntityTarget,
  FindOptionsOrder,
  FindOptionsRelations,
  FindOptionsSelect,
  FindOptionsWhere,
  In,
  IsNull,
  ObjectLiteral,
  Repository,
  UpdateResult,
} from "typeorm";
import {
  CountRecordsGeneric,
  CreateRecordGeneric,
  DeleteRecordGeneric,
  FindRecordGeneric,
  GetManyRecordOptions,
  GetRecordOptions,
  ListRecordGeneric,
  SaveRecordGeneric,
  TransactionOptions,
  UpdateRecordGeneric,
} from "./options";
import { NotFoundException } from "@nestjs/common";
import {
  assertSafeWhere,
  computePaginationMeta,
  PaginationMeta,
} from "../../core";
import { CreateManyRecordParams, SoftDeleteParams } from "../types";
import { QueryDeepPartialEntity } from "typeorm/browser";

export abstract class AbstractModelAction<T extends ObjectLiteral> {
  protected readonly repository: Repository<T>;
  model: EntityTarget<T>;

  constructor(repository: Repository<T>, model: EntityTarget<T>) {
    this.repository = repository;
    this.model = model;
  }

  async create(createRecordOptions: CreateRecordGeneric<T>): Promise<T> {
    const { createPayload, transactionOptions } = createRecordOptions;

    const modelRepository = transactionOptions.useTransaction
      ? transactionOptions.transaction.getRepository(this.model)
      : this.repository;

    return await modelRepository.save(createPayload);
  }

  async createMany({
    createPayloads,
    transactionOptions,
  }: CreateManyRecordParams<T>): Promise<T[]> {
    if (createPayloads.length === 0) return [];

    const modelRepository = transactionOptions.useTransaction
      ? transactionOptions.transaction.getRepository(this.model)
      : this.repository;

    return await modelRepository.save(createPayloads as DeepPartial<T>[]);
  }

  async update(updateRecordOptions: UpdateRecordGeneric<T>): Promise<T | null> {
    const { updatePayload, identifierOptions, transactionOptions } =
      updateRecordOptions;
    assertSafeWhere(identifierOptions, true);

    const modelRepository = transactionOptions.useTransaction
      ? transactionOptions.transaction.getRepository(this.model)
      : this.repository;

    await modelRepository.update(identifierOptions, updatePayload);
    return await modelRepository.findOne({ where: identifierOptions });
  }

  async delete(
    deleteRecordOptions: DeleteRecordGeneric<T>,
  ): Promise<DeleteResult> {
    const { identifierOptions, transactionOptions } = deleteRecordOptions;
    assertSafeWhere(identifierOptions, true);

    const modelRepository = transactionOptions.useTransaction
      ? transactionOptions.transaction.getRepository(this.model)
      : this.repository;

    return await modelRepository.delete(identifierOptions);
  }

  protected softDeletePayload(record: T): QueryDeepPartialEntity<T> {
    return {};
  }

  /**
   * Sets `isDeleted` and `deletedAt` in one query. The entity must extend
   * `SoftDeleteEntity`. Rows already soft deleted are left untouched.
   */
  async softDelete({
    identifierOptions,
    transactionOptions,
  }: SoftDeleteParams<T>): Promise<number> {
    assertSafeWhere(identifierOptions, true);

    const run = async (manager: EntityManager) => {
      const repository = manager.getRepository(this.model);
      // already soft deleted rows are not returned
      const records = await repository.find({ where: identifierOptions });

      for (const record of records) {
        await repository.update(
          { id: record.id } as unknown as FindOptionsWhere<T>,
          {
            ...(this.softDeletePayload(record) as object),
            isDeleted: true,
            deletedAt: new Date(),
          } as any,
        );
      }

      return records.length;
    };

    return transactionOptions.useTransaction
      ? run(transactionOptions.transaction)
      : this.repository.manager.transaction(run);
  }

  /**
   * Looks records up by their `id` column. Unknown ids are left out and the
   * result is not in the order of `ids`.
   */
  async getManyByIds({
    identifierOptions,
    relations,
    queryOptions,
    transactionOptions,
  }: GetManyRecordOptions<T>): Promise<T[]> {
    if (identifierOptions.length === 0) return [];
    identifierOptions.forEach((where) => assertSafeWhere(where, true));

    const modelRepository = transactionOptions?.useTransaction
      ? transactionOptions.transaction.getRepository(this.model)
      : this.repository;

    return await modelRepository.find({
      where: identifierOptions,
      relations,
      select: queryOptions?.select,
    });
  }

  async get(getRecordOptions: GetRecordOptions<T>): Promise<T | null> {
    const { identifierOptions, queryOptions, relations } = getRecordOptions;
    assertSafeWhere(identifierOptions, true);

    return await this.repository.findOne({
      where: identifierOptions,
      relations,
      ...queryOptions,
    });
  }

  async getOrThrow(
    getRecordOptions: GetRecordOptions<T>,
    name: string = "Item",
  ): Promise<T> {
    const item = await this.get(getRecordOptions);
    if (!item) throw new NotFoundException(`${name} not found`);
    return item;
  }

  async find(findRecordOptions: FindRecordGeneric<T>): Promise<{
    payload: T[];
    paginationMeta: Partial<PaginationMeta>;
  }> {
    const { findOptions, transactionOptions, paginationPayload, order } =
      findRecordOptions;

    const modelRepository = transactionOptions.useTransaction
      ? transactionOptions.transaction.getRepository(this.model)
      : this.repository;

    const orderBy = (order ?? {}) as FindOptionsOrder<T>;

    if (paginationPayload) {
      const { limit, page } = paginationPayload;

      const [query, total] = await Promise.all([
        modelRepository.find({
          where: findOptions,
          take: +limit,
          skip: +limit * (+page - 1),
          order: orderBy,
        }),
        modelRepository.count({ where: findOptions }),
      ]);

      return {
        payload: query,
        paginationMeta: computePaginationMeta(total, +limit, +page),
      };
    }

    const query = await modelRepository.find({
      where: findOptions,
      order: orderBy,
    });

    return {
      payload: query,
      paginationMeta: { total: query.length },
    };
  }

  async list(listRecordOptions: ListRecordGeneric<T>): Promise<{
    payload: T[];
    paginationMeta: Partial<PaginationMeta>;
  }> {
    const { paginationPayload, filterRecordOptions, relations, order } =
      listRecordOptions;

    const orderBy = (order ?? {}) as FindOptionsOrder<T>;

    if (paginationPayload) {
      const { limit, page } = paginationPayload;

      const [query, total] = await Promise.all([
        this.repository.find({
          where: filterRecordOptions as FindOptionsWhere<T>,
          relations,
          take: +limit,
          skip: +limit * (+page - 1),
          order: orderBy,
        }),
        this.repository.count({
          where: filterRecordOptions as FindOptionsWhere<T>,
        }),
      ]);

      return {
        payload: query,
        paginationMeta: computePaginationMeta(total, +limit, +page),
      };
    }

    const query = await this.repository.find({
      where: filterRecordOptions as FindOptionsWhere<T>,
      relations,
      order: orderBy,
    });

    return {
      payload: query,
      paginationMeta: { total: query.length },
    };
  }

  async save(saveRecordOptions: SaveRecordGeneric<T>): Promise<T> {
    const { entity, transactionOptions } = saveRecordOptions;

    const modelRepository = transactionOptions.useTransaction
      ? transactionOptions.transaction.getRepository(this.model)
      : this.repository;

    return await modelRepository.save(entity);
  }

  async count(options: CountRecordsGeneric<T> = {}) {
    return await this.repository.count(options);
  }
}
