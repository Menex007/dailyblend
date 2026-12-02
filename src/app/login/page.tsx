import { redirect } from "next/navigation";
import { LoginForm } from "@/components/auth/login-form";
import { isSupabaseConfigured } from "@/lib/supabase/env";
import { getAuthenticatedOperator } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const auth = await getAuthenticatedOperator();
  if (auth.configured && auth.user) {
    redirect("/overview");
  }

  return <LoginForm supabaseConfigured={isSupabaseConfigured()} />;
}
