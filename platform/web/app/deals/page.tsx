import { redirect } from "next/navigation";
type RawParams=Record<string,string|string[]|undefined>;
export default async function DealsPage({searchParams}:{searchParams:Promise<RawParams>}){
 const raw=await searchParams;
 const params=new URLSearchParams();
 for(const [key,value] of Object.entries(raw)) {
   if(Array.isArray(value)) value.forEach(item=>params.append(key,item));
   else if(value!==undefined) params.set(key,value);
 }
 redirect("/contracts"+(params.size?"?"+params.toString():""));
}
