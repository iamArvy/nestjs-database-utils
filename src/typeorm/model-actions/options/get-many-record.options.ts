import {
  ObjectLiteral,
  FindOptionsWhere,
  FindOptionsRelations,
  FindOptionsSelect,
} from "typeorm";
import { TransactionOptions } from "./transaction.options";

export type GetManyRecordOptions<T extends ObjectLiteral> = {
  identifierOptions: FindOptionsWhere<T>[];
  relations?: FindOptionsRelations<T>;
  queryOptions?: { select?: FindOptionsSelect<T> };
  transactionOptions?: TransactionOptions;
};
