import type { Context } from '@midwayjs/koa';

/**
 * 统一 SSE 请求的 AbortController / 客户端断连样板。
 * state 为可变对象：handler 在流正常结束时置 streamCompleted = true，
 * res close 事件据此决定是否真正 abort（避免正常收尾时误中止）。
 */
export function setupSSE(ctx: Context) {
  const controller = new AbortController();
  const state = {
    streamCompleted: false,
    clientDisconnected: false,
  };

  ctx.res.once('close', () => {
    state.clientDisconnected = true;
    if (!state.streamCompleted) controller.abort();
  });

  return { controller, state };
}
