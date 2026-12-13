"use client";
import {useEffect,useState} from "react";
import type {GenreCount} from "@/lib/genre-count-types";
import {fetchJsonRetry} from "@/lib/retry-fetch";
type Entry={type:"movie"|"tv";id:number};
const memory=new Map<string,GenreCount>();
const pending=new Map<string,Promise<GenreCount>>();
const keyOf=(e:Entry)=>e.type+":"+e.id;
async function load(e:Entry):Promise<GenreCount>{
 const key=keyOf(e),known=memory.get(key);if(known&&Date.now()-known.updatedAt<55000)return known;
 const old=pending.get(key);if(old)return old;
 const work=fetchJsonRetry<GenreCount>("/api/genre/count?type="+e.type+"&genreId="+e.id,{}, {timeout:65000,attempts:1,message:"Contagem indisponível."}).then(v=>{if(!Number.isSafeInteger(v.count)||v.count<0||typeof v.exact!=="boolean")throw Error();memory.set(key,v);return v;});
 pending.set(key,work);const clear=()=>{if(pending.get(key)===work)pending.delete(key);};void work.then(clear,clear);return work;
}
export function useGenreCounts(entries:Entry[],enabled=true){
 const signature=JSON.stringify(entries);const [counts,setCounts]=useState<Record<string,GenreCount>>({});
 useEffect(()=>{
  if(!enabled)return;let active=true,running=false;
  const items=JSON.parse(signature) as Entry[];
  const refresh=async()=>{
   if(!active||running||document.visibilityState==="hidden"||!navigator.onLine)return;
   running=true;
   try{
    const cached=Object.fromEntries(items.flatMap(e=>{const v=memory.get(keyOf(e));return v?[[keyOf(e),v]]:[];}));
    if(active)setCounts(prev=>({...prev,...cached}));
    let i=0;
    const worker=async()=>{while(active&&i<items.length){const item=items[i++];try{const v=await load(item);if(active)setCounts(prev=>({...prev,[keyOf(item)]:v}));}catch{}}};
    await Promise.all(Array.from({length:Math.min(3,items.length)},worker));
   }finally{running=false;}
  };
  void refresh();const timer=setInterval(()=>void refresh(),60000);
  const resume=()=>void refresh();window.addEventListener("online",resume);window.addEventListener("focus",resume);document.addEventListener("visibilitychange",resume);
  return()=>{active=false;clearInterval(timer);window.removeEventListener("online",resume);window.removeEventListener("focus",resume);document.removeEventListener("visibilitychange",resume);};
 },[signature,enabled]);
 return counts;
}
