import "server-only";
import {unstable_cache} from "next/cache";
import type {GenreCount} from "@/lib/genre-count-types";
const CAP=20000;
type MediaType="movie"|"tv";
const DAY=86400000;
const cache=new Map<string,Promise<GenreCount>>();
async function count(type:MediaType,genreId:number):Promise<GenreCount>{
 const key=process.env.NEXT_PUBLIC_TMDB_API_KEY;
 if(!key)throw Error("TMDB não configurado.");
 const base=(process.env.NEXT_PUBLIC_TMDB_BASE_URL||"https://api.themoviedb.org/3").replace(/\/$/,"");
 let requests=0;
 async function discover(from?:string,to?:string):Promise<number>{
  requests++;
  const url=new URL(base+"/discover/"+type);url.searchParams.set("api_key",key!);url.searchParams.set("language","pt-BR");url.searchParams.set("with_genres",String(genreId));url.searchParams.set("page","1");
  const dateField=type==="movie"?"primary_release_date":"first_air_date";
  if(from&&to){url.searchParams.set(dateField+".gte",from);url.searchParams.set(dateField+".lte",to);}
  let last:unknown;
  for(let i=0;i<2;i++){
   try{
    const r=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(7000)});
    if(!r.ok)throw Error("TMDB HTTP "+r.status);
    const j=await r.json();if(!Number.isSafeInteger(j.total_results)||j.total_results<0)throw Error("Contagem inválida.");
    return j.total_results;
   }catch(e){last=e;if(!i)await new Promise(r=>setTimeout(r,500));}
  }
  throw last;
 }
 const initial=await discover();
 if(initial<CAP)return {count:initial,exact:true,updatedAt:Date.now()};
 const date=(ms:number)=>new Date(ms).toISOString().slice(0,10);
 const queue:[number,number][]=[[Date.UTC(1800,0,1),Date.UTC(2200,11,31)]];
 let total=0;
 while(queue.length&&requests<90){
  const batch=queue.splice(0,Math.min(3,90-requests));
  const results=await Promise.allSettled(batch.map(([a,b])=>discover(date(a),date(b))));
  for(let i=0;i<batch.length;i++){
   const [a,b]=batch[i];const result=results[i];
   if(result.status==="rejected")continue;
   if(result.value<CAP){total+=result.value;continue;}
   if(a===b||requests>=90){total+=CAP;continue;}
   const middle=a+Math.floor((b-a)/DAY/2)*DAY;
   queue.push([a,middle],[middle+DAY,b]);
  }
 }
 // O endpoint não oferece uma partição comprovadamente completa para registros sem data.
 // Não apresentar a soma como exata, mesmo quando todos os intervalos datados retornam.
 return {count:Math.max(CAP,total),exact:false,datedOnly:true,updatedAt:Date.now()};
}
const cachedCount=unstable_cache(count,["genre-count-v2"],{revalidate:60});
export function getGenreCount(type:MediaType,genreId:number):Promise<GenreCount>{
 const key=type+":"+genreId;const existing=cache.get(key);if(existing)return existing;
 const promise=cachedCount(type,genreId);cache.set(key,promise);
 const clear=()=>{if(cache.get(key)===promise)cache.delete(key);};void promise.then(clear,clear);return promise;
}
