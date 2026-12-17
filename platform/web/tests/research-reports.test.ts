import {expect,it} from "vitest";
import {change,topics} from "@/lib/research-topics";
it("reports signed changes only with positive prior values",()=>{
 expect(change(100,80)).toBe("+25%");
 expect(change(90,100)).toBe("-10%");
 for(const base of [0,null,-10])expect(change(90,base)).toBe("—");
});
it("publishes unique report paths",()=>{
 expect(new Set(topics.map(t=>t.slug)).size).toBe(topics.length);
 expect(topics.some(t=>t.slug==="md-federal-contractors")).toBe(true);
});
