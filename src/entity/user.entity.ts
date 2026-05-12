import { nanoid } from 'nanoid';
import { BeforeInsert, Column, Entity, PrimaryColumn } from 'typeorm';
import { BaseEntity } from './base';

@Entity('user', {
  comment: '用户表',
})
export class User extends BaseEntity {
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
    comment: '用户名',
    type: 'varchar',
    unique: true,
    length: 128,
  })
  username!: string;

  @Column({
    comment: '用户密码',
    type: 'varchar',
    length: 255,
  })
  password!: string;

  @Column({
    comment: '用户角色',
    type: 'enum',
    enum: ['user', 'admin'],
    nullable: true,
    default: 'user',
  })
  role!: string;

  @Column({
    comment: '用户邮箱',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  email?: string;

  @Column({
    comment: '用户手机号',
    length: 20,
    type: 'varchar',
    nullable: true,
  })
  phone?: string;
}
