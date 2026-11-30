// Shared schema: plain strings only; no HTML execution or AI answer override.
export const TEACHING_FORMAT='alnoor-teaching-v1';
export const TITLE_LABELS={en:'Urdu English-MCQ',es:'Urdu Spanish-MCQ',en_pa:'Punjabi English-MCQ',es_pa:'Punjabi Spanish-MCQ'};
export function validateTeaching(data, count){
 const fail=m=>{throw new Error(m);};
 const str=(v,n,label)=>{if(typeof v!=='string'||!v.trim()||v.length>n)fail('Invalid '+label);return v.trim();};
 if(!data||data.format!==TEACHING_FORMAT||!Number.isInteger(count)||count<2||count>26)fail('Invalid teaching format or option count');
 const out={format:TEACHING_FORMAT,topic:str(data.topic,150,'topic')};
 for(const k of ['roman','urdu']){
  const x=data[k];if(!x||!Array.isArray(x.options)||x.options.length!==count||!Array.isArray(x.explanation)||x.explanation.length!==3)fail(k+': match original option count and provide exactly 3 explanation lines');
  out[k]={title:str(x.title,150,k+' title'),question:str(x.question,5000,k+' question'),options:x.options.map(v=>str(v,2000,k+' option')),explanation:x.explanation.map(v=>str(v,700,k+' explanation')),remember:str(x.remember,600,k+' learning tip')};
 }
 if(!Array.isArray(data.vocabulary)||data.vocabulary.length>20||data.vocabulary.length<1)fail('Provide 1–20 vocabulary rows');
 out.vocabulary=data.vocabulary.map(row=>{if(!Array.isArray(row)||row.length!==4)fail('Vocabulary must have four columns');return row.map(v=>str(v,250,'vocabulary word'));});
 out.titles={};for(const [key,label] of Object.entries(TITLE_LABELS)){
  const t=str(data.titles?.[key],100,key+' video title'),parts=t.split(' | ');
  if(parts.length!==4||!parts[0].trim()||!parts[1].trim()||parts[2]!==label||parts[3]!=='AapKaUstaad.com')fail('Invalid title format: '+key);
  out.titles[key]=t;
 }
 if(JSON.stringify(out).length>30000)fail('Teaching content exceeds 30,000 characters');return out;
}
