/**
 * Shared test doubles: a scriptable Supabase client and a URL-routing fetch
 * stub. Both are deliberately small — tests describe exactly the rows and
 * HTTP responses the code under test should see.
 */
import { vi } from 'vitest';

// ---------------------------------------------------------------------------
// Scriptable Supabase client
// ---------------------------------------------------------------------------

export interface FakeQueryOp {
  table: string;
  method: 'select' | 'insert' | 'update' | 'delete';
  filters: Array<[string, unknown]>;
  payload?: Record<string, unknown>;
  columns?: string;
  head?: boolean;
}

export interface FakeResult {
  data?: unknown;
  error?: { message: string; code?: string } | null;
  count?: number | null;
}

export type FakeHandler = (op: FakeQueryOp) => FakeResult | Promise<FakeResult>;

class FakeQueryBuilder {
  private readonly op: FakeQueryOp;
  private settled: Promise<FakeResult> | null = null;

  constructor(
    private readonly run: (op: FakeQueryOp) => FakeResult | Promise<FakeResult>,
    table: string,
  ) {
    this.op = { table, method: 'select', filters: [] };
  }

  select(columns?: string, opts?: { count?: string; head?: boolean }): this {
    this.op.columns = columns;
    if (opts?.head) this.op.head = true;
    return this;
  }

  insert(payload: Record<string, unknown>): this {
    this.op.method = 'insert';
    this.op.payload = payload;
    return this;
  }

  update(payload: Record<string, unknown>): this {
    this.op.method = 'update';
    this.op.payload = payload;
    return this;
  }

  delete(): this {
    this.op.method = 'delete';
    return this;
  }

  eq(column: string, value: unknown): this {
    this.op.filters.push([column, value]);
    return this;
  }

  neq(column: string, value: unknown): this {
    this.op.filters.push([`${column}.neq`, value]);
    return this;
  }

  in(column: string, values: unknown): this {
    this.op.filters.push([`${column}.in`, values]);
    return this;
  }

  is(column: string, value: unknown): this {
    this.op.filters.push([`${column}.is`, value]);
    return this;
  }

  gte(column: string, value: unknown): this {
    this.op.filters.push([`${column}.gte`, value]);
    return this;
  }

  lte(column: string, value: unknown): this {
    this.op.filters.push([`${column}.lte`, value]);
    return this;
  }

  ilike(column: string, value: unknown): this {
    this.op.filters.push([`${column}.ilike`, value]);
    return this;
  }

  or(value: unknown): this {
    this.op.filters.push(['or', value]);
    return this;
  }

  order(column: string, opts?: unknown): this {
    this.op.filters.push([`order:${column}`, opts]);
    return this;
  }

  limit(count: number): this {
    this.op.filters.push(['limit', count]);
    return this;
  }

  range(from: number, to: number): this {
    this.op.filters.push(['range', [from, to]]);
    return this;
  }

  private settle(): Promise<FakeResult> {
    if (!this.settled) this.settled = Promise.resolve(this.run(this.op));
    return this.settled;
  }

  single(): Promise<FakeResult> {
    return this.settle();
  }

  maybeSingle(): Promise<FakeResult> {
    return this.settle();
  }

  then<TResult1 = FakeResult, TResult2 = never>(
    onfulfilled?: ((value: FakeResult) => TResult1 | PromiseLike<TResult1>) | null,
    onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null,
  ): Promise<TResult1 | TResult2> {
    return this.settle().then(onfulfilled, onrejected);
  }
}

type FakeAuthUser = { id: string; email?: string; phone?: string } | null;
type FakeAuthError = { message: string } | null;

export class FakeSupabase {
  handlers = new Map<string, FakeHandler>();
  calls: FakeQueryOp[] = [];
  authUser: FakeAuthUser = null;
  authError: FakeAuthError = null;

  on(table: string, handler: FakeHandler): void {
    this.handlers.set(table, handler);
  }

  reset(): void {
    this.handlers.clear();
    this.calls = [];
    this.authUser = null;
    this.authError = null;
  }

  opsFor(table: string): FakeQueryOp[] {
    return this.calls.filter((c) => c.table === table);
  }

  createClient = (): {
    auth: {
      getUser: () => Promise<{ data: { user: FakeAuthUser }; error: FakeAuthError }>;
      getSession: () => Promise<{ data: { session: null }; error: null }>;
    };
    from: (table: string) => FakeQueryBuilder;
  } => ({
    auth: {
      getUser: async () => ({ data: { user: this.authUser }, error: this.authError }),
      getSession: async () => ({ data: { session: null }, error: null }),
    },
    from: (table: string) =>
      new FakeQueryBuilder((op) => {
        this.calls.push(op);
        const handler = this.handlers.get(op.table);
        if (!handler) return { data: null, error: null };
        return handler(op);
      }, table),
  });
}

/** Singleton shared with the `@supabase/supabase-js` module mock. */
export const fakeSupabase = new FakeSupabase();

// ---------------------------------------------------------------------------
// Fetch stub
// ---------------------------------------------------------------------------

export interface StubRoute {
  /** Substring or RegExp matched against the request URL. */
  match: string | RegExp;
  status?: number;
  body?: unknown;
}

/**
 * Install a global fetch stub. Unmatched URLs return `{}` with 200 so
 * fire-and-forget calls (e.g. notification dispatch) do not blow up.
 * Returns the mock so tests can assert call counts/URLs.
 */
export function stubFetch(routes: StubRoute[] = []): ReturnType<typeof vi.fn> {
  const fn = vi.fn(async (input: RequestInfo | URL, _init?: RequestInit): Promise<Response> => {
    const url = String(input);
    const route = routes.find((r) => (typeof r.match === 'string' ? url.includes(r.match) : r.match.test(url)));
    const status = route?.status ?? 200;
    const body = route?.body ?? {};
    return new Response(JSON.stringify(body), {
      status,
      headers: { 'content-type': 'application/json' },
    });
  });
  vi.stubGlobal('fetch', fn);
  return fn;
}

/** JSON request helper with an optional Origin header (CORS paths). */
export function jsonRequest(
  url: string,
  body: unknown,
  init: { method?: string; headers?: Record<string, string> } = {},
): Request {
  return new Request(url, {
    method: init.method ?? 'POST',
    headers: {
      'content-type': 'application/json',
      ...(init.headers ?? {}),
    },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}
