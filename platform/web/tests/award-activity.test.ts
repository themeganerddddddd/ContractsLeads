import { describe, expect, it } from "vitest";
import { awardActivityChange, signedPercent } from "@/lib/award-activity";
describe("observed award activity relative to historical annual count",()=>{
  it("computes signed change including a complete decline",()=>{
    expect(awardActivityChange(15,"10",true)).toEqual({percent:50,status:"above"});
    expect(awardActivityChange(0,"10",true)).toEqual({percent:-100,status:"below"});
    expect(awardActivityChange(10,"10",true)).toEqual({percent:0,status:"within"});
    expect(signedPercent(50)).toBe("+50%");
    expect(signedPercent(-25)).toBe("-25%");
  });
  it("does not turn missing or zero historical denominators into percentages",()=>{
    expect(awardActivityChange(15,null,true).percent).toBeNull();
    expect(awardActivityChange(15,"10",false).percent).toBeNull();
    expect(awardActivityChange(15,"0",true)).toEqual({percent:null,status:"new"});
    expect(awardActivityChange(0,"0",true)).toEqual({percent:null,status:"zero"});
  });
});
