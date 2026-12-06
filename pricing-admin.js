import {courses,fields,durations,validPricing} from './pricing-data.js?v=1';
export function mountPricingAdmin(db,isOwner){
 const trigger=document.getElementById('pricing-admin-open');if(!trigger)return;
 let dialog;
 trigger.onclick=async()=>{
 if(!isOwner()||dialog?.open)return;
 if(!dialog){dialog=document.createElement('dialog');dialog.className='pricing-editor';document.body.append(dialog);}
 dialog.replaceChildren();const h=document.createElement('h2');h.textContent='Manage Plans & Pricing';dialog.append(h);
 const status=document.createElement('p');status.setAttribute('role','status');status.textContent='Loading pricing…';dialog.append(status);
 const close=document.createElement('button');close.type='button';close.textContent='Close';close.onclick=()=>dialog.close();dialog.append(close);dialog.showModal();
 const {data:row,error}=await db.from('alnoor_public_pricing').select('data,revision').eq('id',1).single();
 if(error||!row||!validPricing(row.data)){status.textContent='Pricing unavailable. Check database installation.';return;}
 if(!dialog.open||!isOwner())return;
 const form=document.createElement('form'),draft=structuredClone(row.data);let revision=row.revision;
 function makeGroup(title,entries,group){const heading=document.createElement('h3');heading.textContent=title;form.append(heading);const table=document.createElement('table');for(const [key,name] of entries){const tr=table.insertRow();const td=tr.insertCell();const label=document.createElement('label');label.textContent=name;label.htmlFor='price-'+key;td.append(label);const input=document.createElement('input');input.id=label.htmlFor;input.type='number';input.required=true;const duration=durations.includes(key);input.min=duration?'1':'0';input.max=duration?'3650':'100000';input.step=duration?'1':'0.01';input.value=draft[group][key];input.oninput=()=>{draft[group][key]=input.valueAsNumber;};tr.insertCell().append(input);}form.append(table);}
 makeGroup('Course fees (€)',courses.map(c=>[c.id,c.name]),'fees');makeGroup('Shared application and renewal policies',Object.entries(fields),'settings');const save=document.createElement('button');save.textContent='Save all pricing';form.append(save);dialog.insertBefore(form,close);status.textContent='';
 form.onsubmit=async e=>{e.preventDefault();if(!isOwner()||!validPricing(draft))return;save.disabled=true;status.textContent='Saving…';try{const {data,error}=await db.rpc('alnoor_save_pricing',{p_data:draft,p_revision:revision});if(error)throw error;revision=data;status.textContent='Pricing saved successfully.';}catch(e){status.textContent=e.message||'Save failed.';}finally{save.disabled=false;}};
 };
 return ()=>{if(dialog?.open)dialog.close();};
}
