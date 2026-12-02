export type CoverageInput = {
  subjectIds: string[];
  materialIds: string[];
  sectionIds: string[];
  topicIds: string[];
  pdfPageStart?: number;
  pdfPageEnd?: number;
};

export type OwnedSubject = { id: string; name: string };
export type OwnedMaterial = { id: string; subject_id: string; processing_status: string; material_type: "pdf" | "text" };
export type OwnedSection = { id: string; material_id: string; topic_id: string | null; pdf_page_start: number | null; pdf_page_end: number | null };
export type OwnedTopic = { id: string; subject_id: string };

export function validateCoverage(input: CoverageInput, subjects: OwnedSubject[], materials: OwnedMaterial[], sections: OwnedSection[], topics: OwnedTopic[]) {
  if (input.subjectIds.length === 0) return { ok: false, error: "Select at least one owned subject." };

  const subjectSet = new Set(subjects.map((item) => item.id));
  if (input.subjectIds.some((id) => !subjectSet.has(id))) return { ok: false, error: "One or more subjects do not belong to this account." };

  const selectedSubjects = new Set(input.subjectIds);
  const selectedMaterials = materials.filter((item) => input.materialIds.includes(item.id));
  if (input.materialIds.length !== selectedMaterials.length) return { ok: false, error: "One or more materials do not belong to this account." };
  if (selectedMaterials.some((item) => !selectedSubjects.has(item.subject_id))) return { ok: false, error: "A selected material is not assigned to a selected subject." };
  if (selectedMaterials.some((item) => item.processing_status !== "ready")) return { ok: false, error: "Only ready text or processed PDF materials can be used for generation." };

  const selectedSections = sections.filter((item) => input.sectionIds.includes(item.id));
  if (input.sectionIds.length !== selectedSections.length) return { ok: false, error: "One or more chapters do not belong to this account." };
  for (const section of selectedSections) {
    const material = selectedMaterials.find((item) => item.id === section.material_id)
      ?? materials.find((item) => item.id === section.material_id);
    if (!material || !selectedSubjects.has(material.subject_id)) return { ok: false, error: "A selected chapter is not assigned to a selected subject and material." };
    if (input.materialIds.length > 0 && !input.materialIds.includes(section.material_id)) return { ok: false, error: "A selected chapter belongs to an unselected material." };
  }

  const selectedTopics = topics.filter((item) => input.topicIds.includes(item.id));
  if (input.topicIds.length !== selectedTopics.length) return { ok: false, error: "One or more topics do not belong to this account." };
  if (selectedTopics.some((item) => !selectedSubjects.has(item.subject_id))) return { ok: false, error: "A selected topic is not assigned to a selected subject." };

  if (input.pdfPageStart !== undefined || input.pdfPageEnd !== undefined) {
    if (!selectedMaterials.some((item) => item.material_type === "pdf")) return { ok: false, error: "PDF page ranges require a selected PDF material." };
    if (input.pdfPageStart !== undefined && input.pdfPageStart < 1) return { ok: false, error: "PDF page range start must be at least 1." };
    if (input.pdfPageEnd !== undefined && input.pdfPageEnd < 1) return { ok: false, error: "PDF page range end must be at least 1." };
    if (input.pdfPageStart !== undefined && input.pdfPageEnd !== undefined && input.pdfPageStart > input.pdfPageEnd) return { ok: false, error: "PDF page range end must be greater than or equal to start." };
  }

  for (const section of selectedSections) {
    if (input.pdfPageStart !== undefined && section.pdf_page_end !== null && section.pdf_page_end < input.pdfPageStart) return { ok: false, error: "The PDF page range does not intersect a selected chapter." };
    if (input.pdfPageEnd !== undefined && section.pdf_page_start !== null && section.pdf_page_start > input.pdfPageEnd) return { ok: false, error: "The PDF page range does not intersect a selected chapter." };
  }

  return { ok: true as const, selectedMaterials, selectedSections, selectedTopics };
}
