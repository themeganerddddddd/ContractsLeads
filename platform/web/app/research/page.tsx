import {ResearchList} from "@/components/ResearchList";
export const dynamic="force-dynamic";
export const metadata={title:"Federal contract research by company, metro, state and industry",description:"Compare 12 months of net federal obligations with the preceding year. Explore contractor rankings and underlying awards.",alternates:{canonical:"/research"}};
export default function Research(){
 return <section className="fr-page"><h1>Research</h1><p>Compare federal contract funding across companies, industries and places of performance. Rankings refresh hourly as records arrive. Federal reporting can lag.</p><ResearchList/></section>;
}
