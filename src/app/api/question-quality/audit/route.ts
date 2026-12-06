import { getQualityContext } from "@/lib/question-quality/context";
export async function GET() {
 const ctx=await getQualityContext();if(!ctx)return new Response("Academic reviewer access required",{status:403});
 const {data,error}=await ctx.client.from("question_quality_versions").select("legacy_mapping_id,lesson_id,revision_id,audit,state").eq("origin","legacy").eq("version",1).limit(1000);
 if(error)return new Response("Audit unavailable",{status:503});
 return Response.json(data,{headers:{"Content-Disposition":"attachment; filename=question-eligibility-audit.json","Cache-Control":"private, no-store"}});
}
