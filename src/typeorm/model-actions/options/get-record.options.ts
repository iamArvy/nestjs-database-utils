import {
  ObjectLiteral,
  FindOptionsWhere,
  FindOptionsRelations,
  FindOneOptions,
  FindOptionsSelect,
} from 'typeorm';

export type GetRecordOptions<T extends ObjectLiteral> = {
  identifierOptions: FindOptionsWhere<T>;
  queryOptions?: {
    select?: FindOptionsSelect<T>;
    cache?: boolean | number;
    lock?: FindOneOptions['lock'];
  };
  relations?: FindOptionsRelations<T>;
};
