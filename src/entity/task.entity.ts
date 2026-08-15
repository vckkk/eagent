import {
  Entity,
  Column,
  PrimaryColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type TaskStatus = 'pending' | 'processing' | 'completed' | 'failed';

@Entity('task')
export class TaskEntity {
  @PrimaryColumn({ length: 36 })
  id!: string;

  @Column({ length: 32 })
  documentId!: string;

  @Column({
    type: 'enum',
    enum: ['pending', 'processing', 'completed', 'failed'],
    default: 'pending',
  })
  status!: TaskStatus;

  @Column({ type: 'int', default: 0 })
  progress!: number;

  @Column({ type: 'text', nullable: true })
  errorMessage!: string;

  @Column({ type: 'json', nullable: true })
  metadata!: Record<string, any>;

  @Column({ type: 'varchar', length: 32, nullable: true })
  userId?: string;

  @Column({ type: 'varchar', length: 32, nullable: true })
  knowledgeBaseId?: string;

  @Column({ type: 'int', default: 0 })
  retryCount!: number;

  @Column({ type: 'datetime', nullable: true })
  retryAt?: Date;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt!: Date;
}
