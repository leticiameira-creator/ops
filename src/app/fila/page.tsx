import { ApprovalQueueView } from "@/components/queue/ApprovalQueueView";
import { getChannels, getVideoJobs } from "@/lib/notion-service";

export const dynamic = "force-dynamic";

export default async function FilaPage() {
  const [jobs, channels] = await Promise.all([
    getVideoJobs("all").catch(() => []),
    getChannels().catch(() => []),
  ]);

  return <ApprovalQueueView initialJobs={jobs} channels={channels} />;
}
