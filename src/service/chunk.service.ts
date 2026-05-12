import { Provide, Inject } from '@midwayjs/core';
import {
  chunkSplitterPrompt,
  chunkSplitterSystemPrompt,
} from '@/prompt/chunk-splitter.prompt';
import { LLMService } from '@/infra/service/llm.service';
import type {
  StructuredChunk,
  ChunkMetadata,
} from '@/interfaces/chunk.interface';
import { nanoid } from 'nanoid';

interface Message {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

@Provide()
export class ChunkService {
  @Inject()
  llmService!: LLMService;

  private readonly SEGMENT_SIZE = 2000;

  async splitDocument(
    content: string,
    source: string,
    options?: { page?: number; chapter?: string; docType?: string }
  ): Promise<StructuredChunk[]> {
    const segments = this.preprocessLongDocument(content);
    const chunkPromises = segments.map((segment, index) =>
      this.splitSegment(segment, source, {
        ...options,
        page: options?.page ? options.page + index : undefined,
      })
    );
    const results = await Promise.all(chunkPromises);
    return results.flat();
  }

  private preprocessLongDocument(content: string): string[] {
    const segments: string[] = [];
    let currentSegment = '';
    const sentences = content.split(/(?<=[。！？；])/g);

    for (const sentence of sentences) {
      if (currentSegment.length + sentence.length <= this.SEGMENT_SIZE) {
        currentSegment += sentence;
      } else {
        if (currentSegment) segments.push(currentSegment.trim());
        currentSegment = sentence;
      }
    }

    if (currentSegment.trim()) segments.push(currentSegment.trim());
    return segments;
  }

  private async splitSegment(
    segment: string,
    source: string,
    options?: { page?: number; chapter?: string; docType?: string }
  ): Promise<StructuredChunk[]> {
    const prompt = chunkSplitterPrompt.replace('{{CONTENT}}', segment);

    const messages: Message[] = [
      { role: 'system', content: chunkSplitterSystemPrompt },
      { role: 'user', content: prompt },
    ];

    const response = await (this.llmService.chat as any)(messages);

    try {
      const chunks: Omit<StructuredChunk, 'id'>[] = JSON.parse(response.result);
      const baseMetadata: ChunkMetadata = {
        source,
        page: options?.page,
        chapter: options?.chapter,
        docType: options?.docType,
        createdAt: new Date().toISOString(),
      };

      return chunks.map(chunk => ({
        ...chunk,
        id: nanoid(),
        metadata: { ...baseMetadata, ...chunk.metadata },
      }));
    } catch {
      return [
        {
          id: nanoid(),
          metadata: {
            source,
            page: options?.page,
            chapter: options?.chapter,
            docType: options?.docType,
            createdAt: new Date().toISOString(),
          },
          keywords: [],
          summary: segment.substring(0, 100),
          question: '关于此段内容的问题',
          content: segment,
        },
      ];
    }
  }
}
