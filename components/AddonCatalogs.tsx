"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {useAddons} from "@/hooks/useAddons";
import {endpoint,readJson,publicHttps,type CatalogItem} from "@/lib/addons";
type Section={key:string;title:string;items:CatalogItem[]};
export default function AddonCatalogs(){
  const {addons,loading}=useAddons();
  const signature=JSON.stringify(addons);
  const [sections,setSections]=useState<Section[]>([]);
  useEffect(()=>{
    if(loading)return;
    const controller=new AbortController();
    const installed=JSON.parse(signature) as typeof addons;
    setSections([]);
    const jobs=installed.flatMap(a=>(a.manifest.catalogs||[]).filter(c=>["movie","series"].includes(c.type)&&!c.extra?.some(e=>e.isRequired)).slice(0,4).map(c=>({a,c}))).slice(0,12);
    void Promise.allSettled(jobs.map(async({a,c})=>{
      const result=await readJson<{metas?:CatalogItem[]}>(endpoint(a,"catalog",c.type,c.id),controller.signal);
      return {key:a.url+"|"+c.type+"|"+c.id,title:(c.name||c.id)+" · "+a.manifest.name,items:(Array.isArray(result.metas)?result.metas:[]).filter(x=>x&&typeof x.id==="string"&&typeof x.name==="string").slice(0,24).map(x=>({...x,type:typeof x.type==="string"?x.type:c.type}))};
    })).then(r=>{if(!controller.signal.aborted)setSections(r.flatMap(x=>x.status==="fulfilled"&&x.value.items.length?[x.value]:[]));});
    return ()=>controller.abort();
  },[signature,loading]);
  if(!sections.length)return null;
  return <div className="space-y-6 px-4 py-4">{sections.map(s=><section key={s.key}><h2 className="mb-3 text-xl font-bold">{s.title}</h2><div className="flex gap-3 overflow-x-auto pb-3">{s.items.map((item,i)=>{
    let poster:string|undefined;try{if(item.poster)poster=publicHttps(item.poster).toString();}catch{}
    const match=/^tmdb:(\d+)$/.exec(item.id);const href=match?"/details/"+(item.type==="series"?"tv":"movie")+"/"+match[1]:/^tt\d+$/.test(item.id)?"/addons/resolve?"+new URLSearchParams({id:item.id,type:item.type||"movie"}).toString():null;
    const card=<><div className="aspect-[2/3] overflow-hidden rounded-lg bg-white/10">{poster&&<img src={poster} referrerPolicy="no-referrer" loading="lazy" alt="" className="h-full w-full object-cover"/>}</div><p className="mt-2 line-clamp-2 text-sm">{item.name}</p></>;
    return href?<Link className="w-32 shrink-0" key={item.id+"-"+i} href={href}>{card}</Link>:<div className="w-32 shrink-0 opacity-70" key={item.id+"-"+i}>{card}<p className="text-xs text-gray-400">ID não compatível</p></div>;
  })}</div></section>)}</div>;
}
