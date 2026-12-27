/**
 * Guards queries that read one record or change records. A condition with no
 * value can be dropped by the ORM, which then matches rows it should not.
 *
 * @param rejectNull TypeORM 0.3 also drops `null` (use `IsNull()` instead).
 * Prisma treats `null` as SQL NULL, so it is allowed there.
 */
export function assertSafeWhere(where: unknown, rejectNull = false): void {
  if (!where || typeof where !== 'object' || Object.keys(where).length === 0) {
    throw new Error('A non-empty identifier is required');
  }
  Object.values(where).forEach((value) => assertValue(value, rejectNull));
}

function assertValue(value: unknown, rejectNull: boolean): void {
  if (value === undefined || (rejectNull && value === null)) {
    throw new Error(`Identifier contains ${value === null ? 'a null' : 'an undefined'} value`);
  }
  if (Array.isArray(value)) {
    value.forEach((item) => assertValue(item, rejectNull));
    return;
  }
  // Class instances (Date, TypeORM's IsNull() etc.) are left alone.
  if (value && typeof value === 'object') {
    const prototype = Object.getPrototypeOf(value);
    if (prototype === Object.prototype || prototype === null) {
      assertSafeWhere(value, rejectNull);
    }
  }
}
