export type ChannelPlatform = "youtube" | "instagram";

export type ChannelType = "shopee_offers" | "curiosities";

export type ChannelStatus = "active" | "warning" | "paused";

export interface Channel {
  id: string;
  name: string;
  platform: ChannelPlatform;
  channel_type: ChannelType;
  handle: string;
  followers_count: number;
  status: ChannelStatus;
  default_voice: string | null;
  weekly_videos_count?: number;
  created_at: string;
}

export type ProductStatus = "radar" | "na_fila" | "publicado" | "ignorado";

export interface ShopeeProduct {
  notion_page_id: string;
  item_id: string;
  product_name: string;
  category_keyword: string;
  price_min: number;
  price_discount_rate: number;
  commission_rate: number;
  estimated_profit: number;
  sales: number;
  rating_star: number;
  shop_name: string;
  image_url: string;
  offer_link: string;
  status: ProductStatus;
  updated_at: string;
}

export type VideoType = "shopee_short" | "curiosity_short" | "curiosity_long";

export type MediaType = "video" | "imagem";

export type VideoJobStatus =
  | "queued"
  | "rendering"
  | "pending_approval"
  | "approved"
  | "published"
  | "rejected"
  | "failed";

export interface VideoJob {
  id: string;
  product_item_id: string | null;
  channel_id: string;
  channel_name: string;
  video_type: VideoType;
  media_type: MediaType;
  post_image_url: string | null;
  template_name: string;
  status: VideoJobStatus;
  video_url: string | null;
  thumbnail_url: string | null;
  title: string;
  description: string;
  tags: string[];
  affiliate_short_link: string | null;
  sub_id: string | null;
  price_min?: number | null;
  feedback_notes: string | null;
  scheduled_for: string | null;
  published_at: string | null;
  created_at: string;
  updated_at: string;
  channel?: Channel | null;
  product?: ShopeeProduct | null;
}

export interface RadarCutoffRules {
  min_profit_brl: number;
  min_commission_pct: number;
  max_price_brl: number;
  min_sales: number;
}

export interface AppSettingsMap {
  radar_cutoff_rules: RadarCutoffRules;
}

export type HealthStatus = "online" | "offline" | "mock";

export interface HealthServiceCheck {
  id: "nextjs" | "notion" | "hermes" | "n8n" | "groq";
  name: string;
  status: HealthStatus;
  latencyMs: number | null;
  detail: string;
}

export interface HealthResponse {
  status: "ok" | "degraded" | "mock";
  mockMode: boolean;
  timestamp: string;
  services: HealthServiceCheck[];
}

export interface OpsKpiSummary {
  activeChannels: number;
  radarOffersToday: number;
  pendingVideos: number;
  estimatedCommissionBrl: number;
}

export interface MaskedIntegration {
  key: string;
  label: string;
  configured: boolean;
  preview: string;
  category: "Database" | "AI & Voice" | "Automação" | "Storage" | "Modo";
}

export interface HermesChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
}

export type N8nTriggerAction =
  | "sync_offers"
  | "generate_video"
  | "generate_image_post"
  | "approve_video"
  | "regenerate_video";
