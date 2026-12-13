"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {Puzzle,Radio,Film} from "lucide-react";
import {useAddons} from "@/hooks/useAddons";
import {addonKey,catalogCategory,endpoint,readJson,publicHttps,type CatalogItem} from "@/lib/addons";
type Section={key:string;title:string;name:string;type:string;addonId:string;items:CatalogItem[]};
type Props={category?:"movie"|"series"|"tv";search?:string;letter?:string;tvCategory?:string;classifyTV?:(name:string)=>string|null};
const normalize=(s:string)=>s.normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();
export default function AddonCatalogs({category,search="",letter="all",tvCategory="all",classifyTV}:Props){
  const {addons,loading}=useAddons();
  const signature=JSON.stringify(addons);
  const [sections,setSections]=useState<Section[]>([]);
  const [pending,setPending]=useState(false);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    if(loading)return;
    const controller=new AbortController();
    const installed=JSON.parse(signature) as typeof addons;
    setSections([]);setFailed(false);
    const jobs=installed.flatMap(a=>(a.manifest.catalogs||[]).filter(c=>catalogCategory(c.type)&&(!category||catalogCategory(c.type)===category)&&!c.extra?.some(e=>e.isRequired)).slice(0,12).map(c=>({a,c}))).slice(0,30);
    setPending(jobs.length>0);
    void Promise.allSettled(jobs.map(async({a,c})=>{
      const [result,addonId]=await Promise.all([readJson<{metas?:CatalogItem[]}>(endpoint(a,"catalog",c.type,c.id),controller.signal),addonKey(a.url)]);
      return {key:addonId+"|"+c.type+"|"+c.id,title:c.name||c.id,name:a.manifest.name,type:c.type,addonId,items:(Array.isArray(result.metas)?result.metas:[]).filter(x=>x&&typeof x.id==="string"&&x.id.length<=500&&typeof x.name==="string").slice(0,100)};
    })).then(r=>{if(!controller.signal.aborted){setSections(r.flatMap(x=>x.status==="fulfilled"&&x.value.items.length?[x.value]:[]));setFailed(r.some(x=>x.status==="rejected"));setPending(false);}});
    return ()=>controller.abort();
  },[signature,loading,category]);
  if(!addons.length)return null;
  const visible=sections.map(s=>({...s,items:s.items.filter(item=>(!search.trim()||normalize(item.name).includes(normalize(search.trim())))&&(letter==="all"||normalize(item.name.charAt(0)).toUpperCase()===letter)&&(tvCategory==="all"||classifyTV?.(item.name)===tvCategory))})).filter(s=>s.items.length);
  if(!visible.length&&!pending&&!failed)return null;
  return <div className="space-y-6 py-4">
    {pending&&<p className="text-sm text-gray-400">Carregando catálogos dos addons...</p>}
    {failed&&<p className="text-sm text-gray-400">Alguns catálogos não responderam.</p>}
    {visible.map(s=><section key={s.key}><h2 className="mb-3 flex items-center gap-2 text-xl font-bold"><Puzzle className="h-5 w-5 shrink-0 text-purple-400"/><span className="min-w-0 break-words">{s.title} <span className="text-sm font-normal text-gray-400">· {s.name}</span></span></h2><div className={category==="tv"?"grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-4":"flex gap-3 overflow-x-auto pb-3"}>{s.items.map((item,i)=>{
      let poster:string|undefined;try{if(typeof item.poster==="string")poster=publicHttps(item.poster).toString();}catch{}
      const group=catalogCategory(s.type)!;
      const href="/addons/watch/"+group+"?"+new URLSearchParams({addon:s.addonId,type:s.type,id:item.id,name:item.name.slice(0,200)}).toString();
      return <Link key={item.id+"-"+i} href={href} className={(category==="tv"?"min-w-0":"w-32 shrink-0 sm:w-40")+" group overflow-hidden rounded-lg border border-purple-500/20 bg-white/5 transition hover:border-purple-400"}>
        <div className={(group==="tv"?"aspect-video":"aspect-[2/3]")+" relative flex items-center justify-center overflow-hidden bg-black/50"}>
          {poster?<img src={poster} referrerPolicy="no-referrer" loading="lazy" alt="" className={"h-full w-full "+(group==="tv"?"object-contain":"object-cover")}/>:group==="tv"?<Radio className="h-8 w-8 text-purple-400"/>:<Film className="h-8 w-8 text-purple-400"/>}
          <span title={"Catálogo: "+s.name} className="absolute left-1 right-1 top-1 flex items-center gap-1 rounded bg-black/85 px-1.5 py-1 text-[10px] font-semibold text-purple-200 sm:text-xs"><Puzzle className="h-3 w-3 shrink-0"/><span className="truncate">{s.name}</span></span>
          {group==="tv"&&<span className="absolute bottom-1 right-1 rounded bg-red-700 px-1.5 py-0.5 text-[10px] font-semibold">AO VIVO</span>}
        </div><p className="line-clamp-2 p-2 text-sm font-medium text-white">{item.name}</p></Link>;
    })}</div></section>)}
  </div>;
}
