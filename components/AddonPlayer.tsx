"use client";
import {useEffect,useState} from "react";
import {useAddons} from "@/hooks/useAddons";
import {endpoint,queryStreams,readJson,streamKind,supports,type Stream,type Subtitle} from "@/lib/addons";
import {getImdbIdFromTmdb} from "@/lib/stremio";
import NativeAddonVideo from "@/components/NativeAddonVideo";
export default function AddonPlayer({tmdbId,type,season=1,episode=1,onNext}:{tmdbId:number;type:"movie"|"tv";season?:number;episode?:number;onNext?:()=>void}){
 const {addons,loading,error}=useAddons();const signature=JSON.stringify(addons);
 const [streams,setStreams]=useState<Stream[]>([]);const [selected,setSelected]=useState<Stream|null>(null);const [subtitles,setSubtitles]=useState<Subtitle[]>([]);const [pending,setPending]=useState(true);const [message,setMessage]=useState("");const [format,setFormat]=useState<"auto"|"hls"|"ts"|"file">("auto");const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
   if(loading)return;const controller=new AbortController();setPending(true);setMessage("");setStreams([]);setSelected(null);setSubtitles([]);setFormat("auto");
   const list=JSON.parse(signature) as typeof addons;
   void (async()=>{
     if(!list.length){setMessage("Nenhum addon ativo. Instale um na página Addons.");return;}
     const imdb=await getImdbIdFromTmdb(tmdbId,type);if(controller.signal.aborted)return;
     const suffix=type==="tv"?":"+season+":"+episode:"";const ids=[...(imdb?[imdb+suffix]:[]),"tmdb:"+tmdbId+suffix];const resourceType=type==="tv"?"series":"movie";
     const subJobs=list.flatMap(a=>{const id=ids.find(i=>supports(a,"subtitles",resourceType,i));return id?[readJson<{subtitles?:Subtitle[]}>(endpoint(a,"subtitles",resourceType,id),controller.signal)]:[];});
     void Promise.allSettled(subJobs).then(r=>{if(!controller.signal.aborted)setSubtitles(r.flatMap(x=>x.status==="fulfilled"&&Array.isArray(x.value.subtitles)?x.value.subtitles.filter(s=>s&&typeof s.url==="string"):[]).slice(0,30));});
     const result=await queryStreams(list,resourceType,ids,controller.signal);
     if(!controller.signal.aborted){setStreams(result);if(!result.length)setMessage("Nenhuma fonte disponível para este conteúdo.");}
   })().catch(e=>{if(!controller.signal.aborted)setMessage(e instanceof Error?e.message:"Falha ao consultar addons.");}).finally(()=>{if(!controller.signal.aborted)setPending(false);});
   return()=>controller.abort();
 },[signature,loading,tmdbId,type,season,episode,attempt]);
 const kind=selected?streamKind(selected):"unsupported";
 return <div className="flex h-full min-h-0 flex-col overflow-hidden bg-black">
  {selected&&kind!=="unsupported"&&selected.url?<><div className="flex shrink-0 flex-wrap items-center gap-2 p-2 text-sm"><button onClick={()=>{setSelected(null);setFormat("auto");}} className="rounded bg-purple-600 px-3 py-1">Trocar fonte</button><span className="max-w-[50%] truncate">{selected.addon}</span><label>Formato <select className="bg-black" value={format} onChange={e=>setFormat(e.target.value as typeof format)}><option value="auto">Automático</option><option value="hls">HLS</option><option value="ts">MPEG-TS</option><option value="file">Vídeo direto</option></select></label></div><div className="min-h-0 flex-1"><NativeAddonVideo url={selected.url} kind={format==="auto"?kind:format} subtitles={subtitles} onEnded={onNext}/></div></>:<div className="min-h-0 flex-1 overflow-auto p-4">
   <h3 className="mb-3 font-bold">Fontes dos addons</h3>
   {(pending||loading)&&<p>Consultando fontes...</p>}
   {(message||error)&&<p className="mb-3 text-gray-300">{message||error}</p>}
   {!pending&&<button className="mb-3 text-purple-300 underline" onClick={()=>setAttempt(n=>n+1)}>Atualizar fontes</button>}
   <div className="space-y-2">{streams.map((s,i)=>{const kind=streamKind(s);return <button key={i} disabled={kind==="unsupported"} onClick={()=>setSelected(s)} className="block w-full rounded-lg border border-purple-500/30 bg-white/5 p-3 text-left disabled:opacity-50"><span className="block font-semibold">{typeof s.name==="string"?s.name:s.addon} · {s.addon}</span><span className="block whitespace-pre-line break-words text-sm text-gray-300">{typeof s.title==="string"?s.title:typeof s.description==="string"?s.description:"Fonte de vídeo"}</span><span className="text-xs text-purple-300">{kind==="unsupported"?"Requer player externo, P2P ou cabeçalhos especiais":kind.toUpperCase()}</span></button>;})}</div>
  </div>}
 </div>;
}
