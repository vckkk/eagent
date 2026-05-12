export const chunkSplitterPrompt = `
你是知识库文本拆分专家，请对以下文档内容进行语义完整切分，不要截断语义。

要求：
1. 按完整知识点拆分，不要把一个知识点拆成多块
2. 每个语义块输出标准JSON格式，包含以下字段：
   - metadata: {"source": "文档名称/路径", "page": 页码, "chapter": "章节"}
   - keywords: 3-5个简洁专业的关键词数组
   - summary: 一句话概括核心内容
   - question: 模拟用户会问的真实业务问题
   - content: 完整无割裂的原文语义块内容
3. 如果原文有明显的标题层级，请尽量保持结构完整性
4. 严格只输出JSON数组，不要多余解释

文档内容：
{{CONTENT}}
`;

export const chunkSplitterSystemPrompt = `
你是专业的知识库文本拆分专家，擅长将长文档按语义完整切分成结构化的知识块。
`;
