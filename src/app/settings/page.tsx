import { DashboardShell, loadDashboardWorkspace } from "@/components/layout/dashboard-shell-loader";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { isServiceRoleConfigured, isSupabaseConfigured } from "@/lib/supabase/env";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const snapshot = await loadDashboardWorkspace();
  const cronConfigured = Boolean(process.env.CRON_SECRET?.trim());

  return (
    <DashboardShell snapshot={snapshot}>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900">
            Platform Settings, Scoring Weights &amp; Deployment Compliance
          </h1>
          <p className="text-sm text-slate-500">
            Inspect active scoring weights, cron security posture, and zero-investment commercial hosting guidelines.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <Card>
            <CardHeader>
              <CardTitle>100-Point Scoring Model Weights</CardTitle>
              <CardDescription>Explainable baseline weights with automatic confidence penalty for missing data</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {Object.entries(snapshot.scoringWeights).map(([key, weight]) => (
                <div
                  key={key}
                  className="flex items-center justify-between border-b border-slate-100 py-2 last:border-0"
                >
                  <span className="capitalize text-slate-700">{key.replaceAll("_", " ")}</span>
                  <Badge variant="default" className="tabular-nums">
                    {weight} pts
                  </Badge>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Environment &amp; Security Posture</CardTitle>
              <CardDescription>Server-side secret checks (secret values are never exposed)</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <span>Supabase PostgreSQL &amp; Auth</span>
                <Badge variant={isSupabaseConfigured() ? "success" : "warning"}>
                  {isSupabaseConfigured() ? "Configured" : "Not Configured"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>Supabase Service Role (Cron Writes)</span>
                <Badge variant={isServiceRoleConfigured() ? "success" : "warning"}>
                  {isServiceRoleConfigured() ? "Configured" : "Not Configured"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>CRON_SECRET Bearer Protection</span>
                <Badge variant={cronConfigured ? "success" : "warning"}>
                  {cronConfigured ? "Active" : "Missing CRON_SECRET"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>Google Trends India RSS</span>
                <Badge variant="success">Live (Zero Key Required)</Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>eBay Browse API Keys</span>
                <Badge
                  variant={
                    process.env.EBAY_CLIENT_ID?.trim() && process.env.EBAY_CLIENT_SECRET?.trim()
                      ? "success"
                      : "warning"
                  }
                >
                  {process.env.EBAY_CLIENT_ID?.trim() && process.env.EBAY_CLIENT_SECRET?.trim()
                    ? "Configured (Partner Check Required)"
                    : "Not Configured"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span>GitHub Actions Schedules</span>
                <Badge variant="priorityB">Every 2h &amp; Daily Ready</Badge>
              </div>
            </CardContent>
          </Card>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>₹0 Commercial Deployment &amp; Free-Tier Compliance Notice</CardTitle>
            <CardDescription>
              Important licensing boundaries before earning affiliate revenue
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs text-slate-700">
            <p>
              <strong>Vercel Hobby Restriction:</strong> Vercel&apos;s Hobby plan is strictly for personal, non-commercial use and permits only once-daily cron jobs. Do <strong>not</strong> monetise or run commercial affiliate operations on Vercel Hobby.
            </p>
            <p>
              <strong>Commercially Permitted ₹0 Path:</strong> Deploy the Next.js app to{" "}
              <strong>Cloudflare Workers / Pages (Free tier permits commercial use)</strong> using{" "}
              <code>@opennextjs/cloudflare</code>, backed by <strong>Supabase Free Tier</strong> (commercial use allowed; 500 MB DB, 50k MAUs) and <strong>GitHub Actions</strong> for 3-hour / 6-hour / daily cron jobs hitting <code>/api/cron/*</code>.
            </p>
          </CardContent>
        </Card>
      </div>
    </DashboardShell>
  );
}
