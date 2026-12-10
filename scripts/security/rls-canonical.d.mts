export interface RlsPolicy {
  schema: string;
  table: string;
  policy: string;
  command: string;
  permissive: string;
  roles: string[];
  using: string | null;
  check: string | null;
}
export interface LegacyRlsPolicy {
  schemaname: string;
  tablename: string;
  policyname: string;
  cmd: string;
  permissive: string;
  roles: string[];
  qual: string | null;
  with_check: string | null;
}
export interface MissingOrAddedPolicy {
  key: string;
  policy: RlsPolicy;
}
export interface ModifiedRlsPolicy {
  key: string;
  fields: Array<keyof RlsPolicy>;
  classification: "expression-text-difference-review-required" | "security-definition-difference";
  actual: RlsPolicy;
  expected: RlsPolicy;
}
export function canonicalPolicy(policy: RlsPolicy): RlsPolicy;
export function policyKey(policy: RlsPolicy): string;
export function canonicalPolicyText(policy: RlsPolicy): string;
export function sha256(text: string): string;
export function fingerprintPolicies(policies: RlsPolicy[]): { count: number; sha256: string; records: Array<RlsPolicy & { sha256: string }> };
export function comparePolicyCatalogs(actual: RlsPolicy[], expected: RlsPolicy[]): { equal: boolean; missing: MissingOrAddedPolicy[]; added: MissingOrAddedPolicy[]; modified: ModifiedRlsPolicy[] };
export function compareLegacyRows(actual: Array<RlsPolicy | LegacyRlsPolicy>, expected: Array<RlsPolicy | LegacyRlsPolicy>): Array<{ key: string; representationDifference: string }>;
