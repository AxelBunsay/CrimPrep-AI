import { defineConfig,devices } from "@playwright/test";
if(process.env.NEXT_PUBLIC_SUPABASE_URL!=="http://127.0.0.1:56001"||!process.env.SUPABASE_SERVICE_ROLE_KEY||process.env.AI_ENABLED!=="false") throw new Error("Requires instance A with AI disabled");
export default defineConfig({testDir:"./tests/e2e",testMatch:"phase12-7-local.spec.ts",workers:1,timeout:240000,reporter:"list",use:{baseURL:"http://127.0.0.1:3000",...devices["Desktop Chrome"],trace:"off",screenshot:"off",video:"off"}});
