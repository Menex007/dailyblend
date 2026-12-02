import Link from "next/link";
import { DashboardShell, loadDashboardWorkspace } from "@/components/layout/dashboard-shell-loader";
import { ProductDetailClient } from "@/components/radar/product-detail-client";
import { Card, CardContent } from "@/components/ui/card";

export const dynamic = "force-dynamic";

export default async function ProductDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ demo?: string }>;
}) {
  const [{ id }, query] = await Promise.all([params, searchParams]);
  const decodedId = decodeURIComponent(id);
  const snapshot = await loadDashboardWorkspace({
    includeDemo: query.demo === "1" ? true : undefined,
  });

  const product = snapshot.products.find((p) => p.id === decodedId);

  return (
    <DashboardShell snapshot={snapshot}>
      {product ? (
        <ProductDetailClient product={product} />
      ) : (
        <Card>
          <CardContent className="py-12 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-800">
              Product &ldquo;{decodedId}&rdquo; was not found in the active workspace.
            </p>
            <Link
              href="/overview"
              className="inline-flex items-center rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white"
            >
              Return to Overview
            </Link>
          </CardContent>
        </Card>
      )}
    </DashboardShell>
  );
}
