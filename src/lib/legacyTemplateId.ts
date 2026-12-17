import type { WeddingData } from "@/lib/types";

// Invitations saved before the designs were renamed still carry the old id.
const OLD: Record<string, WeddingData["template_id"]> = {
  SaloniJay_v1: "Epistle_v1", RoyalInvites_v1: "Noor_v1", LotusLake_v1: "Pushkar_v1", RoseCourt_v1: "Dilruba_v1",
  HaveliGate_v1: "Attalika_v1", MorPankh_v1: "Mor_v1", RoyalBaraat_v1: "Rajbari_v1",
};

export const currentTemplateId = <T extends { template_id: string }>(data: T): T =>
  data.template_id in OLD ? { ...data, template_id: OLD[data.template_id] } : data;
