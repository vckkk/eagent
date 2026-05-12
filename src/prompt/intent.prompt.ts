export const intentPrompts = {
  recognizeIntent: {
    system:
      '你是一个专业的意图识别助手，请严格按照指定的JSON Schema格式输出结果。',
    user: `你是一个意图识别专家。请根据用户的问题，在提供的意图树中找到最匹配的意图。

意图树结构：
{{INTENT_TREE}}

用户问题：{{QUERY}}

请分析用户问题的意图，并从意图树中找出最相关的主题(Topic)。

输出格式要求：
必须严格符合以下JSON Schema：
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "array",
  "items": {
    "type": "object",
    "properties": {
      "domain": { "type": "string", "description": "域名称" },
      "domainId": { "type": "string", "description": "域ID" },
      "category": { "type": "string", "description": "类名称" },
      "categoryId": { "type": "string", "description": "类ID" },
      "topic": { "type": "string", "description": "主题名称" },
      "topicId": { "type": "string", "description": "主题ID" },
      "score": { "type": "number", "minimum": 0, "maximum": 1, "description": "匹配分数(0-1，越高越匹配)" },
      "keywords": { "type": "array", "items": { "type": "string" }, "description": "匹配的关键词列表" }
    },
    "required": ["domain", "domainId", "category", "categoryId", "topic", "topicId", "score", "keywords"]
  }
}

最多返回{{TOP_K}}个结果，按score降序排列。如果没有匹配的意图，返回空数组[]。

输出示例：
[{"domain":"客服","domainId":"1","category":"账户问题","categoryId":"1-1","topic":"密码找回","topicId":"1-1-1","score":0.85,"keywords":["密码","找回","忘记"]}]`,
  },

  scoreIntents: {
    system:
      '你是一个专业的意图打分助手，请严格按照指定的JSON Schema格式输出结果。',
    user: `你是一个意图打分专家。请根据用户的问题，对提供的意图列表进行打分。

待打分的意图列表：
{{INTENTS}}

用户问题：{{QUERY}}

请为每个意图计算与用户问题的匹配分数(0-1，越高越匹配)，并按分数降序排列。

输出格式要求：
必须严格符合以下JSON Schema：
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "array",
  "items": {
    "type": "object",
    "properties": {
      "intentId": { "type": "string", "description": "意图ID" },
      "intentType": { "type": "string", "enum": ["domain", "category", "topic"], "description": "意图类型" },
      "name": { "type": "string", "description": "意图名称" },
      "score": { "type": "number", "minimum": 0, "maximum": 1, "description": "匹配分数(0-1)" }
    },
    "required": ["intentId", "intentType", "name", "score"]
  }
}

输出示例：
[{"intentId":"1-1-1","intentType":"topic","name":"密码找回","score":0.85}]`,
  },

  rewriteAndSplit: {
    system:
      '你是一个专业的问题分析助手，请严格按照指定的JSON Schema格式输出结果。',
    user: `你是一个智能问题分析助手。请对用户的问题进行分析和处理：

1. 问题重写：将口语化、模糊或不完整的问题重写为标准、清晰的表达
2. 问题拆分：如果问题包含多个子问题，请拆分成独立的子问题列表

用户问题：{{QUERY}}

输出格式要求：
必须严格符合以下JSON Schema：
{
  "$schema": "http://json-schema.org/draft-07/schema#",
  "type": "object",
  "properties": {
    "rewritten": { "type": "string", "description": "重写后的问题" },
    "subQuestions": { "type": "array", "items": { "type": "string" }, "description": "拆分后的子问题数组（如果没有多个子问题则为空数组）" }
  },
  "required": ["rewritten", "subQuestions"]
}

输出示例：
{"rewritten":"如何提高学习效率？","subQuestions":["如何制定学习计划？","如何保持专注？"]}`,
  },
};

export function renderPrompt(
  template: string,
  variables: Record<string, string>
): string {
  let result = template;
  for (const [key, value] of Object.entries(variables)) {
    result = result.replace(new RegExp(`{{${key}}}`, 'g'), value);
  }
  return result;
}
