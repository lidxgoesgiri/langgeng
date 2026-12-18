import type { DemoBundle, DemoId } from "@/lib/api/types";

export const DEMO_IDS: DemoId[] = ["umkm", "komunitas", "saas"];

// Each bundle is its own chunk: the landing page never pays for the lab's data.
const loaders: Record<DemoId, () => Promise<{ default: unknown }>> = {
  umkm: () => import("./data/umkm.json"),
  komunitas: () => import("./data/komunitas.json"),
  saas: () => import("./data/saas.json"),
};

export async function loadDemo(id: DemoId): Promise<DemoBundle> {
  return (await loaders[id]()).default as DemoBundle;
}

export function isDemoId(v: string | null): v is DemoId {
  return v === "umkm" || v === "komunitas" || v === "saas";
}
