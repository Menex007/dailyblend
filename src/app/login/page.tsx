import { LoginForm } from "@/components/auth/login-form";
import { isSupabaseConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export default function LoginPage() {
  return <LoginForm supabaseConfigured={isSupabaseConfigured()} />;
}
