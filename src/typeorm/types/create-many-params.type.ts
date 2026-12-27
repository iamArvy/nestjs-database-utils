import { DeepPartial, EntityManager } from 'typeorm';

export type CreateManyRecordParams<E> = {
  createPayloads: DeepPartial<E>[];
  transactionOptions:
    | {
        useTransaction: false;
      }
    | {
        useTransaction: true;
        transaction: EntityManager;
      };
};
