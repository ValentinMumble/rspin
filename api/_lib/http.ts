/** Small helpers shared by the API routes. */
import {isOwner} from './owner.js';

export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export function json(data: unknown, init: ResponseInit = {}) {
  return Response.json(data, {...init, headers: {'Cache-Control': 'no-store', ...init.headers}});
}

/** For answers that stay the same for a while: only the browser keeps them, never a cache others are served from. */
export const keptFor = (seconds: number) => ({
  headers: {'Cache-Control': `private, max-age=${seconds}`, Vary: 'Authorization'},
});

/**
 * Runs a route for the owner, and for nobody else: Rspin is private. Turns thrown HttpErrors (and anything else) into
 * JSON error answers.
 */
export async function handle(request: Request, run: () => Promise<Response>) {
  try {
    if (!isOwner(request)) throw new HttpError(401, 'Rspin is private');
    return await run();
  } catch (error) {
    if (error instanceof HttpError) return json({error: error.message}, {status: error.status});
    console.error(error);
    return json({error: 'Something went wrong, try again later'}, {status: 500});
  }
}

export async function readJson(request: Request): Promise<Record<string, unknown>> {
  try {
    const body: unknown = await request.json();
    if (body && typeof body === 'object' && !Array.isArray(body)) return body as Record<string, unknown>;
  } catch {
    // Falls through to the error below.
  }
  throw new HttpError(400, 'Expected a JSON object');
}

export function env(name: string) {
  const value = process.env[name];
  if (!value) throw new HttpError(503, `The server is missing ${name}`);
  return value;
}
