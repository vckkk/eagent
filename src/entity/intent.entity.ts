import { BaseEntity } from './base';
import {
  Column,
  Entity,
  PrimaryGeneratedColumn,
  ManyToOne,
  OneToMany,
  JoinColumn,
} from 'typeorm';

@Entity('intent_domain')
export class IntentDomain extends BaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({
    comment: '域名称',
    type: 'varchar',
    length: 100,
    unique: true,
  })
  name!: string;

  @Column({
    comment: '域描述',
    type: 'text',
    nullable: true,
  })
  description?: string;

  @Column({
    comment: '是否启用',
    type: 'boolean',
    default: true,
  })
  enabled!: boolean;

  @OneToMany(() => IntentCategory, category => category.domain)
  categories!: IntentCategory[];
}

@Entity('intent_category')
export class IntentCategory extends BaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({
    comment: '类名称',
    type: 'varchar',
    length: 100,
  })
  name!: string;

  @Column({
    comment: '类描述',
    type: 'text',
    nullable: true,
  })
  description?: string;

  @Column({
    comment: '是否启用',
    type: 'boolean',
    default: true,
  })
  enabled!: boolean;

  @Column({
    comment: '域ID',
    type: 'varchar',
    length: 36,
  })
  domain_id!: string;

  @ManyToOne(() => IntentDomain, domain => domain.categories)
  @JoinColumn({ name: 'domain_id' })
  domain!: IntentDomain;

  @OneToMany(() => IntentTopic, topic => topic.category)
  topics!: IntentTopic[];
}

@Entity('intent_topic')
export class IntentTopic extends BaseEntity {
  @PrimaryGeneratedColumn('uuid')
  id!: string;

  @Column({
    comment: '主题名称',
    type: 'varchar',
    length: 100,
  })
  name!: string;

  @Column({
    comment: '主题描述',
    type: 'text',
    nullable: true,
  })
  description?: string;

  @Column({
    comment: '关键词列表（逗号分隔）',
    type: 'text',
    nullable: true,
  })
  keywords?: string;

  @Column({
    comment: '是否启用',
    type: 'boolean',
    default: true,
  })
  enabled!: boolean;

  @Column({
    comment: '类ID',
    type: 'varchar',
    length: 36,
  })
  category_id!: string;

  @ManyToOne(() => IntentCategory, category => category.topics)
  @JoinColumn({ name: 'category_id' })
  category!: IntentCategory;
}
