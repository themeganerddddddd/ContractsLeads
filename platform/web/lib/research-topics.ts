export const topics = [
  {slug:"federal-contractors", title:"Federal contractors by net funding", label:"Companies", group:"Company"},
  {slug:"federal-contracts-by-state", title:"Federal contract funding by state", label:"Work locations", group:"State"},
  {slug:"federal-contracts-by-industry", title:"Federal contract funding by industry", label:"Industries", group:"Industry"},
  ...[["MD","Maryland"],["VA","Virginia"],["LA","Louisiana"],["TX","Texas"],["CA","California"],["DC","Washington, DC"]].map(([state,name])=>({
    slug:state.toLowerCase()+"-federal-contractors",title:"Federal contractors performing work in "+name,label:name,group:"Company",state
  }))
];
export type Topic = typeof topics[number];
export function change(now:number,prior:number|null){
  if(prior==null || prior<=0)return "—";
  const pct=(now/prior-1)*100;
  if(Math.abs(pct)<0.05 && pct!==0)return pct>0?"+<0.1%":"−<0.1%";
  return new Intl.NumberFormat("en-US",{maximumFractionDigits:1,signDisplay:"exceptZero"}).format(pct)+"%";
}
