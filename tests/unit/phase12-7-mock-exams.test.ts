import { describe,expect,it } from "vitest";
import { largestSupportedMock,planMockExam } from "@/lib/mock-exams/planning";
const subjects=[20,20,20,15,15,10].map((weightPercentage,i)=>({id:String(i),name:String(i),weightPercentage,sortOrder:i+1,available:i===0?11:4}));
describe("mock examination allocation",()=>{
 it("finds the largest supported six-subject examination",()=>{expect(largestSupportedMock(subjects)).toBe(21);expect(planMockExam(21,subjects).allocation.map(r=>r.count)).toEqual([5,4,4,3,3,2]);});
 it("preserves weights and exposes shortages for every preset",()=>{for(const n of [60,120,180]){const p=planMockExam(n,subjects);expect(p.supported).toBe(false);expect(p.allocation.map(r=>r.count)).toEqual([.2,.2,.2,.15,.15,.1].map(w=>w*n));expect(p.allocation.some(r=>r.shortage>0)).toBe(true);}});
 it("conserves every supported input without silently redistributing",()=>{for(let n=1;n<=180;n++){const p=planMockExam(n,subjects);expect(p.allocation.reduce((a,b)=>a+b.count,0)).toBe(n);expect(p.supported).toBe(p.allocation.every(r=>r.count>0&&r.shortage===0));}});
 it("rejects fractional and negative counts and incomplete coverage",()=>{expect(()=>planMockExam(2.5,subjects)).toThrow();expect(()=>planMockExam(-1,subjects)).toThrow();expect(planMockExam(5,subjects).supported).toBe(false);});
 it("supports subject examinations without requiring other subjects",()=>{const single=[{...subjects[0],weightPercentage:100}];expect(largestSupportedMock(single)).toBe(11);expect(planMockExam(12,single).supported).toBe(false);});
});
