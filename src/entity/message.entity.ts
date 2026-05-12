import { BeforeInsert, Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { BaseEntity } from './base';
import { nanoid } from 'nanoid';

@Entity('message', {
  comment: '消息表',
})
@Index('idx_conversation_user_time', [
  'conversation_id',
  'user_id',
  'created_at',
])
@Index('idx_conversation_summary', ['conversation_id', 'user_id', 'created_at'])
export class Message extends BaseEntity {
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
    length: 32,
  })
  conversation_id!: string;

  @Column({
    comment: '用户ID',
    type: 'varchar',
    length: 32,
  })
  user_id!: string;

  @Column({
    comment: '消息类型',
    type: 'enum',
    enum: ['user', 'assistant'],
  })
  role!: string;

  @Column({
    comment: '消息内容',
    type: 'longtext',
  })
  content!: string;
}
