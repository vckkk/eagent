import { BeforeInsert, Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { BaseEntity } from './base';
import { nanoid } from 'nanoid';

@Entity('llm_trace', {
  comment: 'LLM调用链路追踪表',
})
@Index('idx_conversation_time', ['conversation_id', 'created_at'])
@Index('idx_model_time', ['model', 'created_at'])
@Index('idx_trace_id', ['trace_id'])
export class LLMTrace extends BaseEntity {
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
    nullable: true,
  })
  conversation_id?: string;

  @Column({
    comment: '用户ID',
    type: 'varchar',
    length: 32,
    nullable: true,
  })
  user_id?: string;

  @Column({
    comment: 'LLM提供者',
    type: 'varchar',
    length: 32,
  })
  provider!: string;

  @Column({
    comment: '模型名称',
    type: 'varchar',
    length: 64,
  })
  model!: string;

  @Column({
    comment: '操作类型',
    type: 'varchar',
    length: 32,
  })
  operation!: string;

  @Column({
    comment: '请求Token数',
    type: 'int',
    default: 0,
  })
  prompt_tokens!: number;

  @Column({
    comment: '响应Token数',
    type: 'int',
    default: 0,
  })
  completion_tokens!: number;

  @Column({
    comment: '总Token数',
    type: 'int',
    default: 0,
  })
  total_tokens!: number;

  @Column({
    comment: '调用耗时(ms)',
    type: 'int',
  })
  duration!: number;

  @Column({
    comment: '是否成功',
    type: 'tinyint',
  })
  success!: number;

  @Column({
    comment: '错误消息',
    type: 'text',
    nullable: true,
  })
  error_message?: string;

  @Column({
    comment: '追踪ID(用于关联)',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  trace_id?: string;

  @BeforeInsert()
  generateIdIfNotSet() {
    if (!this.id) {
      this.id = nanoid(20);
    }
  }
}
