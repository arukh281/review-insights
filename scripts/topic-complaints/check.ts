// Checks complaint detection on 120 invented, labelled reviews. Run: npx tsx scripts/topic-complaints/check.ts
// Rules were tuned on the "dev" half only. Quote the "held" half; do not tune on it.
import { complaintSubjectsForReview as C } from "@/lib/topicComplaints";
import { readFileSync } from "fs";
type Row={stars:number;text:string;complaints:string[]};
const d:Row[]=JSON.parse(readFileSync(process.argv[2] ?? "scripts/topic-complaints/reviews.json","utf8"));
for(const [nm,par] of [["dev",0],["held",1]] as const){let tp=0,fp=0,fn=0,hid=0,hidc=0,clean=0,cleanfp=0;
 d.forEach((r:Row,i:number)=>{if(i%2!==par)return;const g=new Set(r.complaints),p=new Set<string>(C(r.text,null));
  const a=[...p].filter(x=>!g.has(x)),b=[...g].filter((x)=>!p.has(x));tp+=[...p].filter(x=>g.has(x)).length;fp+=a.length;fn+=b.length;
  if(r.stars>=4){if(g.size){hid++;if([...p].some(x=>g.has(x)))hidc++}else{clean++;if(p.size)cleanfp++}}
  if(nm==="dev"&&process.argv[3]&&(a.length||b.length))console.log(r.stars,r.text,"| extra",a.join(),"| missed",b.join());});
 console.log(nm,{precision:+(tp/(tp+fp)).toFixed(2),recall:+(tp/(tp+fn)).toFixed(2),tp,fp,fn,hidden45:`${hidc}/${hid}`,falseAlarms:`${cleanfp}/${clean}`});}
