import {
  Entity,
  Column,
  PrimaryColumn,
  CreateDateColumn,
  UpdateDateColumn,
} from 'typeorm';

@Entity('chunk')
export class ChunkEntity {
  @PrimaryColumn({ length: 64 })
  id!: string;

  @Column({ type: 'json' })
  metadata!: Record<string, any>;

  @Column({ type: 'simple-array' })
  keywords!: string[];

  @Column({ length: 1024 })
  summary!: string;

  @Column({ length: 1024 })
  question!: string;

  @Column({ type: 'text' })
  content!: string;

  @Column({ type: 'text', nullable: true })
  contentVector!: string;

  @Column({ type: 'text', nullable: true })
  summaryVector!: string;

  @Column({ type: 'text', nullable: true })
  questionVector!: string;

  @CreateDateColumn({ type: 'timestamp' })
  createdAt!: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  updatedAt!: Date;
}
