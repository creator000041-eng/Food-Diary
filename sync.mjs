import {blank,validateState} from './core.mjs?v=51';

const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
// Cloud order is canonical. Append new log entries and prepend new saved foods.
export function merge(base,local,cloud,choice,possibleBase=base){
 [base,local,cloud,possibleBase]=[base,local,cloud,possibleBase].map(validateState);
 const result=blank(),conflicts=[];
 for(const group of ['entries','favorites','custom','weights']){
  const [before,here,there,possible]=[base,local,cloud,possibleBase].map(d=>{
   const map=new Map(d[group].map(item=>[item.id,item]));
   if(map.size!==d[group].length)throw Error('Duplicate IDs. Export a backup before syncing.');
   return map;
  });
  const extra=[...here.keys()].filter(id=>!there.has(id));
  const ids=group==='entries'?[...there.keys(),...extra]:[...extra,...there.keys()];
  for(const id of ids){
   const a=here.get(id),b=there.get(id),old=before.get(id);
   const pick=prior=>{
    if(same(a,b)||same(a,prior))return {keep:b,conflict:false};
    if(same(b,prior))return {keep:a,conflict:false};
    return {keep:choice==='cloud'?b:a,conflict:true};
   };
   const main=pick(old),alternate=pick(possible.get(id));
   let keep=main.keep;
   if(main.conflict||alternate.conflict||!same(main.keep,alternate.keep)){
    conflicts.push(group==='weights'?'Weight on '+(a??b).date:(a??b).food?.name??(a??b).name);
    keep=choice==='cloud'?b:a;
   }
   if(keep)result[group].push(keep);
  }
 }
 return {diary:validateState(result),conflicts};
}

const encoder=new TextEncoder();
const hex=bytes=>Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
export async function credentials(code){
 if(!/^[a-f0-9]{64}$/.test(code))throw Error('Enter the 64-character pairing code.');
 const digest=async purpose=>new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode('food-diary-v1/'+purpose+'/'+code)));
 return {
  token:hex(await digest('access')),
  key:await crypto.subtle.importKey('raw',await digest('encryption'),'AES-GCM',false,['encrypt','decrypt'])
 };
}
async function transform(input,stream){
 return new Response(new Blob([input]).stream().pipeThrough(stream)).arrayBuffer();
}
export async function seal(diary,key){
 const iv=crypto.getRandomValues(new Uint8Array(12));
 const bytes=await transform(JSON.stringify(validateState(diary)),new CompressionStream('gzip'));
 const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv},key,bytes);
 return new Blob([iv,encrypted]).arrayBuffer();
}
export async function unseal(data,key){
 const iv=new Uint8Array(data,0,12);
 const bytes=await crypto.subtle.decrypt({name:'AES-GCM',iv},key,data.slice(12));
 const plain=await transform(bytes,new DecompressionStream('gzip'));
 return validateState(JSON.parse(new TextDecoder().decode(plain)));
}

export function endpoint(value){
 const url=new URL(value.trim());
 if(url.protocol!=='https:'||!url.hostname.endsWith('.workers.dev')||url.username||url.password||url.port)throw Error('Use your HTTPS workers.dev address.');
 return url.origin+'/diary';
}
export const newCode=()=>hex(crypto.getRandomValues(new Uint8Array(32)));
function encode(bytes){
 let binary='';
 for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
 return btoa(binary);
}

// Compare-and-swap prevents a stale client from overwriting a newer revision.
export async function exchange(config,local,active,signal,resolve,prepare){
 const {key,token}=await credentials(config.code);
 const url=endpoint(config.url);
 const headers={Authorization:'Bearer '+token};
 const options={headers,cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',signal};
 const response=await fetch(url,options);
 if(response.status===401)throw Error('Check your pairing code and server token.');
 let tag=response.headers.get('ETag');
 if(!response.ok||!tag)throw Error('Sync server unavailable.');
 if(response.status===204&&config.base)throw Error('Cloud copy missing. Reconnect to initialize it.');
 const decode=async bytes=>{
  try{return await unseal(bytes,key)}catch{throw Error('Cannot open encrypted diary. Check your code.')}
 };
 const decode64=encoded=>decode(Uint8Array.from(atob(encoded),c=>c.charCodeAt(0)).buffer);
 let base=config.base?await decode64(config.base):blank();
 const cloudData=response.status===204?null:await response.arrayBuffer();
 const cloudCipher=cloudData?encode(new Uint8Array(cloudData)):null;
 const cloud=cloudData?await decode(cloudData):blank();
 let possibleBase=base;
 // A previous PUT may have committed despite a timeout or reload. The
 // staged ciphertext identifies an exact acknowledgement on the next GET.
 if(config.flight){
  const flight=config.flight;
  const proposal=await decode64(flight.data);
  if(cloudCipher===flight.data)base=possibleBase=proposal;
  else if(tag!==flight.tag)possibleBase=proposal;
  // If cloud advanced, both outcomes are plausible. An automatic merge
  // must agree under both baselines; ambiguous IDs require explicit choice.
 }
 if(!active())return;
 let {diary,conflicts}=merge(base,local,cloud,undefined,possibleBase);
 if(conflicts.length){
  const choice=resolve(conflicts);
  if(!choice)throw Error('Conflicting edits. Open Settings and tap Sync now.');
  diary=merge(base,local,cloud,choice,possibleBase).diary;
 }
 const changed=!same(diary,cloud)||response.status===204;
 if(!changed&&!config.flight&&config.base&&same(diary,base))return {diary,config};
 const {flight,...cleanConfig}=config;
 if(!changed)return {diary,config:{...cleanConfig,base:cloudCipher}};
 const data=await seal(diary,key);
 const encoded=encode(new Uint8Array(data));
 if(!active())return;
 // Before issuing a PUT, save the merged diary and the exact encrypted
 // proposal locally. A later local edit or lost response can then recover
 // without silently resurrecting deletions or losing unsent records.
 if(prepare){
  const staged={...cleanConfig,base:cloudCipher,pending:true,flight:{tag,data:encoded}};
  if(!prepare({diary,config:staged})||!active())return;
 }
 const written=await fetch(url,{...options,method:'PUT',headers:{...headers,'If-Match':tag},body:data});
 if(written.status===412)throw Error('Another device saved first. Retrying shortly.');
 if(written.status===413)throw Error('Diary exceeds the cloud size limit.');
 if(!written.ok)throw Error('Cloud save failed. Retrying shortly.');
 return {diary,config:{...cleanConfig,base:encoded}};
}
