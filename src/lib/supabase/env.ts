export interface SupabasePublicEnv {
  url: string;
  anonKey: string;
}

export function getSupabasePublicEnv(): SupabasePublicEnv | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) return null;
  return { url, anonKey };
}

export function isSupabaseConfigured(): boolean {
  return getSupabasePublicEnv() !== null;
}

export function isServiceRoleConfigured(): boolean {
  return Boolean(
    getSupabasePublicEnv() && process.env.SUPABASE_SERVICE_ROLE_KEY?.trim(),
  );
}

export function isDemoSandboxAllowed(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_DEMO_SANDBOX === "true";
}
