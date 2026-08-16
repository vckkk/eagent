/**
 * RetrieveService — 多路召回 + Rerank 重排
 *
 * 【知识库范围确定逻辑】
 *   优先级：显式传 knowledgeBaseIds > 自动从 ctx 取有权限的知识库列表
 *
 *   "自动模式"：
 *     1. 从 ctx 取 userId + teamId
 *     2. 查 knowledge_base_team 表，找出该团队有 read+ 权限的所有知识库 ID
 *     3. 以这些 kbId 作为过滤范围
 *
 * 【召回策略】
 *   1. 向量三路：query 向量分别搜索 question / summary / content，各取 top 10
 *   2. 关键词 SQL：LIKE 匹配 chunk.keywords，取 top 10
 *   3. 按 chunkId 去重（同一 chunk 多路命中时保留各路得分）
 *
 * 【Rerank 加权融合】
 *   finalScore = question×0.4 + summary×0.3 + content×0.2 + keyword×0.1
 *
 * 【最终返回 top-K（默认 4）】
 */
import { Provide, Inject, Logger } from '@midwayjs/core';
import { InjectEntityModel } from '@midwayjs/typeorm';
import { Repository, In } from 'typeorm';
import type { Context } from '@midwayjs/koa';
import { ChunkEntity } from '@/entity/chunk.entity';
import { KnowledgeBaseTeam } from '@/entity/team.entity';
import { MilvusService } from '@/service/milvus.service';
import { EmbeddingService } from '../infra/service/embedding.service';
import { llmConfig } from '@/infra/config/llm.config';
import type { ChunkQueryResult } from '@/interfaces/chunk.interface';
import type { ILogger } from '@midwayjs/logger';

// ─────────────────────────────────────────────
// 公共类型
// ─────────────────────────────────────────────

/** 单条 Chunk 的多路召回得分明细 */
export interface ChunkRecallDetail {
  chunkId: string;
  /** 各路向量相似度得分（0 表示未命中该路） */
  questionScore: number;
  summaryScore: number;
  contentScore: number;
  /** 关键词命中（命中 = WEIGHT.keyword，未命中 = 0） */
  keywordScore: number;
  /** 加权融合后的最终分 */
  finalScore: number;
  /** 所属知识库 ID（过滤后填入） */
  knowledgeBaseId?: string;
  /** Chunk 原始内容 */
  chunk: ChunkQueryResult['chunk'];
}

/** retrieve 最终结果 */
export interface RetrieveResult {
  /** top-N chunks，按 finalScore 降序 */
  chunks: ChunkRecallDetail[];
  /** 本次检索覆盖的知识库 ID 列表 */
  knowledgeBaseIds: string[];
  /** 调试用：各路原始召回数量 */
  debug: {
    questionHits: number;
    summaryHits: number;
    contentHits: number;
    keywordHits: number;
    totalBeforeDedup: number;
    totalAfterDedup: number;
    filteredByKb: number;
  };
}

// ─────────────────────────────────────────────
// Rerank 权重
// ─────────────────────────────────────────────
const WEIGHT = {
  question: 0.4,
  summary: 0.3,
  content: 0.2,
  keyword: 0.1,
} as const;

// ─────────────────────────────────────────────
// Service
// ─────────────────────────────────────────────

@Provide()
export class RetrieveService {
  @Inject()
  ctx!: Context;

  @InjectEntityModel(ChunkEntity)
  chunkRepository!: Repository<ChunkEntity>;

  @InjectEntityModel(KnowledgeBaseTeam)
  kbTeamRepository!: Repository<KnowledgeBaseTeam>;

  @Inject()
  milvusService!: MilvusService;

  @Inject()
  embeddingService!: EmbeddingService;

  @Logger()
  logger!: ILogger;

  // ──────────────────────────────────────────
  // 主入口
  // ──────────────────────────────────────────

  /**
   * 多路召回 + rerank，返回 top-K 结果。
   *
   * @param query              用户原始问题
   * @param knowledgeBaseIds   指定检索范围；不传则自动从 ctx 取用户有权限的所有知识库
   * @param topK               最终返回数量，默认 4
   */
  async retrieve(
    query: string,
    knowledgeBaseIds?: string[],
    topK: number = 4
  ): Promise<RetrieveResult> {
    // ── Step 1: 确定知识库范围 ────────────────────────────────────────────
    const allowedKbIds = await this.resolveKnowledgeBaseIds(knowledgeBaseIds);

    if (allowedKbIds.length === 0) {
      this.logger.warn('[RetrieveService] 用户无可访问的知识库，返回空结果');
      return {
        chunks: [],
        knowledgeBaseIds: [],
        debug: {
          questionHits: 0,
          summaryHits: 0,
          contentHits: 0,
          keywordHits: 0,
          totalBeforeDedup: 0,
          totalAfterDedup: 0,
          filteredByKb: 0,
        },
      };
    }

    this.logger.info(
      `[RetrieveService] 检索范围: knowledgeBaseIds=[${allowedKbIds.join(', ')}], query="${query}"`
    );

    // ── Step 2: query 向量化 + 关键词提取（同时启动，互不依赖）────────────
    const keywordsPromise = this.extractKeywords(query);
    const queryVector = await this.embedQuery(query);

    // ── Step 3: 向量三路召回（并行） ─────────────────────────────────────
    // Milvus 已存储 knowledgeBaseId 字段，直接按权限范围过滤召回
    const [questionHits, summaryHits, contentHits] = await Promise.all([
      this.milvusService.search(queryVector, 10, {
        vectorType: 'question',
        knowledgeBaseIds: allowedKbIds,
      }),
      this.milvusService.search(queryVector, 10, {
        vectorType: 'summary',
        knowledgeBaseIds: allowedKbIds,
      }),
      this.milvusService.search(queryVector, 10, {
        vectorType: 'content',
        knowledgeBaseIds: allowedKbIds,
      }),
    ]);

    this.logger.info(
      `[RetrieveService] 向量三路召回完成 — question:${questionHits.length} summary:${summaryHits.length} content:${contentHits.length}`
    );

    // ── Step 4: 等待关键词提取完成 + SQL 召回（已限定知识库范围）──────────
    const keywords = await keywordsPromise;
    const keywordHitIds = await this.keywordSearch(keywords, allowedKbIds, 10);
    this.logger.info(
      `[RetrieveService] 关键词召回命中 ${keywordHitIds.size} 条`
    );

    // ── Step 5: 合并去重，建 scoreMap ────────────────────────────────────
    const scoreMap = new Map<string, ChunkRecallDetail>();

    const upsert = (
      hits: ChunkQueryResult[],
      field: 'questionScore' | 'summaryScore' | 'contentScore'
    ) => {
      for (const hit of hits) {
        let entry = scoreMap.get(hit.chunk.id);
        if (!entry) {
          entry = {
            chunkId: hit.chunk.id,
            questionScore: 0,
            summaryScore: 0,
            contentScore: 0,
            keywordScore: 0,
            finalScore: 0,
            chunk: hit.chunk,
          };
          scoreMap.set(hit.chunk.id, entry);
        }
        // 同路多次出现取最高分（正常情况不会）
        if (hit.score > entry[field]) {
          entry[field] = hit.score;
          entry.chunk = hit.chunk;
        }
      }
    };

    upsert(questionHits, 'questionScore');
    upsert(summaryHits, 'summaryScore');
    upsert(contentHits, 'contentScore');

    // 关键词命中标记：已在 scoreMap 中的直接打分，其余批量补全
    const missingChunkIds: string[] = [];
    for (const chunkId of keywordHitIds) {
      const entry = scoreMap.get(chunkId);
      if (entry) {
        entry.keywordScore = WEIGHT.keyword;
      } else {
        missingChunkIds.push(chunkId);
      }
    }

    // 仅关键词命中、向量未召回 → 一次批量查询补全 chunk 内容
    if (missingChunkIds.length > 0) {
      const chunkEntities = await this.chunkRepository.findBy({
        id: In(missingChunkIds),
      });
      for (const chunkEntity of chunkEntities) {
        scoreMap.set(chunkEntity.id, {
          chunkId: chunkEntity.id,
          questionScore: 0,
          summaryScore: 0,
          contentScore: 0,
          keywordScore: WEIGHT.keyword,
          finalScore: 0,
          chunk: {
            id: chunkEntity.id,
            metadata: {
              source: (chunkEntity.metadata as any)?.source ?? '',
              ...chunkEntity.metadata,
            },
            keywords: chunkEntity.keywords,
            summary: chunkEntity.summary,
            question: chunkEntity.question,
            content: chunkEntity.content,
          },
        });
      }
    }

    const totalBeforeDedup =
      questionHits.length +
      summaryHits.length +
      contentHits.length +
      keywordHitIds.size;
    const totalAfterDedup = scoreMap.size;

    // ── Step 6: 加权 finalScore（作为 rerank 的回退基线）─────────────────
    //
    // 两阶段检索：
    //   Stage 1 — 多路召回（Step 3-5），合并去重后得到全量候选，只负责高召回。
    //   Stage 2 — Cross-Encoder rerank 精排（Step 8 前调用 this.rerank）：
    //             dashscope 兼容端点 POST {baseURL}/rerank，对 [query, chunk.content]
    //             输出 relevance_score，替换 finalScore 并重新排序。
    //
    // 回退路径：
    //   - RERANK_MODEL_NAME 未配置 / apiKey 缺失 / 网络或 HTTP 错误 / 响应缺 results
    //     → 本步加权融合分数保持不变，直接按加权分排序。
    for (const entry of scoreMap.values()) {
      entry.finalScore =
        entry.questionScore * WEIGHT.question +
        entry.summaryScore * WEIGHT.summary +
        entry.contentScore * WEIGHT.content +
        entry.keywordScore; // 已是权重值本身
    }

    // ── Step 7: 从向量召回结果中提取 knowledgeBaseId（关键词命中的已在补全时填入）─────
    for (const entry of scoreMap.values()) {
      if (!entry.knowledgeBaseId && entry.chunk?.knowledgeBaseId) {
        entry.knowledgeBaseId = entry.chunk.knowledgeBaseId;
      }
    }

    // ── Step 8: Rerank 精排（失败回退加权融合）后取 top-K ────────────────
    const candidates = Array.from(scoreMap.values());
    const ranked = await this.rerank(candidates, query);
    const topChunks = ranked.slice(0, topK);

    // ── 调试日志 ────────────────────────────────────────────────────────
    this.logger.info(`[RetrieveService] 检索完成，返回 ${topChunks.length} 条`);
    for (const c of topChunks) {
      this.logger.info(
        `  chunkId=${c.chunkId}  kbId=${c.knowledgeBaseId}  final=${c.finalScore.toFixed(4)}` +
          `  question=${c.questionScore.toFixed(4)}  summary=${c.summaryScore.toFixed(4)}` +
          `  content=${c.contentScore.toFixed(4)}  keyword=${c.keywordScore.toFixed(4)}`
      );
    }

    const result: RetrieveResult = {
      chunks: topChunks,
      knowledgeBaseIds: allowedKbIds,
      debug: {
        questionHits: questionHits.length,
        summaryHits: summaryHits.length,
        contentHits: contentHits.length,
        keywordHits: keywordHitIds.size,
        totalBeforeDedup,
        totalAfterDedup,
        filteredByKb: 0, // 向量召回已带权限过滤，无需额外过滤
      },
    };

    // console.log('\n====== [RetrieveService] 检索调试输出 ======');
    // console.log('Query:', query);
    // console.log('KnowledgeBaseIds:', allowedKbIds);
    // console.log('Debug stats:', result.debug);
    // console.log('Top chunks:');
    // for (const c of topChunks) {
    //   console.log({
    //     chunkId: c.chunkId,
    //     knowledgeBaseId: c.knowledgeBaseId,
    //     finalScore: +c.finalScore.toFixed(4),
    //     questionScore: +c.questionScore.toFixed(4),
    //     summaryScore: +c.summaryScore.toFixed(4),
    //     contentScore: +c.contentScore.toFixed(4),
    //     keywordScore: +c.keywordScore.toFixed(4),
    //     question: c.chunk.question,
    //     summary: c.chunk.summary,
    //     contentPreview: c.chunk.content.substring(0, 120),
    //   });
    // }
    // console.log('===========================================\n');

    return result;
  }

  // ──────────────────────────────────────────
  // 私有辅助方法
  // ──────────────────────────────────────────

  /**
   * 确定本次检索的知识库范围。
   *
   * - 若调用方显式传入 knowledgeBaseIds → 直接使用（不再做权限校验，由上层保证）
   * - 否则 → 从 ctx 取 teamIds（用户可属于多个团队），
   *           查出所有团队有 read+ 权限的知识库并去重
   */
  private async resolveKnowledgeBaseIds(
    explicit?: string[]
  ): Promise<string[]> {
    if (explicit && explicit.length > 0) {
      return explicit;
    }

    const teamIds = (this.ctx as any).teamIds as string[] | undefined;
    if (!teamIds || teamIds.length === 0) {
      this.logger.warn(
        '[RetrieveService] ctx.teamIds 为空，无法自动推断知识库范围'
      );
      return [];
    }

    // 一次查询覆盖用户所有团队，取并集后去重
    const kbTeams = await this.kbTeamRepository.findBy({
      team_id: In(teamIds),
    });
    const kbIds = [...new Set(kbTeams.map(kt => kt.id))];

    this.logger.info(
      `[RetrieveService] 团队 [${teamIds.join(', ')}] 共有 ${kbIds.length} 个可访问知识库`
    );
    return kbIds;
  }

  /** 将 query 文本转为向量 */
  private async embedQuery(query: string): Promise<number[]> {
    return this.embeddingService.embedQuery(query);
  }

  /**
   * Cross-Encoder rerank 精排。
   *
   * 调 dashscope 兼容端点 POST {baseURL}/rerank，模型名取 RERANK_MODEL_NAME。
   * 成功：按 relevance_score 覆盖 finalScore 并降序重排。
   * 失败（未配置 / 网络 / 非 2xx / 响应缺 results）：告警并原样返回（保留加权分）。
   */
  private async rerank(
    candidates: ChunkRecallDetail[],
    query: string
  ): Promise<ChunkRecallDetail[]> {
    if (candidates.length <= 1) return candidates;

    const modelName = process.env.RERANK_MODEL_NAME;
    if (!modelName) {
      this.logger.info(
        '[RetrieveService] 未配置 RERANK_MODEL_NAME，跳过 rerank，使用加权融合'
      );
      return candidates;
    }

    const apiKey = process.env.RERANK_API_KEY || llmConfig.apiKey;
    const baseURL = process.env.RERANK_BASE_URL || llmConfig.baseURL;
    if (!apiKey) {
      this.logger.warn(
        '[RetrieveService] rerank apiKey 缺失，跳过 rerank，使用加权融合'
      );
      return candidates;
    }

    // 候选超过上限时先按加权分截断，控制 rerank 请求体大小
    const MAX_RERANK_CANDIDATES = 50;
    const pool = candidates
      .slice()
      .sort((a, b) => b.finalScore - a.finalScore)
      .slice(0, MAX_RERANK_CANDIDATES);

    const documents = pool.map((c) => c.chunk.content);

    try {
      const res = await fetch(`${baseURL}/rerank`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${apiKey}`,
        },
        body: JSON.stringify({
          model: modelName,
          query,
          documents,
          top_n: pool.length,
          return_documents: false,
        }),
      });

      if (!res.ok) {
        this.logger.warn(
          `[RetrieveService] rerank HTTP ${res.status}，回退加权融合`
        );
        return candidates;
      }

      const data: any = await res.json();
      const results: Array<{ index?: number; relevance_score?: number }> =
        data?.results;
      if (!Array.isArray(results)) {
        this.logger.warn(
          '[RetrieveService] rerank 响应缺失 results 数组，回退加权融合'
        );
        return candidates;
      }

      const scoreByIndex = new Map<number, number>();
      for (const r of results) {
        if (
          typeof r?.index === 'number' &&
          typeof r?.relevance_score === 'number'
        ) {
          scoreByIndex.set(r.index, r.relevance_score);
        }
      }

      // rerank 分覆盖加权分；未被 API 打分的候选保留加权分
      const ranked = pool.map((entry, idx) => {
        const s = scoreByIndex.get(idx);
        if (s !== undefined) entry.finalScore = s;
        return entry;
      });
      ranked.sort((a, b) => b.finalScore - a.finalScore);
      return ranked;
    } catch (e: any) {
      this.logger.warn(
        `[RetrieveService] rerank 调用失败: ${e?.message}，回退加权融合`
      );
      return candidates;
    }
  }

  /**
   * 从用户问题中提取 2~5 个检索关键词（纯规则，无 LLM 调用）。
   *
   * 策略：去除停用词后，按字符长度降序取前 5 个词，供 SQL LIKE 匹配使用。
   * 对于关键词召回场景，规则分词的准确率已经足够。
   */
  private async extractKeywords(query: string): Promise<string[]> {
    const STOP_CHARS = new Set([
      '的',
      '了',
      '是',
      '在',
      '有',
      '和',
      '与',
      '或',
      '对',
      '为',
      '把',
      '被',
      '将',
      '能',
      '会',
      '到',
      '从',
      '以',
      '但',
      '不',
      '也',
      '都',
      '就',
      '而',
      '该',
      '这',
      '那',
      '哪',
      '几',
      '步',
    ]);
    const STOP_WORDS = new Set([
      '什么',
      '怎么',
      '如何',
      '为什么',
      '多少',
      '可以',
      '需要',
      '一个',
      '一些',
      '进行',
      '包括',
      '通过',
      '有几',
    ]);

    // 先按标点/空格切分，再对每段做 2-gram 和 3-gram 滑动窗口
    const segments = query
      .split(/[\s，,。？?！!、；;：:\-—()（）【】\[\]]+/)
      .map(w => w.trim())
      .filter(w => w.length > 0);

    const candidates = new Set<string>();

    for (const seg of segments) {
      // 整段词（≥2 字）直接加入
      if (seg.length >= 2 && !STOP_WORDS.has(seg)) {
        candidates.add(seg);
      }
      // 2-gram 滑动窗口
      for (let i = 0; i + 2 <= seg.length; i++) {
        const bi = seg.slice(i, i + 2);
        if (
          !STOP_CHARS.has(bi[0]) &&
          !STOP_CHARS.has(bi[1]) &&
          !STOP_WORDS.has(bi)
        ) {
          candidates.add(bi);
        }
      }
      // 3-gram 滑动窗口
      for (let i = 0; i + 3 <= seg.length; i++) {
        const tri = seg.slice(i, i + 3);
        if (!STOP_WORDS.has(tri)) {
          candidates.add(tri);
        }
      }
    }

    // 过滤：去掉包含停用字符开头/结尾的候选词，按长度降序取前 5
    const keywords = Array.from(candidates)
      .filter(w => !STOP_CHARS.has(w[0]) && !STOP_CHARS.has(w[w.length - 1]))
      .sort((a, b) => b.length - a.length)
      .slice(0, 5);

    this.logger.info(
      `[RetrieveService] 规则提取关键词: [${keywords.join(', ')}]`
    );
    return keywords;
  }

  /**
   * 关键词 SQL 召回
   *
   * 接收 LLM 提取的关键词列表，用 LIKE 匹配 chunk.keywords，
   * 同时限定 knowledgeBaseId IN (allowedKbIds)，取 top-K。
   *
   * @returns 命中 chunkId 的集合
   */
  private async keywordSearch(
    keywords: string[],
    allowedKbIds: string[],
    topK: number
  ): Promise<Set<string>> {
    if (keywords.length === 0) {
      this.logger.info('[RetrieveService] 无有效关键词，跳过 SQL 召回');
      return new Set();
    }

    this.logger.info(
      `[RetrieveService] 关键词 SQL 匹配: [${keywords.join(', ')}]`
    );

    const qb = this.chunkRepository
      .createQueryBuilder('chunk')
      .select(['chunk.id'])
      .where('chunk.knowledgeBaseId IN (:...kbIds)', { kbIds: allowedKbIds });

    const likeConditions = keywords.map(
      (_, i) => `chunk.keywords LIKE :kw${i}`
    );
    const likeParams: Record<string, string> = {};
    keywords.forEach((kw, i) => {
      likeParams[`kw${i}`] = `%${kw}%`;
    });

    qb.andWhere(`(${likeConditions.join(' OR ')})`, likeParams);
    qb.orderBy('chunk.createdAt', 'DESC').take(topK * 2);

    const results = await qb.getMany();
    this.logger.info(
      `[RetrieveService] 关键词 SQL 查询返回 ${results.length} 条`
    );

    return new Set(results.slice(0, topK).map(c => c.id));
  }
}
