import { BeforeInsert, Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { BaseEntity } from './base';
import { nanoid } from 'nanoid';

@Entity('conversation_metric', {
  comment: '对话统计表',
})
@Index('idx_metric_date', ['metric_date'])
export class ConversationMetric extends BaseEntity {
  @PrimaryColumn({
    comment: '主表ID',
    type: 'varchar',
    length: 20,
  })
  id!: string;

  @Column({
    comment: '统计日期',
    type: 'varchar',
    length: 10,
  })
  metric_date!: string;

  @Column({
    comment: '新增会话数',
    type: 'int',
    default: 0,
  })
  new_conversations!: number;

  @Column({
    comment: '总消息数',
    type: 'int',
    default: 0,
  })
  total_messages!: number;

  @Column({
    comment: '用户消息数',
    type: 'int',
    default: 0,
  })
  user_messages!: number;

  @Column({
    comment: '助手消息数',
    type: 'int',
    default: 0,
  })
  assistant_messages!: number;

  @Column({
    comment: '活跃用户数',
    type: 'int',
    default: 0,
  })
  active_users!: number;

  @Column({
    comment: 'API调用次数',
    type: 'int',
    default: 0,
  })
  api_calls!: number;

  @Column({
    comment: 'LLM调用次数',
    type: 'int',
    default: 0,
  })
  llm_calls!: number;

  @BeforeInsert()
  generateIdIfNotSet() {
    if (!this.id) {
      this.id = nanoid(20);
    }
  }
}
