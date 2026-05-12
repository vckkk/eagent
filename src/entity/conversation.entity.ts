import {
  Column,
  Entity,
  Unique,
  Index,
  PrimaryColumn,
  BeforeInsert,
} from 'typeorm';
import { nanoid } from 'nanoid';
import { BaseEntity } from './base';

@Entity('conversation', {
  comment: '会话表',
})
@Unique('uk_conversation_user', ['cid', 'user_id'])
@Index('idx_user_time', ['user_id', 'last_time'])
export class Conversation extends BaseEntity {
  @BeforeInsert()
  generateIdIfNotSet() {
    if (!this.id) {
      this.id = nanoid(20);
    }
  }
  @PrimaryColumn({
    comment: '主表ID',
    type: 'varchar',
    length: 20,
  })
  id!: string;

  @Column({
    comment: '会话ID',
    type: 'varchar',
    length: 64,
  })
  cid!: string;

  @Column({
    comment: '用户ID',
    type: 'varchar',
    length: 32,
  })
  user_id!: string;

  @Column({
    comment: '会话名称',
    type: 'varchar',
    length: 255,
    default: 'unknown',
  })
  title!: string;

  @Column({
    comment: '最后消息时间',
    type: 'timestamp',
    nullable: true,
  })
  last_time!: string;

  // @CreateDateColumn({
  //   comment: '创建时间',
  //   type: 'datetime',
  //   default: () => 'CURRENT_TIMESTAMP(6)',
  // })
  // created_at!: string;

  // @UpdateDateColumn({
  //   comment: '更新时间',
  //   type: 'datetime',
  //   default: () => 'CURRENT_TIMESTAMP(6)',
  // })
  // updated_at!: string;

  // @DeleteDateColumn({
  //   comment: '删除时间',
  //   type: 'datetime',
  //   nullable: true,
  // })
  // deleted_at?: string;
}
