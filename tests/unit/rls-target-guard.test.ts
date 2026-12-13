import { execFileSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { isLocalDockerEndpoint, pinnedDockerArgs, sortMigrationVersions, validateContainerInspection, validateDockerOverrides, validateRlsSnapshot } from "../../scripts/security/rls-target-guard.mjs";

const target = { container: "supabase_db_crimprep-p11-20880fed9979", project: "crimprep-p11-20880fed9979", publishedPort: "56002" };
const migrationVersions = ["202612020001", "202612100014"];

describe("RLS verifier target guards", () => {
  it.each([
    "npipe:////./pipe/dockerDesktopLinuxEngine",
    "unix:///var/run/docker.sock",
    "tcp://127.0.0.1:2375",
    "tcp://[::1]:2376",
  ])("accepts supported local Docker endpoint %s", (endpoint) => {
    expect(isLocalDockerEndpoint(endpoint)).toBe(true);
  });

  it.each([
    "tcp://docker.example:2375",
    "tcp://192.168.1.22:2375",
    "tcp://127.0.0.1:2375/remote",
    "npipe:////server/pipe/docker_engine",
    "",
  ])("rejects remote or malformed Docker endpoint %s", (endpoint) => {
    expect(isLocalDockerEndpoint(endpoint)).toBe(false);
  });

  it("pins every Docker operation to the validated context", () => {
    expect(pinnedDockerArgs("desktop-linux", ["exec", "abc", "psql"])).toEqual(["--context", "desktop-linux", "exec", "abc", "psql"]);
  });

  it("matches PostgreSQL's lexical text ordering for variable-width migration versions", () => {
    expect(sortMigrationVersions(["202612050001", "20261204065449", "20261204032015", "202612040005"])).toEqual([
      "202612040005", "20261204032015", "20261204065449", "202612050001",
    ]);
  });

  it("rejects unauthorized target names before attempting Docker access", () => {
    let error: Error | undefined;
    try {
      execFileSync(process.execPath, ["scripts/security/verify-rls.mjs", "--target", "remote-db"], { encoding: "utf8", stdio: "pipe" });
    } catch (caught) {
      error = caught as Error;
    }
    expect(error).toBeDefined();
    expect((error as NodeJS.ErrnoException & { stderr?: string }).stderr).toContain("unknown target 'remote-db'");
  });

  it("requires Docker context/host overrides to agree with the validated local endpoint", () => {
    const env = { DOCKER_CONTEXT: "desktop-linux", DOCKER_HOST: "npipe:////./pipe/dockerDesktopLinuxEngine", PATH: "safe" };
    const child = validateDockerOverrides(env, "desktop-linux", env.DOCKER_HOST);
    expect(child.PATH).toBe("safe");
    expect(child).not.toHaveProperty("DOCKER_HOST");
    expect(child).not.toHaveProperty("DOCKER_CONTEXT");
    expect(() => validateDockerOverrides({ ...env, DOCKER_HOST: "tcp://203.0.113.8:2375" }, "desktop-linux", env.DOCKER_HOST)).toThrow(/DOCKER_HOST/);
    expect(() => validateDockerOverrides({ ...env, DOCKER_CONTEXT: "remote" }, "desktop-linux", env.DOCKER_HOST)).toThrow(/DOCKER_CONTEXT/);
    expect(() => validateDockerOverrides({ ...env, DOCKER_TLS_VERIFY: "1" }, "desktop-linux", env.DOCKER_HOST)).toThrow(/TLS/);
  });

  it("binds PostgreSQL execution to the inspected container ID and rejects changed labels or ports", () => {
    const inspection = [{
      Id: "a".repeat(64), Name: `/${target.container}`, Config: { Labels: { "com.docker.compose.project": target.project } },
      State: { Running: true }, NetworkSettings: { Ports: { "5432/tcp": [{ HostPort: "56002" }] } },
    }];
    expect(validateContainerInspection(inspection, target).id).toBe("a".repeat(64));
    expect(() => validateContainerInspection([{ ...inspection[0], Config: { Labels: { "com.docker.compose.project": "other" } } }], target)).toThrow(/identity/);
    expect(() => validateContainerInspection([{ ...inspection[0], NetworkSettings: { Ports: { "5432/tcp": [{ HostPort: "54322" }] } } }], target)).toThrow(/port/);
  });

  it("accepts the exact isolated restore container only without published ports and on its pinned network and image", () => {
    const isolatedTarget = {
      container: "crimprep-restored-20261212-db-1",
      project: "crimprep-restored-20261212",
      image: "public.ecr.aws/supabase/postgres:17.12.0.006",
      requireUnpublishedPorts: true,
      network: "crimprep-restored-20261212_default",
    };
    const inspection = [{
      Id: "b".repeat(64), Name: `/${isolatedTarget.container}`, Config: {
        Image: isolatedTarget.image,
        Labels: { "com.docker.compose.project": isolatedTarget.project },
      },
      State: { Running: true },
      NetworkSettings: { Ports: { "5432/tcp": null }, Networks: { [isolatedTarget.network]: {} } },
    }];
    expect(validateContainerInspection(inspection, isolatedTarget).id).toBe("b".repeat(64));
    expect(() => validateContainerInspection([{
      ...inspection[0], NetworkSettings: { Ports: { "5432/tcp": [{ HostIp: "0.0.0.0", HostPort: "5432" }] }, Networks: { [isolatedTarget.network]: {} } },
    }], isolatedTarget)).toThrow(/no published PostgreSQL port/);
    expect(() => validateContainerInspection([{
      ...inspection[0], Config: { ...inspection[0].Config, Image: "postgres:17" },
    }], isolatedTarget)).toThrow(/image/);
    expect(() => validateContainerInspection([{
      ...inspection[0], NetworkSettings: { Ports: { "5432/tcp": null }, Networks: { unexpected: {} } },
    }], isolatedTarget)).toThrow(/network/);
  });

  it("rejects empty, incomplete, out-of-scope, or stale policy and migration catalogs", () => {
    const snapshot = {
      database: "postgres",
      migrations: migrationVersions,
      policies: Array.from({ length: 100 }, (_, index) => ({ id: index })),
      schemaCounts: { public: 96, storage: 4 },
    };
    expect(validateRlsSnapshot(snapshot, migrationVersions)).toBe(true);
    expect(() => validateRlsSnapshot({ ...snapshot, policies: [] }, migrationVersions)).toThrow(/exactly 100/);
    expect(() => validateRlsSnapshot({ ...snapshot, schemaCounts: { public: 100, private: 0 } }, migrationVersions)).toThrow(/scope/);
    expect(() => validateRlsSnapshot({ ...snapshot, migrations: ["202612020001"] }, migrationVersions)).toThrow(/migration ledger/);
    expect(() => validateRlsSnapshot({ ...snapshot, migrations: ["202612020001", "202612100015"] }, migrationVersions)).toThrow(/migration ledger/);
  });
});
