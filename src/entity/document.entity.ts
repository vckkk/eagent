import {
  Entity,
  Column,
  PrimaryColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

export type DocumentStatus = 'uploaded' | 'processing' | 'completed' | 'failed';

@Entity('document')
export class DocumentEntity {
  @PrimaryColumn({ length: 32 })
  id!: string;

  @Column({ length: 512 })
  name!: string;

  @Column({ length: 1024 })
  url!: string;

  @Column({ length: 64 })
  mimeType!: string;

  @Column({ type: 'bigint' })
  size!: number;

  @Column({
    type: 'enum',
    enum: ['uploaded', 'processing', 'completed', 'failed'],
    default: 'uploaded',
  })
  status!: DocumentStatus;

  @Column({ type: 'text', nullable: true })
  errorMessage?: string;

  @Column({ type: 'int', default: 0 })
  chunkCount!: number;

  @Column({ length: 36, nullable: true })
  taskId?: string;

  @Column({ length: 64, nullable: true })
  userId?: string;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt!: Date;
}
