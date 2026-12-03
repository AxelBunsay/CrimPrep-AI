"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getAuthenticatedUser } from "@/lib/auth/get-user";
import { createClient } from "@/lib/supabase/server";

export type TosMappingActionState = { error?: string } | undefined;

const mappingSchema = z.object({
  materialId: z.string().uuid(),
  blueprintSubjectId: z.string().uuid(),
  competencyId: z.string().uuid().optional().or(z.literal("")),
});

export async function saveMaterialTosMapping(_state: TosMappingActionState, formData: FormData): Promise<TosMappingActionState> {
  const parsed = mappingSchema.safeParse({
    materialId: formData.get("materialId"),
    blueprintSubjectId: formData.get("blueprintSubjectId"),
    competencyId: formData.get("competencyId") || "",
  });
  if (!parsed.success) return { error: "Select a material and an official subject area." };

  const user = await getAuthenticatedUser();
  if (!user) return { error: "Sign in to map your study materials." };
  const supabase = await createClient();
  if (!supabase) return { error: "Supabase is not configured." };

  const { data: material } = await supabase.from("materials")
    .select("id").eq("id", parsed.data.materialId).eq("owner_id", user.id).maybeSingle();
  if (!material) return { error: "That material is not available in your library." };

  const { data: activeBlueprint, error: blueprintError } = await supabase.from("exam_blueprints")
    .select("id").eq("blueprint_code", "PRC_LEC").eq("status", "active").maybeSingle();
  if (blueprintError || !activeBlueprint) return { error: "The published PRC blueprint is unavailable." };

  const { data: subject, error: subjectError } = await supabase.from("exam_blueprint_subjects")
    .select("id").eq("id", parsed.data.blueprintSubjectId).eq("blueprint_id", activeBlueprint.id).maybeSingle();
  if (subjectError || !subject) return { error: "Choose a subject from the active blueprint." };

  const competencyId = parsed.data.competencyId || null;
  if (competencyId) {
    const { data: competency, error: competencyError } = await supabase.from("exam_competencies")
      .select("id")
      .eq("id", competencyId)
      .eq("blueprint_subject_id", subject.id)
      .eq("verification_status", "verified")
      .maybeSingle();
    if (competencyError || !competency) return { error: "Only verified competencies for this subject can be mapped." };
  }

  const { error } = await supabase.from("user_material_tos_mappings").upsert({
    owner_id: user.id,
    material_id: material.id,
    blueprint_id: activeBlueprint.id,
    blueprint_subject_id: subject.id,
    competency_id: competencyId,
  }, { onConflict: "owner_id,material_id,blueprint_subject_id" });
  if (error) return { error: "Could not save this material mapping." };

  revalidatePath("/tos");
  revalidatePath("/review");
  return { error: "Material mapping saved." };
}

export async function removeMaterialTosMapping(formData: FormData) {
  const mappingId = z.string().uuid().safeParse(formData.get("mappingId"));
  if (!mappingId.success) return;
  const user = await getAuthenticatedUser();
  if (!user) return;
  const supabase = await createClient();
  if (!supabase) return;
  await supabase.from("user_material_tos_mappings").delete()
    .eq("id", mappingId.data).eq("owner_id", user.id);
  revalidatePath("/tos");
  revalidatePath("/review");
}