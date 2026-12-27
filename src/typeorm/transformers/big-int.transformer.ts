import { ValueTransformer } from 'typeorm';

export const bigintTransformer: ValueTransformer = {
  // JS -> DB
  to: (value?: number | null) => value,
  // DB -> JS
  from: (value?: string | null) =>
    value === null || value === undefined ? value : Number(value),
};
