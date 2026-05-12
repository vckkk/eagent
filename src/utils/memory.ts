// 与记忆相关的工具函数
import type { UIMessage } from 'ai';

// 获取滑动窗口内的消息
// @param messages 消息数组
// @param windowSize 窗口大小
// @returns 滑动窗口内的消息
export function getSlidingWindowMessages(
  messages: UIMessage[],
  windowSize: number = 6
) {
  if (messages.length < windowSize || !windowSize) {
    return messages;
  }
  // 仅保留最近的 windowSize 条消息传入agent
  return messages.slice(-windowSize);
}
