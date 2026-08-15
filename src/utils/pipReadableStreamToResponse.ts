import { HttpServerResponse } from '@midwayjs/core';
import { Readable, Transform } from 'stream';
import type { Context } from '@midwayjs/koa';

export function pipReadableStreamToResponse({
  ctx,
  response,
  stream,
}: {
  ctx: Context;
  response: Context['response'];
  stream: ReadableStream;
}) {
  try {
    const res = new HttpServerResponse(ctx).sse();
    const nodeStream = Readable.from(stream);
    const sseTransform = new Transform({
      transform(chunk, encoding, callback) {
        const content = chunk.toString('utf-8').trim();
        if (!content) return callback();
        callback(null, content);
      },
    });
    //pip
    nodeStream.pipe(sseTransform).pipe(res);
    nodeStream.on('end', () => {
      res.sendEnd({ data: 'end' });
    });
  } catch (error: any) {
    response.body = error.message;
    console.error('pipReadableStreamToResponse error', error);
  }
}
