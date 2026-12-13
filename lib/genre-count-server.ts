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
 let requests=0;const deadline=Date.now()+42000;
 async function discover(from?:string,to?:string,votes?:[number,number?]):Promise<number>{
  if(Date.now()>=deadline)throw Error("Tempo de consulta excedido.");
  requests++;
  const url=new URL(base+"/discover/"+type);url.searchParams.set("api_key",key!);url.searchParams.set("language","pt-BR");url.searchParams.set("with_genres",String(genreId));url.searchParams.set("page","1");
  if(votes){url.searchParams.set("vote_count.gte",String(votes[0]));if(votes[1]!==undefined)url.searchParams.set("vote_count.lte",String(votes[1]));}
  const dateField=type==="movie"?"primary_release_date":"first_air_date";
  if(from&&to){url.searchParams.set(dateField+".gte",from);url.searchParams.set(dateField+".lte",to);}
  let last:unknown;
  for(let i=0;i<2;i++){
   try{
    const remaining=deadline-Date.now();if(remaining<=0)throw Error("Tempo de consulta excedido.");
    const r=await fetch(url,{cache:"no-store",signal:AbortSignal.timeout(Math.min(7000,remaining))});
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
 // Faixas de votos não se sobrepõem e cobrem os contadores inteiros não negativos.
 // Quando uma faixa continua limitada, subdividimos apenas essa faixa por data.
 const ranges:[number,number?][]=[[0,0],[1,1],[2,4],[5,19],[20,99],[100,499],[500]];
 type Work={votes:[number,number?];floor:number;dates?:[number,number]};
 const queue:Work[]=ranges.map(votes=>({votes,floor:0}));
 let total=0,exact=true;
 while(queue.length&&requests<90&&Date.now()<deadline){
  const batch=queue.splice(0,Math.min(3,90-requests));
  const results=await Promise.allSettled(batch.map(w=>discover(w.dates?date(w.dates[0]):undefined,w.dates?date(w.dates[1]):undefined,w.votes)));
  for(let i=0;i<batch.length;i++){
   const w=batch[i],result=results[i];
   if(result.status==="rejected"){total+=w.floor;exact=false;continue;}
   if(result.value<CAP){total+=result.value;continue;}
   if(!w.dates){
    exact=false;
    // Cada bucket limitado ainda tem pelo menos CAP resultados. Manter esse
    // piso se os intervalos datados não conseguirem confirmar um número maior.
    const votes=w.votes;
    const dated=async():Promise<number>=>{
     const todo:[number,number][]=[[Date.UTC(1800,0,1),Date.UTC(2200,11,31)]];
     let subtotal=0;
     while(todo.length&&requests<90&&Date.now()<deadline){
      const dates=todo.splice(0,Math.min(3,90-requests));
      const rs=await Promise.allSettled(dates.map(([a,b])=>discover(date(a),date(b),votes)));
      for(let n=0;n<dates.length;n++){
       const [a,b]=dates[n],r=rs[n];if(r.status!=="fulfilled")continue;
       if(r.value<CAP){subtotal+=r.value;continue;}
       if(a===b||requests>=90||Date.now()>=deadline){subtotal+=CAP;continue;}
       const middle=a+Math.floor((b-a)/DAY/2)*DAY;todo.push([a,middle],[middle+DAY,b]);
      }
     }
     return Math.max(CAP,subtotal);
    };
    total+=await dated();
   }
  }
 }
 if(queue.length)exact=false;
 if(exact&&total>=CAP)return {count:total,exact:true,updatedAt:Date.now()};
 return {count:Math.max(CAP,total),exact:false,datedOnly:true,updatedAt:Date.now()};
}
const cachedCount=unstable_cache(count,["genre-count-v2"],{revalidate:60});
export function getGenreCount(type:MediaType,genreId:number):Promise<GenreCount>{
 const key=type+":"+genreId;const existing=cache.get(key);if(existing)return existing;
 const promise=cachedCount(type,genreId);cache.set(key,promise);
 const clear=()=>{if(cache.get(key)===promise)cache.delete(key);};void promise.then(clear,clear);return promise;
}
