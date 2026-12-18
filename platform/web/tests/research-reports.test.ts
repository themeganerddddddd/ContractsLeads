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
import {metroCounties,metroTopics} from "@/lib/metro-areas";
it("maps each county once and keeps Washington, Baltimore and New Orleans separate",()=>{
 expect(new Set(metroCounties.map(m=>m.fips)).size).toBe(metroCounties.length);
 for(const [county,state,code] of [["24031","MD","47900"],["24510","MD","12580"],["22071","LA","35380"]]){
   expect(metroCounties.find(m=>m.fips===county)).toMatchObject({code,abbr:state});
   expect(metroTopics.some(t=>t.metro===code)).toBe(true);
 }
 expect(metroCounties.every(m=>m.abbr)).toBe(true);
});
