import { createClient } from "@supabase/supabase-js";
import {
  assertLocalE2ETarget,
  assertLocalOwnerCleanup,
  deleteLocalSyntheticOwner,
  getLocalQuotaSnapshot,
  getLocalStoragePaths,
  restoreLocalQuotaSnapshot,
} from "./phase11-local-admin";

type SyntheticOwner = {
  email: string;
  password: string;
  id: string;
};

function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required local Playwright setting ${name}.`);
  return value;
}

export default async function phase11LocalSetup() {
  assertLocalE2ETarget();
  const url = required("PHASE11_LOCAL_SUPABASE_URL");
  const publishableKey = required("PHASE11_LOCAL_PUBLISHABLE_KEY");
  const baselineQuota = getLocalQuotaSnapshot();
  if (baselineQuota.app_limit !== 20 || baselineQuota.user_limit !== 5) {
    throw new Error("The disposable Phase 11 quota baseline differs from the verified 20/5 configuration.");
  }

  const owners: SyntheticOwner[] = [
    { email: required("PHASE7_OWNER_A_EMAIL"), password: required("PHASE7_OWNER_A_PASSWORD"), id: "" },
    { email: required("PHASE7_OWNER_B_EMAIL"), password: required("PHASE7_OWNER_B_PASSWORD"), id: "" },
  ];
  if (owners.some((owner) => !/^phase11-[a-f0-9-]+-owner-[ab]@example\.test$/i.test(owner.email))) {
    throw new Error("Phase 11 local E2E accepts only unique synthetic owner aliases.");
  }

  try {
    for (const owner of owners) {
      const client = createClient(url, publishableKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      });
      const { data, error } = await client.auth.signUp({ email: owner.email, password: owner.password });
      if (error || !data.user?.id) {
        throw new Error(`Could not create a local synthetic auth user: ${error?.message ?? "missing user ID"}.`);
      }
      owner.id = data.user.id;
    }
  } catch (error) {
    for (const owner of owners) {
      if (owner.id) deleteLocalSyntheticOwner(owner.id);
    }
    throw error;
  }

  return async () => {
    const cleanupErrors: string[] = [];
    try {
      restoreLocalQuotaSnapshot(baselineQuota);
    } catch (error) {
      cleanupErrors.push(error instanceof Error ? error.message : "Local quota restoration failed.");
    }
    for (const owner of owners) {
      if (!owner.id) continue;
      try {
        const client = createClient(url, publishableKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        const { error: signInError } = await client.auth.signInWithPassword({
          email: owner.email,
          password: owner.password,
        });
        if (signInError) throw new Error("Could not authenticate the synthetic owner for Storage cleanup.");
        const paths = getLocalStoragePaths(owner.id);
        if (paths.length) {
          const { error } = await client.storage.from("review-materials").remove(paths);
          if (error) throw new Error("Could not remove synthetic Storage objects through owner-scoped access.");
        }
        if (getLocalStoragePaths(owner.id).length) {
          throw new Error("Synthetic Storage objects remain after owner-scoped cleanup.");
        }
      } catch (error) {
        cleanupErrors.push(error instanceof Error ? error.message : "Local Storage cleanup failed.");
      }
    }

    for (const owner of owners) {
      if (!owner.id) continue;
      try {
        deleteLocalSyntheticOwner(owner.id);
      } catch (error) {
        cleanupErrors.push(error instanceof Error ? error.message : "Synthetic auth-user cleanup failed.");
      }
    }

    try {
      assertLocalOwnerCleanup(owners.map((owner) => owner.id).filter(Boolean), owners.map((owner) => owner.email));
      const restoredQuota = getLocalQuotaSnapshot();
      if (JSON.stringify(restoredQuota) !== JSON.stringify(baselineQuota)) {
        throw new Error("The original local AI quota configuration was not restored.");
      }
    } catch (error) {
      cleanupErrors.push(error instanceof Error ? error.message : "Local cleanup verification failed.");
    }

    if (cleanupErrors.length) {
      throw new Error(`Phase 11 local E2E cleanup failed: ${cleanupErrors.join("; ")}`);
    }
  };
}
