import { FindOptionsWhere, ObjectLiteral } from 'typeorm';
import { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';

import { TransactionOptions } from './transaction.options';

export type UpdateRecordGeneric<T extends ObjectLiteral> = {
  updatePayload: QueryDeepPartialEntity<T>;
  identifierOptions: FindOptionsWhere<T>;
  transactionOptions: TransactionOptions;
};
