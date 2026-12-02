"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Radar } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";

export function LoginForm({ supabaseConfigured }: { supabaseConfigured: boolean }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [isSignUp, setIsSignUp] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const client = createBrowserSupabaseClient();
    if (!client) {
      setMessage("Supabase environment variables are not configured yet.");
      return;
    }

    setLoading(true);
    setMessage(null);
    try {
      if (isSignUp) {
        const { error } = await client.auth.signUp({ email, password });
        if (error) setMessage(error.message);
        else setMessage("Account created. Check your inbox to confirm email, then sign in.");
      } else {
        const { error } = await client.auth.signInWithPassword({ email, password });
        if (error) {
          setMessage(error.message);
        } else {
          router.push("/overview");
          router.refresh();
        }
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-slate-50 p-4">
      <Card className="w-full max-w-md">
        <CardHeader className="space-y-2">
          <div className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-slate-900 text-white flex items-center justify-center">
              <Radar className="h-5 w-5" />
            </div>
            <div>
              <CardTitle className="text-lg">Trend Radar Sign In</CardTitle>
              <CardDescription>Daily Blendd × Tara Trends Operator Console</CardDescription>
            </div>
          </div>
          {!supabaseConfigured && (
            <Badge variant="warning" className="w-fit">
              Supabase Env Not Linked — Local Development Mode Active
            </Badge>
          )}
        </CardHeader>
        <CardContent className="space-y-4">
          {supabaseConfigured ? (
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-9 rounded-lg border border-slate-200 px-3 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-9 rounded-lg border border-slate-200 px-3 text-sm"
                />
              </div>
              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? "Authenticating..." : isSignUp ? "Create Operator Account" : "Sign In"}
              </Button>
              <button
                type="button"
                onClick={() => setIsSignUp(!isSignUp)}
                className="w-full text-xs text-slate-600 hover:text-slate-900 underline"
              >
                {isSignUp ? "Already have an account? Sign in" : "Need an operator account? Sign up"}
              </button>
            </form>
          ) : (
            <div className="space-y-3 text-xs text-slate-600">
              <p>
                Configure <code>NEXT_PUBLIC_SUPABASE_URL</code> and{" "}
                <code>NEXT_PUBLIC_SUPABASE_ANON_KEY</code> in <code>.env.local</code> to enforce
                Supabase Auth and PostgreSQL Row-Level Security.
              </p>
              <Link
                href="/overview"
                className="inline-flex w-full items-center justify-center rounded-lg bg-slate-900 px-4 h-9 text-xs font-medium text-white hover:bg-slate-800"
              >
                Continue to Local Workspace
              </Link>
            </div>
          )}

          {message && (
            <p className="text-xs text-slate-700 bg-slate-100 rounded-lg p-2.5">{message}</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
