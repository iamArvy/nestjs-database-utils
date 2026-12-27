import { FindManyOptions, ObjectLiteral } from 'typeorm';

export type CountRecordsGeneric<T extends ObjectLiteral> = FindManyOptions<T>;
