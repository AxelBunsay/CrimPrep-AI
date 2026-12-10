import { describe, expect, it } from "vitest";
import { canonicalPolicy, compareLegacyRows, comparePolicyCatalogs, fingerprintPolicies } from "../../scripts/security/rls-canonical.mjs";

const policy = {
  schema: "public",
  table: "owner_records",
  policy: "owner reads own records",
  command: "SELECT",
  permissive: "PERMISSIVE",
  roles: ["authenticated"],
  using: "(owner_id = ( SELECT auth.uid() AS uid))",
  check: null,
};

describe("database RLS verification canonicalization", () => {
  it("sorts role names without changing the policy's role set", () => {
    expect(canonicalPolicy({ ...policy, roles: ["service_role", "authenticated"] }).roles)
      .toEqual(["authenticated", "service_role"]);
  });

  it("creates stable catalog and per-policy SHA-256 fingerprints", () => {
    const first = fingerprintPolicies([policy]);
    const second = fingerprintPolicies([{ ...policy, roles: [...policy.roles].reverse() }]);
    expect(first.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(first.sha256).toBe(second.sha256);
    expect(first.records[0].sha256).toMatch(/^[a-f0-9]{64}$/);
  });

  it("detects added and missing policies", () => {
    const result = comparePolicyCatalogs([policy, { ...policy, policy: "owner updates own records", command: "UPDATE", check: "(owner_id = auth.uid())" }], [policy]);
    expect(result.equal).toBe(false);
    expect(result.added).toHaveLength(1);
    expect(result.missing).toHaveLength(0);
    expect(comparePolicyCatalogs([], [policy]).missing).toHaveLength(1);
  });

  it("detects changes to role, command, access mode and expressions", () => {
    for (const change of [
      { roles: ["anon"] },
      { command: "ALL" },
      { permissive: "RESTRICTIVE" },
      { using: "true" },
      { check: "(owner_id = auth.uid())" },
    ]) {
      const result = comparePolicyCatalogs([{ ...policy, ...change }], [policy]);
      expect(result.equal).toBe(false);
      expect(result.modified[0].fields.length).toBeGreaterThan(0);
    }
  });

  it("flags expression-only differences for semantic review instead of normalizing them away", () => {
    const result = comparePolicyCatalogs([{ ...policy, using: "(owner_id = auth.uid())" }], [policy]);
    expect(result.modified[0].classification).toBe("expression-text-difference-review-required");
  });

  it("identifies a legacy roles-array ordering difference as serialization only", () => {
    const actual = { ...policy, roles: ["authenticated", "anon"] };
    const expected = { ...policy, roles: ["anon", "authenticated"] };
    expect(comparePolicyCatalogs([actual], [expected]).equal).toBe(true);
    expect(compareLegacyRows([actual], [expected])).toEqual([{ key: '["public","owner_records","owner reads own records"]', representationDifference: "role-array-order-only" }]);
  });

  it("rejects duplicate policy identities", () => {
    expect(() => fingerprintPolicies([policy, policy])).toThrow("Duplicate policy identity");
  });
});
