import { BeforeInsert, Column, Entity, Index, PrimaryColumn } from 'typeorm';
import { BaseEntity } from './base';
import { nanoid } from 'nanoid';

@Entity('api_metric', {
  comment: 'API请求指标表',
})
@Index('idx_path_time', ['path', 'created_at'])
@Index('idx_user_time', ['user_id', 'created_at'])
export class ApiMetric extends BaseEntity {
  @PrimaryColumn({
    comment: '主表ID',
    type: 'varchar',
    length: 20,
  })
  id!: string;

  @Column({
    comment: '用户ID',
    type: 'varchar',
    length: 32,
    nullable: true,
  })
  user_id?: string;

  @Column({
    comment: '请求路径',
    type: 'varchar',
    length: 255,
  })
  path!: string;

  @Column({
    comment: '请求方法',
    type: 'varchar',
    length: 10,
  })
  method!: string;

  @Column({
    comment: 'HTTP状态码',
    type: 'int',
  })
  status_code!: number;

  @Column({
    comment: '响应时间(ms)',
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

  @BeforeInsert()
  generateIdIfNotSet() {
    if (!this.id) {
      this.id = nanoid(20);
    }
  }
}
