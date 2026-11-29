import { ChannelsView } from "@/components/channels/ChannelsView";
import { getChannels } from "@/lib/notion-service";

export const dynamic = "force-dynamic";

export default async function CanaisPage() {
  const channels = await getChannels().catch(() => []);
  return <ChannelsView initialChannels={channels} />;
}
