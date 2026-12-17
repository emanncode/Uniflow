/* eslint-disable @typescript-eslint/no-explicit-any */
import { vi } from "vitest";

export type MockAction = "select" | "insert" | "update" | "delete";

export type MockCall = {
  table: string;
  action: MockAction;
  filters: Array<[string, unknown]>;
  payload?: unknown;
  mode: "many" | "single" | "maybeSingle";
  returning: boolean;
};

export type MockResult = {
  data?: unknown;
  error?: unknown;
  count?: number | null;
};

export type MockHandler = (call: MockCall) => MockResult | undefined;

type AuthOverrides = {
  createUser?: (...args: any[]) => any;
  deleteUser?: (...args: any[]) => any;
  updateUserById?: (...args: any[]) => any;
  generateLink?: (...args: any[]) => any;
  resetPasswordForEmail?: (...args: any[]) => any;
};

export type { AuthOverrides };

export type SupabaseMockOptions = {
  onCall?: MockHandler;
  auth?: AuthOverrides;
};

function createBuilder(table: string, handler: MockHandler, calls: MockCall[]) {
  const call: MockCall = {
    table,
    action: "select",
    filters: [],
    mode: "many",
    returning: false,
  };

  const execute = async () => {
    calls.push({
      ...call,
      filters: call.filters.map(([key, value]) => [
        key,
        Array.isArray(value) ? [...value] : value,
      ]),
    });
    const result = handler(call) ?? {};
    return {
      data: result.data ?? null,
      error: result.error ?? null,
      count: result.count ?? null,
    };
  };

  const builder: any = {
    select() {
      if (call.action !== "select") call.returning = true;
      return builder;
    },
    insert(payload: unknown) {
      call.action = "insert";
      call.payload = payload;
      return builder;
    },
    update(payload: unknown) {
      call.action = "update";
      call.payload = payload;
      return builder;
    },
    delete() {
      call.action = "delete";
      return builder;
    },
    eq(column: string, value: unknown) {
      call.filters.push([column, value]);
      return builder;
    },
    in(column: string, values: unknown[]) {
      call.filters.push([column, values]);
      return builder;
    },
    order() {
      return builder;
    },
    limit() {
      return builder;
    },
    single() {
      call.mode = "single";
      return execute();
    },
    maybeSingle() {
      call.mode = "maybeSingle";
      return execute();
    },
    then(resolve: any, reject: any) {
      return execute().then(resolve, reject);
    },
  };

  return builder;
}

/**
 * Minimal stand-in for the Supabase service-role client.
 *
 * `onCall` decides the result for each table query; every call is recorded so
 * tests can assert that rejected requests caused no database or auth side
 * effects. Auth helpers are `vi.fn`s that tests can override.
 */
export function createSupabaseMock(options: SupabaseMockOptions = {}) {
  const calls: MockCall[] = [];
  const handler = options.onCall ?? (() => ({}));
  const authOverrides = options.auth ?? {};

  const admin = {
    createUser: vi.fn(
      authOverrides.createUser ??
        (async () => ({ data: { user: { id: "new-user-id" } }, error: null })),
    ),
    deleteUser: vi.fn(
      authOverrides.deleteUser ?? (async () => ({ data: null, error: null })),
    ),
    updateUserById: vi.fn(
      authOverrides.updateUserById ??
        (async () => ({ data: null, error: null })),
    ),
    generateLink: vi.fn(
      authOverrides.generateLink ??
        (async () => ({
          data: { properties: { action_link: "https://example.test/reset" } },
          error: null,
        })),
    ),
  };

  const resetPasswordForEmail = vi.fn(
    authOverrides.resetPasswordForEmail ??
      (async () => ({ data: null, error: null })),
  );

  const client = {
    from: (table: string) => createBuilder(table, handler, calls),
    auth: { admin, resetPasswordForEmail },
  };

  return { client, calls, admin, resetPasswordForEmail };
}

export function jsonRequest(url: string, body: unknown, method = "POST") {
  return new Request(url, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function filterValue(call: MockCall, column: string) {
  const match = call.filters.find(([key]) => key === column);
  return match?.[1];
}
