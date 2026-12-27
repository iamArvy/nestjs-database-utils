import { EntityManager, FindOptionsWhere } from 'typeorm';

export type SoftDeleteParams<T> = {
  identifierOptions: FindOptionsWhere<T>;
  transactionOptions:
    | {
        useTransaction: false;
      }
    | {
        useTransaction: true;
        transaction: EntityManager;
      };
};
