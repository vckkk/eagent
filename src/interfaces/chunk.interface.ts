export interface ChunkMetadata {
  source: string;
  page?: number;
  chapter?: string;
  docType?: string;
  createdAt?: string;
}

export interface StructuredChunk {
  id: string;
  metadata: ChunkMetadata;
  keywords: string[];
  summary: string;
  question: string;
  content: string;
  contentVector?: number[];
  summaryVector?: number[];
  questionVector?: number[];
}

export interface ChunkQueryResult {
  chunk: StructuredChunk;
  score: number;
  vectorType: 'content' | 'summary' | 'question';
}
