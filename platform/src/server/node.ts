/** Node's HTTP server in front of the handler. */
import { createServer, type Server } from 'node:http';
import { Readable } from 'node:stream';
import { MAX_BODY } from './app.ts';

export function nodeServer(handle: (request: Request, client: string) => Promise<Response>): Server {
  const server = createServer((incoming, outgoing) => {
    void (async () => {
      const chunks: Buffer[] = [];
      let size = 0;
      for await (const chunk of incoming) {
        size += (chunk as Buffer).length;
        if (size > MAX_BODY) return void outgoing.writeHead(413, { Connection: 'close' }).end('The request is too large.');
        chunks.push(chunk as Buffer);
      }
      const headers = new Headers();
      for (const [name, value] of Object.entries(incoming.headers)) if (value !== undefined) headers.set(name, Array.isArray(value) ? value.join(', ') : value);
      const url = `http://${incoming.headers.host ?? 'localhost'}${incoming.url ?? '/'}`;
      const method = incoming.method ?? 'GET';
      const response = await handle(new Request(url, { method, headers, ...(method !== 'GET' && method !== 'HEAD' && { body: Buffer.concat(chunks) }) }), incoming.socket.remoteAddress ?? 'unknown');
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      if (response.body) Readable.fromWeb(response.body as never).pipe(outgoing);
      else outgoing.end();
    })().catch(() => {
      if (!outgoing.headersSent) outgoing.writeHead(400);
      outgoing.end();
    });
  });
  server.requestTimeout = 30_000;
  server.headersTimeout = 10_000;
  return server;
}
