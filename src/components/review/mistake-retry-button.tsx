"use client";

import { useState } from "react";
import Link from "next/link";
import { createMistakeRetry } from "@/app/actions/mistakes";

export function MistakeRetryButton({ attemptQuestionId }: { attemptQuestionId:string }) {
  const [message,setMessage]=useState("");
  const [sessionId,setSessionId]=useState("");
  return <div className="mt-3 flex flex-wrap items-center gap-2">
    <button type="button" onClick={async()=>{const result=await createMistakeRetry(attemptQuestionId);setMessage(result.error??result.success??"");if(result.sessionId)setSessionId(result.sessionId)}} className="h-9 rounded-md border border-border px-3 text-xs font-semibold text-primary">Retry this mistake</button>
    {sessionId?<Link href={`/review/${sessionId}`} className="h-9 rounded-md bg-accent px-3 py-2 text-xs font-semibold text-primary">Open retry practice</Link>:null}
    {message?<p role="status" className="text-xs text-highlight">{message}</p>:null}
  </div>;
}
