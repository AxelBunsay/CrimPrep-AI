import { createHash } from "node:crypto";

const POLICY_FIELDS = ["schema", "table", "policy", "command", "permissive", "roles", "using", "check"];

function compareUtf8(left, right) {
  return Buffer.compare(Buffer.from(left, "utf8"), Buffer.from(right, "utf8"));
}

export function canonicalPolicy(policy) {
  if (!policy || typeof policy !== "object" || Array.isArray(policy)) throw new TypeError("Policy must be an object");
  for (const field of POLICY_FIELDS) {
    if (!(field in policy)) throw new TypeError(`Policy is missing ${field}`);
  }
  for (const field of ["schema", "table", "policy", "command", "permissive"]) {
    if (typeof policy[field] !== "string" || policy[field].length === 0) throw new TypeError(`Policy ${field} must be a non-empty string`);
  }
  if (!Array.isArray(policy.roles) || policy.roles.some(role => typeof role !== "string" || role.length === 0)) {
    throw new TypeError("Policy roles must be an array of non-empty strings");
  }
  for (const field of ["using", "check"]) {
    if (policy[field] !== null && typeof policy[field] !== "string") throw new TypeError(`Policy ${field} must be a string or null`);
  }
  return {
    schema: policy.schema,
    table: policy.table,
    policy: policy.policy,
    command: policy.command,
    permissive: policy.permissive,
    roles: [...policy.roles].sort(compareUtf8),
    using: policy.using,
    check: policy.check,
  };
}

export function policyKey(policy) {
  return JSON.stringify([policy.schema, policy.table, policy.policy]);
}

export function canonicalPolicyText(policy) {
  return JSON.stringify(canonicalPolicy(policy));
}

export function sha256(text) {
  return createHash("sha256").update(text, "utf8").digest("hex");
}

export function fingerprintPolicies(policies) {
  const records = policies.map(canonicalPolicy).sort((left, right) =>
    compareUtf8(policyKey(left), policyKey(right))
  );
  const keys = new Set();
  for (const record of records) {
    const key = policyKey(record);
    if (keys.has(key)) throw new Error(`Duplicate policy identity ${key}`);
    keys.add(key);
  }
  const serialized = records.map(record => JSON.stringify(record)).join("\n");
  return {
    count: records.length,
    sha256: sha256(serialized),
    records: records.map(record => ({ ...record, sha256: sha256(JSON.stringify(record)) })),
  };
}

function differentFields(left, right) {
  return POLICY_FIELDS.filter(field => JSON.stringify(left[field]) !== JSON.stringify(right[field]));
}

export function comparePolicyCatalogs(actualPolicies, expectedPolicies) {
  const actual = new Map();
  const expected = new Map();
  for (const row of actualPolicies.map(canonicalPolicy)) {
    const key = policyKey(row);
    if (actual.has(key)) throw new Error(`Duplicate actual policy identity ${key}`);
    actual.set(key, row);
  }
  for (const row of expectedPolicies.map(canonicalPolicy)) {
    const key = policyKey(row);
    if (expected.has(key)) throw new Error(`Duplicate expected policy identity ${key}`);
    expected.set(key, row);
  }

  const missing = [];
  const added = [];
  const modified = [];
  for (const [key, baseline] of expected) {
    const current = actual.get(key);
    if (!current) {
      missing.push({ key, policy: baseline });
      continue;
    }
    const fields = differentFields(current, baseline);
    if (fields.length) {
      modified.push({
        key,
        fields,
        classification: fields.every(field => field === "using" || field === "check")
          ? "expression-text-difference-review-required"
          : "security-definition-difference",
        actual: current,
        expected: baseline,
      });
    }
  }
  for (const [key, policy] of actual) {
    if (!expected.has(key)) added.push({ key, policy });
  }

  return { equal: missing.length === 0 && added.length === 0 && modified.length === 0, missing, added, modified };
}

export function compareLegacyRows(actualRows, expectedRows) {
  const toCanonicalShape = row => "schema" in row ? row : ({
    schema: row.schemaname,
    table: row.tablename,
    policy: row.policyname,
    command: row.cmd,
    permissive: row.permissive,
    roles: row.roles,
    using: row.qual,
    check: row.with_check,
  });
  const actual = new Map(actualRows.map(row => [policyKey(canonicalPolicy(toCanonicalShape(row))), row]));
  const expected = new Map(expectedRows.map(row => [policyKey(canonicalPolicy(toCanonicalShape(row))), row]));
  const rows = [];
  for (const [key, left] of actual) {
    const right = expected.get(key);
    if (!right) continue;
    const leftCanonical = canonicalPolicy(toCanonicalShape(left));
    const rightCanonical = canonicalPolicy(toCanonicalShape(right));
    if (JSON.stringify(leftCanonical) === JSON.stringify(rightCanonical) && JSON.stringify(left) !== JSON.stringify(right)) {
      const withoutRoles = row => Object.fromEntries(Object.entries(row).filter(([field]) => field !== "roles"));
      rows.push({
        key,
        representationDifference: JSON.stringify(withoutRoles(left)) === JSON.stringify(withoutRoles(right))
          ? "role-array-order-only"
          : "legacy-json-row-representation-only",
      });
    }
  }
  return rows;
}
