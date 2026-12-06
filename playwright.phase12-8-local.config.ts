import { defineConfig,devices } from "@playwright/test";
if(process.env.NEXT_PUBLIC_SUPABASE_URL!=="http://127.0.0.1:56001"||!process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.AI_ENABLED!=="false") throw new Error("Explicit local instance A with AI disabled required");
export default defineConfig({testDir:"./tests/e2e",testMatch:["phase12-8-local.spec.ts","phase12-8-acceptance.spec.ts"],workers:1,timeout:180000,reporter:"list",use:{baseURL:"http://127.0.0.1:3000",...devices["Desktop Chrome"],actionTimeout:15000,navigationTimeout:30000,trace:"off",screenshot:"off",video:"off"}});
