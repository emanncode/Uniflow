import type { Metadata } from "next";
import { PRIVATE_PORTAL_METADATA } from "@/lib/seo";

export const metadata: Metadata = PRIVATE_PORTAL_METADATA;

// The university portal is authenticated and per-tenant. Without this, Next
// tried to prerender /u/* at build time, which forced the Supabase client to
// exist during `next build` and broke deploys that omit the public keys there.
// Route segment config only works in server files, so it lives here rather than
// in the client `u/layout.tsx` that declares it today.
export const dynamic = "force-dynamic";

export default function UniversityGroupLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}