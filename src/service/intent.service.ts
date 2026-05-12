import { Provide, Inject } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository } from 'typeorm';
import {
  IntentDomain,
  IntentCategory,
  IntentTopic,
} from '@/entity/intent.entity';
import {
  DomainDTO,
  CategoryDTO,
  TopicDTO,
  IntentRecognitionDTO,
  IntentScoreDTO,
} from '@/validation/intent.validation';
import { LLMService } from '@/infra/service/llm.service';
import { intentPrompts, renderPrompt } from '@/prompt/intent.prompt';

export interface IntentResult {
  domain: string;
  domainId: string;
  category: string;
  categoryId: string;
  topic: string;
  topicId: string;
  score: number;
  keywords: string[];
}

export interface ScoreResult {
  intentId: string;
  intentType: 'domain' | 'category' | 'topic';
  name: string;
  score: number;
}

export interface RewriteResult {
  rewritten: string;
  subQuestions: string[];
}

@Provide()
export class IntentService {
  @InjectEntityModel(IntentDomain)
  domainRepository!: Repository<IntentDomain>;

  @InjectEntityModel(IntentCategory)
  categoryRepository!: Repository<IntentCategory>;

  @InjectEntityModel(IntentTopic)
  topicRepository!: Repository<IntentTopic>;

  @Inject()
  llmService!: LLMService;

  async createDomain(dto: DomainDTO): Promise<IntentDomain> {
    const domain = new IntentDomain();
    domain.name = dto.name;
    domain.description = dto.description;
    domain.enabled = dto.enabled ?? true;
    return await this.domainRepository.save(domain);
  }

  async updateDomain(id: string, dto: DomainDTO): Promise<IntentDomain | null> {
    const domain = await this.domainRepository.findOneBy({ id });
    if (!domain) return null;
    domain.name = dto.name ?? domain.name;
    domain.description = dto.description ?? domain.description;
    if (dto.enabled !== undefined) domain.enabled = dto.enabled;
    return await this.domainRepository.save(domain);
  }

  async deleteDomain(id: string): Promise<boolean> {
    const result = await this.domainRepository.delete(id);
    return result.affected !== 0;
  }

  async getDomain(id: string): Promise<IntentDomain | null> {
    return await this.domainRepository.findOneBy({ id });
  }

  async listDomains(): Promise<IntentDomain[]> {
    return await this.domainRepository.find({ where: { enabled: true } });
  }

  async createCategory(dto: CategoryDTO): Promise<IntentCategory | null> {
    const domain = await this.domainRepository.findOneBy({ id: dto.domain_id });
    if (!domain) return null;
    const category = new IntentCategory();
    category.name = dto.name;
    category.description = dto.description;
    category.enabled = dto.enabled ?? true;
    category.domain_id = dto.domain_id;
    return await this.categoryRepository.save(category);
  }

  async updateCategory(
    id: string,
    dto: CategoryDTO
  ): Promise<IntentCategory | null> {
    const category = await this.categoryRepository.findOneBy({ id });
    if (!category) return null;
    if (dto.domain_id) {
      const domain = await this.domainRepository.findOneBy({
        id: dto.domain_id,
      });
      if (!domain) return null;
      category.domain_id = dto.domain_id;
    }
    category.name = dto.name ?? category.name;
    category.description = dto.description ?? category.description;
    if (dto.enabled !== undefined) category.enabled = dto.enabled;
    return await this.categoryRepository.save(category);
  }

  async deleteCategory(id: string): Promise<boolean> {
    const result = await this.categoryRepository.delete(id);
    return result.affected !== 0;
  }

  async getCategory(id: string): Promise<IntentCategory | null> {
    return await this.categoryRepository.findOneBy({ id });
  }

  async listCategories(domainId?: string): Promise<IntentCategory[]> {
    const where: Record<string, any> = { enabled: true };
    if (domainId) where.domain_id = domainId;
    return await this.categoryRepository.find({ where });
  }

  async createTopic(dto: TopicDTO): Promise<IntentTopic | null> {
    const category = await this.categoryRepository.findOneBy({
      id: dto.category_id,
    });
    if (!category) return null;
    const topic = new IntentTopic();
    topic.name = dto.name;
    topic.description = dto.description;
    topic.keywords = dto.keywords;
    topic.enabled = dto.enabled ?? true;
    topic.category_id = dto.category_id;
    return await this.topicRepository.save(topic);
  }

  async updateTopic(id: string, dto: TopicDTO): Promise<IntentTopic | null> {
    const topic = await this.topicRepository.findOneBy({ id });
    if (!topic) return null;
    if (dto.category_id) {
      const category = await this.categoryRepository.findOneBy({
        id: dto.category_id,
      });
      if (!category) return null;
      topic.category_id = dto.category_id;
    }
    topic.name = dto.name ?? topic.name;
    topic.description = dto.description ?? topic.description;
    topic.keywords = dto.keywords ?? topic.keywords;
    if (dto.enabled !== undefined) topic.enabled = dto.enabled;
    return await this.topicRepository.save(topic);
  }

  async deleteTopic(id: string): Promise<boolean> {
    const result = await this.topicRepository.delete(id);
    return result.affected !== 0;
  }

  async getTopic(id: string): Promise<IntentTopic | null> {
    return await this.topicRepository.findOneBy({ id });
  }

  async listTopics(categoryId?: string): Promise<IntentTopic[]> {
    const where: Record<string, any> = { enabled: true };
    if (categoryId) where.category_id = categoryId;
    return await this.topicRepository.find({ where });
  }

  async getIntentTree(): Promise<any[]> {
    const domains = await this.domainRepository.find({
      where: { enabled: true },
      relations: ['categories', 'categories.topics'],
    });

    return domains.map(domain => ({
      id: domain.id,
      name: domain.name,
      description: domain.description,
      type: 'domain',
      children: domain.categories
        .filter(cat => cat.enabled)
        .map(category => ({
          id: category.id,
          name: category.name,
          description: category.description,
          type: 'category',
          parentId: domain.id,
          children: category.topics
            .filter(topic => topic.enabled)
            .map(topic => ({
              id: topic.id,
              name: topic.name,
              description: topic.description,
              keywords:
                topic.keywords
                  ?.split(',')
                  .map(k => k.trim())
                  .filter(k => k) || [],
              type: 'topic',
              parentId: category.id,
            })),
        })),
    }));
  }

  async recognizeIntent(dto: IntentRecognitionDTO): Promise<IntentResult[]> {
    const { query, topK = 5 } = dto;
    const intentTree = await this.getIntentTree();
    const intentTreeStr = JSON.stringify(intentTree, null, 2);

    const prompt = renderPrompt(intentPrompts.recognizeIntent.user, {
      INTENT_TREE: intentTreeStr,
      QUERY: query,
      TOP_K: String(topK),
    });

    const response = await this.llmService.chat([
      {
        id: 'sys',
        role: 'system' as const,
        parts: [
          { type: 'text' as const, text: intentPrompts.recognizeIntent.system },
        ],
      },
      {
        id: 'user',
        role: 'user' as const,
        parts: [{ type: 'text' as const, text: prompt }],
      },
    ]);

    try {
      return JSON.parse(response.result || '[]');
    } catch {
      return [];
    }
  }

  async scoreIntents(dto: IntentScoreDTO): Promise<ScoreResult[]> {
    const { query, intentIds } = dto;

    const intentsInfo: Array<{
      id: string;
      type: 'domain' | 'category' | 'topic';
      name: string;
      description: string;
    }> = [];

    for (const intentId of intentIds) {
      const domain = await this.domainRepository.findOneBy({ id: intentId });
      if (domain) {
        intentsInfo.push({
          id: domain.id,
          type: 'domain',
          name: domain.name,
          description: domain.description || '',
        });
        continue;
      }

      const category = await this.categoryRepository.findOneBy({
        id: intentId,
      });
      if (category) {
        intentsInfo.push({
          id: category.id,
          type: 'category',
          name: category.name,
          description: category.description || '',
        });
        continue;
      }

      const topic = await this.topicRepository.findOneBy({ id: intentId });
      if (topic) {
        intentsInfo.push({
          id: topic.id,
          type: 'topic',
          name: topic.name,
          description: topic.description || '',
        });
      }
    }

    const intentsStr = JSON.stringify(intentsInfo, null, 2);

    const prompt = renderPrompt(intentPrompts.scoreIntents.user, {
      INTENTS: intentsStr,
      QUERY: query,
    });

    const response = await this.llmService.chat([
      {
        id: 'sys',
        role: 'system' as const,
        parts: [
          { type: 'text' as const, text: intentPrompts.scoreIntents.system },
        ],
      },
      {
        id: 'user',
        role: 'user' as const,
        parts: [{ type: 'text' as const, text: prompt }],
      },
    ]);

    try {
      return JSON.parse(response.result || '[]');
    } catch {
      return [];
    }
  }

  async agentLoop(
    query: string,
    maxIterations: number = 3
  ): Promise<IntentResult[]> {
    let currentQuery = query;
    let results: IntentResult[] = [];
    let iteration = 0;

    while (iteration < maxIterations) {
      const recognition = await this.recognizeIntent({
        query: currentQuery,
        topK: 3,
      });

      if (recognition.length === 0 || recognition[0].score < 0.5) {
        const rewriteResult = await this.rewriteAndSplitQuery(currentQuery);
        currentQuery = rewriteResult.rewritten;

        if (
          rewriteResult.subQuestions &&
          rewriteResult.subQuestions.length > 0
        ) {
          const allResults: IntentResult[] = [];
          for (const subQ of rewriteResult.subQuestions.slice(0, 3)) {
            const subResult = await this.recognizeIntent({
              query: subQ,
              topK: 2,
            });
            allResults.push(...subResult);
          }
          if (allResults.length > 0) {
            results = allResults.sort((a, b) => b.score - a.score).slice(0, 5);
            break;
          }
        }
      } else {
        results = recognition;
        break;
      }

      iteration++;
    }

    return results;
  }

  async rewriteAndSplitQuery(query: string): Promise<RewriteResult> {
    const prompt = renderPrompt(intentPrompts.rewriteAndSplit.user, {
      QUERY: query,
    });

    const response = await this.llmService.chat([
      {
        id: 'sys',
        role: 'system' as const,
        parts: [
          { type: 'text' as const, text: intentPrompts.rewriteAndSplit.system },
        ],
      },
      {
        id: 'user',
        role: 'user' as const,
        parts: [{ type: 'text' as const, text: prompt }],
      },
    ]);

    try {
      return JSON.parse(
        response.result || '{"rewritten":"","subQuestions":[]}'
      );
    } catch {
      return { rewritten: query, subQuestions: [] };
    }
  }

  async splitQuery(query: string): Promise<string[]> {
    const result = await this.rewriteAndSplitQuery(query);
    return result.subQuestions.length > 0 ? result.subQuestions : [query];
  }
}
