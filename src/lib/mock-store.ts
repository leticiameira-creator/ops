import {
  INITIAL_MOCK_CHANNELS,
  INITIAL_MOCK_PRODUCTS,
  INITIAL_MOCK_VIDEO_JOBS,
  INITIAL_RADAR_RULES,
} from "@/lib/mock-data";
import type {
  Channel,
  RadarCutoffRules,
  ShopeeProduct,
  VideoJob,
} from "@/types";

interface MockStoreState {
  channels: Channel[];
  products: ShopeeProduct[];
  videoJobs: VideoJob[];
  radarRules: RadarCutoffRules;
  seq: number;
}

declare global {
  var __orqueopsMockStore: MockStoreState | undefined;
}

function cloneInitialState(): MockStoreState {
  return {
    channels: INITIAL_MOCK_CHANNELS.map((c) => ({ ...c })),
    products: INITIAL_MOCK_PRODUCTS.map((p) => ({ ...p })),
    videoJobs: INITIAL_MOCK_VIDEO_JOBS.map((j) => ({
      ...j,
      tags: [...j.tags],
    })),
    radarRules: { ...INITIAL_RADAR_RULES },
    seq: 100,
  };
}

export function getMockStore(): MockStoreState {
  if (!globalThis.__orqueopsMockStore) {
    globalThis.__orqueopsMockStore = cloneInitialState();
  }
  return globalThis.__orqueopsMockStore;
}
