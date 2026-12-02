"use client";

import { startTransition, useActionState, useState } from "react";
import { createClient } from "@/lib/supabase/browser";
import { createMaterial, type WorkspaceActionState } from "@/app/actions/review-workspace";

export function MaterialForm({ subjects }: { subjects: Array<{ id: string; name: string }> }) {
  const [state, action, pending] = useActionState(createMaterial, undefined as WorkspaceActionState);
  const [materialType, setMaterialType] = useState("text");
  const [uploadError, setUploadError] = useState("");
  const [isUploading, setIsUploading] = useState(false);
  async function submitPdfMetadata(form: HTMLFormElement): Promise<{ storagePath: string; fileName: string; fileSize: number } | null> {
    setUploadError("");
    const fileInput = form.elements.namedItem("file") as HTMLInputElement | null;
    const file = fileInput?.files?.[0];
    if (!file) return null;
    if (file.type !== "application/pdf") {
      setUploadError("Only PDF files are accepted.");
      return null;
    }
    if (file.size > 20 * 1024 * 1024) {
      setUploadError("PDF files must be 20 MB or smaller.");
      return null;
    }

    const supabase = createClient();
    if (!supabase) {
      setUploadError("Supabase is not configured.");
      return null;
    }
    try {
      const { data: userData, error: userError } = await supabase.auth.getUser();
      if (userError || !userData.user) {
        setUploadError("Sign in before uploading.");
        return null;
      }
      const path = `${userData.user.id}/${crypto.randomUUID()}.pdf`;
      const { error } = await supabase.storage.from("review-materials").upload(path, file, { contentType: "application/pdf", upsert: false });
      if (error) {
        setUploadError("Could not upload the PDF.");
        return null;
      }

      return { storagePath: path, fileName: file.name, fileSize: file.size };
    } catch {
      setUploadError("Could not upload the PDF.");
      return null;
    }
  }

  return (
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (pending || isUploading) return;
      const form = event.currentTarget;
      const formData = new FormData(form);
      if (materialType === "pdf") {
        setIsUploading(true);
        let uploaded: Awaited<ReturnType<typeof submitPdfMetadata>>;
        try {
          uploaded = await submitPdfMetadata(form);
        } finally {
          setIsUploading(false);
        }
        if (!uploaded) return;
        formData.set("storagePath", uploaded.storagePath);
        formData.set("fileName", uploaded.fileName);
        formData.set("fileSize", String(uploaded.fileSize));
      }
      startTransition(() => action(formData));
    }} className="grid gap-4 rounded-lg border border-border bg-card p-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <div><label htmlFor="subjectId" className="mb-2 block text-sm font-medium text-primary">Subject</label><select id="subjectId" name="subjectId" required className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary"><option value="">Select a subject</option>{subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.name}</option>)}</select></div>
        <div><label htmlFor="materialType" className="mb-2 block text-sm font-medium text-primary">Material type</label><select id="materialType" name="materialType" value={materialType} onChange={(event) => setMaterialType(event.target.value)} className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary"><option value="text">Personal text or notes</option><option value="pdf">PDF document</option></select></div>
      </div>
      <div><label htmlFor="title" className="mb-2 block text-sm font-medium text-primary">Title</label><input id="title" name="title" required maxLength={120} className="h-11 w-full rounded-md border border-border bg-background/60 px-3 text-primary" /></div>
      <div><label htmlFor="description" className="mb-2 block text-sm font-medium text-primary">Description <span className="text-secondary">(optional)</span></label><textarea id="description" name="description" maxLength={1000} rows={2} className="w-full rounded-md border border-border bg-background/60 px-3 py-2 text-primary" /></div>
      <div><label htmlFor="personalNotes" className="mb-2 block text-sm font-medium text-primary">Personal notes <span className="text-secondary">(optional)</span></label><textarea id="personalNotes" name="personalNotes" maxLength={10000} rows={5} className="w-full rounded-md border border-border bg-background/60 px-3 py-2 text-primary" /></div>
      {materialType === "pdf" ? <div><input type="hidden" name="storagePath" /><input type="hidden" name="fileName" /><input type="hidden" name="fileSize" /><label htmlFor="file" className="mb-2 block text-sm font-medium text-primary">PDF file</label><input id="file" name="file" type="file" accept="application/pdf,.pdf" required className="block w-full rounded-md border border-border bg-background/60 p-2 text-sm text-secondary file:mr-4 file:rounded file:border-0 file:bg-accent file:px-3 file:py-2 file:text-sm file:font-semibold file:text-primary" /><p className="mt-2 text-xs text-secondary">Maximum 20 MB. After saving, use Process PDF in the library to extract text.</p></div> : null}
      {uploadError ? <p role="alert" className="text-sm text-error">{uploadError}</p> : null}
      {!isUploading && !pending && !uploadError && state?.error ? <p role="status" className="text-sm text-highlight">{state.error}</p> : null}
      {!isUploading && !pending && !uploadError && state?.fieldErrors ? <p role="alert" className="text-sm text-error">Check the material fields.</p> : null}
      <button type="submit" disabled={pending || isUploading} className="h-11 w-fit rounded-md bg-accent px-5 text-sm font-semibold text-primary disabled:opacity-60">{isUploading ? "Uploading PDF..." : pending ? "Saving..." : "Save material"}</button>
    </form>
  );
}
