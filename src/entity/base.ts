// 基础实体 包含基础字段 created_at updated_at deleted_at
import {
  Column,
  CreateDateColumn,
  DeleteDateColumn,
  UpdateDateColumn,
  BaseEntity as TypeOrmBaseEntity,
} from 'typeorm';

export abstract class BaseEntity extends TypeOrmBaseEntity {
  abstract id: string;

  @CreateDateColumn({
    comment: '创建时间',
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP(6)',
  })
  created_at!: string;

  @UpdateDateColumn({
    comment: '更新时间',
    type: 'timestamp',
    default: () => 'CURRENT_TIMESTAMP(6)',
  })
  updated_at!: string;

  @Column({
    comment: '最后活跃时间',
    type: 'timestamp',
    precision: 0,
    default: () => 'CURRENT_TIMESTAMP()',
    nullable: true,
  })
  last_time!: string;

  @DeleteDateColumn({
    comment: '删除时间',
    type: 'timestamp',
    nullable: true,
  })
  deleted_at?: string;
}
