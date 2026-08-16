import { BeforeInsert, Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { BaseEntity } from './base';
import { nanoid } from 'nanoid';

@Entity('feedback', {
  comment: '用户对 AI 回复的反馈表',
})
export class Feedback extends BaseEntity {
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

  @Index()
  @Column({
    comment: '会话ID',
    type: 'varchar',
    length: 32,
  })
  conversation_id!: string;

  @Column({
    comment: '消息ID',
    type: 'varchar',
    length: 32,
    nullable: true,
  })
  message_id?: string;

  @Index()
  @Column({
    comment: '用户ID',
    type: 'varchar',
    length: 32,
    nullable: true,
  })
  user_id?: string;

  @Column({
    comment: '评分：1 点赞 / -1 点踩 / 0 无',
    type: 'tinyint',
    default: 0,
  })
  rating!: number;

  @Column({
    comment: '评论内容',
    type: 'text',
    nullable: true,
  })
  comment?: string;
}
