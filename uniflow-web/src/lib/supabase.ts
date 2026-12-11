import { createBrowserClient } from '@supabase/ssr'
import type { SupabaseClient } from '@supabase/supabase-js'

let client: SupabaseClient | null = null

/**
 * Create the browser client on demand.
 *
 * Creating it at module scope made `next build` require the public Supabase
 * secrets just to evaluate the module graph, so a deployment without them
 * failed while prerendering unrelated pages. Call sites still use
 * `supabase.x()`, which reaches this through the proxy below.
 */
export function getSupabase(): SupabaseClient {
  if (client) return client

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!url || !anonKey) {
    throw new Error(
      'Supabase is not configured for this build: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set in the environment that produced it.'
    )
  }

  client = createBrowserClient(url, anonKey)
  return client
}

export const supabase = new Proxy({} as SupabaseClient, {
  get(_target, property) {
    const instance = getSupabase() as unknown as Record<PropertyKey, unknown>
    const value = instance[property]
    return typeof value === 'function' ? value.bind(instance) : value
  },
  has(_target, property) {
    return property in (getSupabase() as unknown as object)
  },
})
