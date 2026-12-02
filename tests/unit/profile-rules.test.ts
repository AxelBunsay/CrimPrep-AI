import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

describe("authenticated rendering", () => {
  it("places dashboard identity reads behind connection() and Suspense", () => {
    const page = readFileSync(resolve(process.cwd(), "src/app/(dashboard)/dashboard/page.tsx"), "utf8");
    expect(page).toMatch(/<Suspense[^>]*>/);
    expect(page).toMatch(/async function DashboardContent/);
    expect(page).toMatch(/await connection\(\)/);
  });

  it("places password recovery identity reads behind request-time connection", () => {
    const page = readFileSync(resolve(process.cwd(), "src/app/(auth)/update-password/page.tsx"), "utf8");
    expect(page).toMatch(/<Suspense[^>]*>/);
    expect(page).toMatch(/await connection\(\)/);
  });

  it("does not introduce private data caching directives", () => {
    const page = readFileSync(resolve(process.cwd(), "src/app/(dashboard)/dashboard/page.tsx"), "utf8");
    expect(page).not.toMatch(/use cache:/);
  });
});

describe("profiles migration", () => {
  const sql = readFileSync(resolve(process.cwd(), "supabase/migrations/202612020001_profiles.sql"), "utf8");

  it("enables row level security", () => {
    expect(sql).toMatch(/enable row level security/i);
  });

  it("uses auth.uid() for both read and update ownership", () => {
    expect(sql.match(/auth\.uid\(\)/g)?.length).toBeGreaterThanOrEqual(3);
  });

  it("revokes table access from anonymous and public roles", () => {
    expect(sql).toMatch(/revoke all on table public\.profiles from public/i);
    expect(sql).toMatch(/revoke all on table public\.profiles from anon/i);
  });

  it("grants only profile read and editable-column update access", () => {
    expect(sql).toMatch(/grant select \(id, full_name, avatar_url, created_at, updated_at\)/i);
    expect(sql).toMatch(/grant update \(full_name, avatar_url\)/i);
    expect(sql).not.toMatch(/grant insert|grant delete/i);
  });

  it("protects profile ID ownership in the update trigger", () => {
    expect(sql).toMatch(/new\.id = old\.id/);
  });

  it("defines explicit processing states and page-preserving chunks", () => {
    const migration = readFileSync(resolve(process.cwd(), "supabase/migrations/202612020002_review_workspace.sql"), "utf8");
    expect(migration).toContain("draft");
    expect(migration).toContain("uploading");
    expect(migration).toContain("processing");
    expect(migration).toContain("ready");
    expect(migration).toContain("failed");
    expect(migration).toMatch(/pdf_page_start integer/);
    expect(migration).toMatch(/pdf_page_end integer/);
  });

  it("defines owner-linked Phase 6 review tables", () => {
    const migration = readFileSync(resolve(process.cwd(), "supabase/migrations/202612020002_review_workspace.sql"), "utf8");
    for (const table of ["subjects", "topics", "materials", "material_sections", "material_chunks", "review_sessions", "review_session_sources"]) {
      expect(migration).toMatch(new RegExp(`create table if not exists public\\.${table}`));
    }
  });

  it("uses separate PDF and printed page fields", () => {
    const migration = readFileSync(resolve(process.cwd(), "supabase/migrations/202612020002_review_workspace.sql"), "utf8");
    expect(migration).toMatch(/pdf_page_start/);
    expect(migration).toMatch(/pdf_page_end/);
    expect(migration).toMatch(/printed_page_start/);
    expect(migration).toMatch(/printed_page_end/);
  });

  it("grants least privilege and defines private storage policies", () => {
    const migration = readFileSync(resolve(process.cwd(), "supabase/migrations/202612020002_review_workspace.sql"), "utf8");
    expect(migration).toMatch(/revoke all on table[\s\S]*from public, anon/i);
    expect(migration).toMatch(/grant select, insert, update, delete/i);
    expect(migration).toMatch(/bucket_id = 'review-materials'/);
  });

  it("creates profiles reliably from auth users", () => {
    expect(sql).toMatch(/on conflict \(id\) do update/i);
  });
});
