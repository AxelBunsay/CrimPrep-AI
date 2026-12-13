const LOCAL_TCP_HOSTS = new Set(["localhost", "127.0.0.1", "::1", "[::1]"]);
const ALLOWED_SCHEMAS = new Set(["public", "storage"]);

export function sortMigrationVersions(versions) {
  return [...versions].sort((left, right) => {
    return left < right ? -1 : left > right ? 1 : 0;
  });
}

export function isLocalDockerEndpoint(endpoint) {
  if (typeof endpoint !== "string" || !endpoint.trim()) return false;
  const value = endpoint.trim();
  if (/^npipe:\/\/\/\/\.\/pipe\/(?:docker_engine|dockerDesktopLinuxEngine)$/i.test(value)) return true;
  if (/^unix:\/\/(?:\/[^\s]*)$/.test(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === "tcp:"
      && LOCAL_TCP_HOSTS.has(url.hostname.toLowerCase())
      && Boolean(url.port)
      && !url.username && !url.password && !url.search && !url.hash
      && (url.pathname === "/" || url.pathname === "");
  } catch {
    return false;
  }
}

export function validateDockerOverrides(env, contextName, endpoint) {
  if (!contextName || typeof contextName !== "string" || !/^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/.test(contextName)) {
    throw new Error("Docker context name is missing or invalid.");
  }
  if (!isLocalDockerEndpoint(endpoint)) throw new Error("Docker context endpoint is not a supported local endpoint.");

  const overrideContext = env.DOCKER_CONTEXT?.trim();
  const overrideHost = env.DOCKER_HOST?.trim();
  if (overrideContext && overrideContext !== contextName) throw new Error("DOCKER_CONTEXT does not match the validated Docker context.");
  if (overrideHost && overrideHost !== endpoint) throw new Error("DOCKER_HOST does not match the validated Docker context endpoint.");
  if (env.DOCKER_TLS_VERIFY || env.DOCKER_CERT_PATH) throw new Error("Docker TLS environment overrides are not allowed; configure the selected context instead.");

  const childEnv = { ...env };
  for (const name of ["DOCKER_CONTEXT", "DOCKER_HOST", "DOCKER_TLS_VERIFY", "DOCKER_CERT_PATH", "DOCKER_API_VERSION"]) delete childEnv[name];
  return childEnv;
}

export function pinnedDockerArgs(contextName, args) {
  return ["--context", contextName, ...args];
}

export function validateContainerInspection(inspection, target) {
  const container = Array.isArray(inspection) ? inspection[0] : inspection;
  if (!container || typeof container !== "object" || Array.isArray(inspection) && inspection.length !== 1) {
    throw new Error("Docker inspect returned an unexpected container result.");
  }
  const name = String(container.Name ?? "").replace(/^\//, "");
  const project = container.Config?.Labels?.["com.docker.compose.project"];
  const running = container.State?.Running;
  const image = container.Config?.Image;
  const portBindings = container.NetworkSettings?.Ports?.["5432/tcp"] ?? [];
  const networks = container.NetworkSettings?.Networks ?? {};
  if (!/^[a-f0-9]{64}$/i.test(container.Id ?? "") || name !== target.container || project !== target.project || running !== true) {
    throw new Error(`Container identity, Compose project, or running-state check failed for ${target.container}.`);
  }
  if (target.image && image !== target.image) {
    throw new Error(`Container image does not match the authorized image ${target.image}.`);
  }
  if (target.requireUnpublishedPorts === true) {
    if (!Array.isArray(portBindings) || portBindings.length !== 0) {
      throw new Error("The authorized isolated target must have no published PostgreSQL port.");
    }
  } else if (!Array.isArray(portBindings) || !portBindings.length || portBindings.some((binding) => binding?.HostPort !== target.publishedPort)) {
    throw new Error(`Container PostgreSQL port mapping does not match the authorized port ${target.publishedPort}.`);
  }
  if (target.network) {
    const connectedNetworks = Object.keys(networks).sort();
    if (connectedNetworks.length !== 1 || connectedNetworks[0] !== target.network) {
      throw new Error(`Container network does not match the authorized isolated network ${target.network}.`);
    }
  }
  return { id: container.Id, name, project };
}

export function validateRlsSnapshot(snapshot, expectedMigrationVersions, expectedPolicyCount = 100) {
  if (!snapshot || snapshot.database !== "postgres") throw new Error("PostgreSQL connection returned an unexpected database.");
  const versions = snapshot.migrations;
  if (!Array.isArray(versions) || versions.length !== expectedMigrationVersions.length
    || versions.some((version, index) => version !== expectedMigrationVersions[index])) {
    const actualVersions = Array.isArray(versions) ? versions : [];
    const firstDifference = expectedMigrationVersions.findIndex((version, index) => actualVersions[index] !== version);
    throw new Error(`Database migration ledger differs from repository baseline (actual ${actualVersions.length}, expected ${expectedMigrationVersions.length}; first difference at index ${firstDifference < 0 ? "none" : firstDifference}: database=${actualVersions[firstDifference] ?? "<missing>"}, repository=${expectedMigrationVersions[firstDifference] ?? "<missing>"}).`);
  }
  if (!Array.isArray(snapshot.policies) || snapshot.policies.length !== expectedPolicyCount) {
    throw new Error(`Policy catalog count must be exactly ${expectedPolicyCount}; refusing an empty or unexpected catalog.`);
  }
  const schemaCounts = snapshot.schemaCounts;
  if (!schemaCounts || typeof schemaCounts !== "object" || Array.isArray(schemaCounts)) throw new Error("Policy catalog schema counts are missing.");
  const schemas = Object.keys(schemaCounts).sort();
  if (schemas.length !== ALLOWED_SCHEMAS.size || schemas.some((schema) => !ALLOWED_SCHEMAS.has(schema))
    || schemas.some((schema) => !Number.isInteger(schemaCounts[schema]) || schemaCounts[schema] < 1)
    || schemas.reduce((sum, schema) => sum + schemaCounts[schema], 0) !== expectedPolicyCount) {
    throw new Error("Policy catalog scope or per-schema counts differ from the expected public/storage baseline.");
  }
  return true;
}
