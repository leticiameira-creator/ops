import { DashboardOverview } from "@/components/dashboard/DashboardOverview";
import { getVideoJobs } from "@/lib/notion-service";
import { getShopeeAnalytics } from "@/lib/shopee-analytics";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const [analytics, pendingJobs] = await Promise.all([
    getShopeeAnalytics().catch(() => ({
      configured: false,
      summary: {
        totalOrders: 0,
        totalCommission: 0,
        estimatedCost: Number(process.env.OPS_MONTHLY_COST_BRL || 84),
        roiPercent: 0,
        deltaPercent: 0,
      },
      byVideo: [],
      dailySeries: [],
      updatedAt: new Date().toISOString(),
    })),
    getVideoJobs("pending_approval").catch(() => []),
  ]);

  const nextJob = pendingJobs[0] ?? null;

  return (
    <DashboardOverview
      initialAnalytics={analytics}
      initialNextJob={nextJob}
    />
  );
}
