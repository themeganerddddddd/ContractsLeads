"use client";
import { useState } from "react";
import {useRouter} from "next/navigation";
export function WatchCompanyButton({companyId,compact=false,initial=false}:{companyId:string;compact?:boolean;initial?:boolean}){
 const [active,set]=useState(initial),[busy,wait]=useState(false),[error,fail]=useState("");
 const router=useRouter();
 async function toggle(){
  wait(true);fail("");
  try{
   const res=await fetch("/api/company-watches",{method:active?"DELETE":"POST",headers:{"content-type":"application/json"},body:JSON.stringify({company_id:companyId})});
   if(!res.ok){fail(res.status===403?"Pro plan required":"Could not update. Try again.");return}
   set(!active);router.refresh();
  }catch{fail("Connection failed. Try again.")}finally{wait(false)}
 }
 return <><button className={compact?"fd-btn":"button secondary"} onClick={toggle} aria-pressed={active} disabled={busy}>{busy?"Saving…":active?"Untrack":compact?"Track":"Track company"}</button><small role="status">{error}</small></>
}
