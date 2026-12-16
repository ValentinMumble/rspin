import {existsSync} from 'node:fs';
import type {IncomingMessage} from 'node:http';
import {loadEnv, type Plugin, type ViteDevServer} from 'vite';

/** `npm run dev` serves the API routes of api/ itself, with the variables of .env.local: no `vercel dev` needed. */

async function readBody(request: IncomingMessage) {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks);
}

async function route(server: ViteDevServer, request: IncomingMessage, url: URL): Promise<Response> {
  const name = url.pathname.slice('/api/'.length).replace(/\/$/, '');
  if (!/^[a-z-]+$/.test(name) || !existsSync(`${server.config.root}/api/${name}.ts`)) {
    return Response.json({error: 'No such route'}, {status: 404});
  }
  const module = (await server.ssrLoadModule(`/api/${name}.ts`)) as Record<
    string,
    (request: Request) => Promise<Response>
  >;
  const handler = module[request.method ?? 'GET'];
  if (!handler) return Response.json({error: 'Method not allowed'}, {status: 405});
  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  const headers = new Headers();
  for (const [key, value] of Object.entries(request.headers)) if (typeof value === 'string') headers.set(key, value);
  return handler(
    new Request(url, {method: request.method, headers, body: hasBody ? await readBody(request) : undefined}),
  );
}

export function localApi(mode: string): Plugin {
  return {
    name: 'rspin-local-api',
    apply: 'serve',
    configureServer(server) {
      Object.assign(process.env, loadEnv(mode, server.config.root, ''));
      server.middlewares.use((request, response, next) => {
        const url = new URL(request.url ?? '/', `http://${request.headers.host ?? '127.0.0.1'}`);
        if (!url.pathname.startsWith('/api/')) return next();
        const answer = async () => {
          const result = await route(server, request, url);
          response.statusCode = result.status;
          result.headers.forEach((value, key) => response.setHeader(key, value));
          // The addresses are cached for days on the CDN: never in the browser here, where the code changes.
          response.setHeader('Cache-Control', 'no-store');
          response.end(Buffer.from(await result.arrayBuffer()));
        };
        answer().catch(next);
      });
    },
  };
}
