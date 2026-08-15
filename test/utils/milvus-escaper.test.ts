import { escapeMilvusValue } from '@/utils/milvus-escaper';

describe('escapeMilvusValue', () => {
  it('转义双引号与反斜杠', () => {
    expect(escapeMilvusValue('a"b')).toBe('a\\"b');
    expect(escapeMilvusValue('a\\b')).toBe('a\\\\b');
  });
  it('普通字符串不变', () => {
    expect(escapeMilvusValue('notes.pdf')).toBe('notes.pdf');
  });
});
