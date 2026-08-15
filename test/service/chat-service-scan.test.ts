import * as fs from 'fs';
import * as path from 'path';

describe('遗留管线清理守卫', () => {
  it('src/service/llm.service.ts 不存在', () => {
    expect(fs.existsSync(path.join(process.cwd(), 'src/service/llm.service.ts'))).toBe(false);
  });
  it('chat.controller.ts 不含 legacy llmService 注入', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/controller/chat.controller.ts'), 'utf-8');
    expect(src).not.toContain("from '@/service/llm.service'");
  });
  it('chat.service.ts 不含 ragStreamChat', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/service/chat.service.ts'), 'utf-8');
    expect(src).not.toContain('ragStreamChat');
  });
});
