import { Column, DeleteDateColumn } from 'typeorm';

import { BaseEntity } from './base.entity';

export abstract class SoftDeleteEntity extends BaseEntity {
  @Column({ type: 'boolean', default: false, name: 'is_deleted' })
  isDeleted!: boolean;

  // @Column({ type: 'timestamp', nullable: true, name: 'deleted_at' })
  @DeleteDateColumn({ name: 'deleted_at' })
  deletedAt?: Date;
}
