// OMB July 2023, Census List 1. Excludes micropolitan areas and Puerto Rico.
import metros from "./metro-counties.json";
import { US_STATES } from "./us-states";
export const metroFile="https://www2.census.gov/programs-surveys/metro-micro/geographies/reference-files/2023/delineation-files/list1_2023.xlsx";
const stateCodes:Record<string,string>={"48": "Texas", "39": "Ohio", "13": "Georgia", "41": "Oregon", "36": "New York", "35": "New Mexico", "22": "Louisiana", "34": "New Jersey", "42": "Pennsylvania", "19": "Iowa", "25": "Massachusetts", "02": "Alaska", "26": "Michigan", "01": "Alabama", "55": "Wisconsin", "37": "North Carolina", "45": "South Carolina", "06": "California", "24": "Maryland", "23": "Maine", "54": "West Virginia", "53": "Washington", "30": "Montana", "38": "North Dakota", "51": "Virginia", "17": "Illinois", "18": "Indiana", "16": "Idaho", "33": "New Hampshire", "08": "Colorado", "21": "Kentucky", "09": "Connecticut", "50": "Vermont", "12": "Florida", "29": "Missouri", "32": "Nevada", "56": "Wyoming", "47": "Tennessee", "10": "Delaware", "27": "Minnesota", "40": "Oklahoma", "05": "Arkansas", "04": "Arizona", "31": "Nebraska", "28": "Mississippi", "20": "Kansas", "15": "Hawaii", "49": "Utah", "44": "Rhode Island", "46": "South Dakota", "11": "District of Columbia"};
const labels=Object.fromEntries(US_STATES.map(([abbr,name])=>[name as string,abbr]));
export const metroCounties=Object.entries(metros).flatMap(([code,m])=>m.counties.map(fips=>({code,fips,abbr:labels[stateCodes[fips.slice(0,2)]],metro:m.name})));
export const metroTopics=["47900", "12580", "35380", "35620", "31080", "16980", "19100", "26420", "12060", "37980", "33100", "38060", "14460", "41860", "42660", "19740", "41740", "33460", "41180", "12420", "32820", "39580", "40900", "41700", "29820", "38900", "45300", "19820", "16740", "41940", "34980", "40060", "47260", "26900", "13820", "49340", "17140", "28140", "38300", "18140", "36740"].map(code=>{
 const name=metros[code as keyof typeof metros].name;
 return {slug:"metro-"+code,title:"Federal contractors in the "+name+" metro area",label:name,group:"Company",metro:code};
});
