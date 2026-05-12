// 安全获取数据，避免空指针异常
export function safeGet<T>(obj: T | null, key: keyof T) {
  return obj?.[key] ?? undefined;
}
