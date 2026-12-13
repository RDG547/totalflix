"use client";
import {useEffect,useState} from "react";
import {useParams} from "next/navigation";
import Link from "next/link";
import {ArrowLeft,Puzzle,Radio} from "lucide-react";
import {useAddons} from "@/hooks/useAddons";
import {addonKey,catalogCategory,endpoint,queryStreams,readJson,streamKind,supports,type InstalledAddon,type Stream,type Subtitle,type AddonVideoItem} from "@/lib/addons";
import {LinkGate} from "@/components/LinkGate";
import NativeAddonVideo from "@/components/NativeAddonVideo";

type Selection={key:string;addon:string;type:string;id:string;name:string};
type Meta={name?:string;description?:string;videos?:AddonVideoItem[]};
export default function AddonWatchPage(){
  const {category}=useParams<{category:string}>();
  const {addons,loading,error}=useAddons();const signature=JSON.stringify(addons);
  const [request,setRequest]=useState<Omit<Selection,"key">|null>(null);
  const [selection,setSelection]=useState<Selection|null>(null);
  const [addon,setAddon]=useState<InstalledAddon|null>(null);
  const [meta,setMeta]=useState<Meta>({});
  const [videoId,setVideoId]=useState("");
  const [season,setSeason]=useState(1);
  const [episode,setEpisode]=useState(1);
  const [message,setMessage]=useState("");
  useEffect(()=>{const p=new URLSearchParams(window.location.search);setRequest({addon:p.get("addon")||"",type:p.get("type")||"",id:p.get("id")||"",name:(p.get("name")||"Conteúdo").slice(0,200)});},[]);
  useEffect(()=>{
    if(!request||loading)return;let active=true;const controller=new AbortController();
    setAddon(null);setSelection(null);setMeta({});setVideoId("");setSeason(1);setEpisode(1);setMessage("");
    if(!/^[a-f0-9]{64}$/.test(request.addon)||!request.id||request.id.length>500||catalogCategory(request.type)!==category){setMessage("Conteúdo inválido.");return;}
    void(async()=>{
      const installed=JSON.parse(signature) as InstalledAddon[];
      const matches=await Promise.all(installed.map(async a=>({a,key:await addonKey(a.url)})));
      const match=matches.find(a=>a.key===request.addon)?.a;
      if(!active)return;
      if(!match){setMessage("Este addon não está instalado ou está desativado.");return;}
      const key=await addonKey(request.addon+"|"+request.type+"|"+request.id);
      if(!active)return;
      setAddon(match);setSelection({...request,key});
      if(supports(match,"meta",request.type,request.id)){
        try{
          const data=await readJson<{meta?:Meta}>(endpoint(match,"meta",request.type,request.id),controller.signal);
          if(!active||!data.meta)return;
          const m=data.meta;const videos=Array.isArray(m.videos)?m.videos.filter(v=>v&&typeof v.id==="string"&&v.id.length<=500).slice(0,2000):[];
          setMeta({name:typeof m.name==="string"?m.name:undefined,description:typeof m.description==="string"?m.description:undefined,videos});
          if(category==="series"&&videos.length)setVideoId(videos[0].id);
        }catch{}
      }
    })().catch(()=>{if(active)setMessage("Não foi possível carregar o conteúdo.");});
    return()=>{active=false;controller.abort();};
  },[request,signature,loading,category]);
  const series=category==="series";
  const ids=selection?(series?(videoId?[videoId]:[/^(tt\d+|tmdb:\d+)$/.test(selection.id)?selection.id+":"+season+":"+episode:selection.id]):[selection.id]):[];
  const gateKey=selection?"addon:"+selection.key+":"+season+":"+episode:"";
  const fallback=selection&&category!=="tv"?(/^tt\d+$/.test(selection.id)?"/addons/resolve?"+new URLSearchParams({id:selection.id,type:selection.type}):/^tmdb:\d+$/.test(selection.id)?"/details/"+(series?"tv":"movie")+"/"+selection.id.slice(5):null):null;
  const videos=meta.videos||[];
  return <main className="min-h-screen px-4 pt-24 pb-10"><div className="mx-auto max-w-6xl space-y-5">
    <Link href={category==="tv"?"/tv":series?"/series":"/movies"} className="inline-flex items-center gap-2 text-purple-300"><ArrowLeft className="h-4 w-4"/> Voltar</Link>
    {(loading||!request)&&<p>Carregando addon...</p>}
    {(message||error)&&<p role="alert">{message||error}</p>}
    {selection&&addon&&<>
      <h1 className="break-words text-2xl font-bold sm:text-3xl">{meta.name||selection.name}</h1>
      <p className="flex items-center gap-2 text-purple-300"><Puzzle className="h-5 w-5"/> {addon.manifest.name} {category==="tv"&&<span className="flex items-center gap-1 text-red-400"><Radio className="h-4 w-4"/> Ao vivo</span>}</p>
      {series&&(videos.length>0?<label className="block">Episódio <select className="ml-2 max-w-full rounded bg-black border border-purple-500/40 p-2" value={videoId} onChange={e=>setVideoId(e.target.value)}>{videos.map((v,i)=><option key={v.id+"-"+i} value={v.id}>{typeof v.season==="number"?"T"+v.season+" ":""}{typeof v.episode==="number"?"E"+v.episode+" ":""}{typeof v.title==="string"?v.title:"Episódio "+(i+1)}</option>)}</select></label>: /^(tt\d+|tmdb:\d+)$/.test(selection.id)&&<div className="flex flex-wrap gap-4">{([["Temporada",season,setSeason],["Episódio",episode,setEpisode]] as const).map(([label,value,update])=><label key={label}>{label} <input type="number" min={1} max={999} value={value} onChange={e=>update(Math.min(999,Math.max(1,Number(e.target.value)||1)))} className="w-20 rounded border border-purple-500/40 bg-black p-2"/></label>)}</div>)}
      <div className="relative min-h-[300px] aspect-video overflow-hidden rounded-xl border border-purple-500/30 bg-black">
        <LinkGate key={gateKey+":"+videoId} contentKey={gateKey} label={category==="tv"?"este canal":"este conteúdo"}>
          <Sources key={selection.key+"|"+ids.join("|")} addon={addon} type={selection.type} ids={ids} live={category==="tv"} onNext={series&&videos.length>0&&videos.findIndex(v=>v.id===videoId)<videos.length-1?()=>setVideoId(videos[videos.findIndex(v=>v.id===videoId)+1].id):undefined}/>
        </LinkGate>
      </div>
      {fallback&&<Link className="text-sm text-purple-300 underline" href={fallback}>Ver detalhes e demais players do TotalFlix</Link>}
      {meta.description&&<p className="whitespace-pre-line text-gray-300">{meta.description}</p>}
    </>}
  </div></main>;
}
function Sources({addon,type,ids,live,onNext}:{addon:InstalledAddon;type:string;ids:string[];live:boolean;onNext?:()=>void}){
 const {addons}=useAddons();const signature=JSON.stringify(addons);
 const [streams,setStreams]=useState<Stream[]>([]);const [selected,setSelected]=useState<Stream|null>(null);const [subtitles,setSubtitles]=useState<Subtitle[]>([]);const [loading,setLoading]=useState(true);const [error,setError]=useState("");const [retry,setRetry]=useState(0);const [format,setFormat]=useState<"auto"|"hls"|"ts"|"file">("auto");
 const idsKey=JSON.stringify(ids);
 useEffect(()=>{
  const controller=new AbortController();setLoading(true);setError("");setStreams([]);setSelected(null);setSubtitles([]);setFormat("auto");
  const installed=JSON.parse(signature) as InstalledAddon[];
  const all=[addon,...installed.filter(a=>a.url!==addon.url)];
  const parsedIds=JSON.parse(idsKey) as string[];
  void queryStreams(all,type,parsedIds,controller.signal).then(result=>{if(!controller.signal.aborted){setStreams(result);if(!result.length)setError("Nenhuma fonte disponível para este conteúdo.");}}).catch(e=>{if(!controller.signal.aborted)setError(e instanceof Error?e.message:"Falha ao consultar fontes.");}).finally(()=>{if(!controller.signal.aborted)setLoading(false);});
  if(!live){const jobs=all.flatMap(a=>{const id=parsedIds.find(i=>supports(a,"subtitles",type,i));return id?[readJson<{subtitles?:Subtitle[]}>(endpoint(a,"subtitles",type,id),controller.signal)]:[];});void Promise.allSettled(jobs).then(r=>{if(!controller.signal.aborted)setSubtitles(r.flatMap(x=>x.status==="fulfilled"&&Array.isArray(x.value.subtitles)?x.value.subtitles.filter(s=>s&&typeof s.url==="string"):[]).slice(0,30));});}
  return()=>controller.abort();
 },[addon,type,idsKey,signature,retry,live]);
 const kind=selected?streamKind(selected):"unsupported";
 return <div className="flex h-full min-h-0 flex-col overflow-hidden">
  {selected?.url&&kind!=="unsupported"?<><div className="flex flex-wrap items-center gap-3 p-2 text-sm"><button className="rounded bg-purple-600 px-3 py-1" onClick={()=>{setSelected(null);setFormat("auto");}}>Trocar fonte</button><span>{selected.addon}</span><label>Formato <select className="bg-black" value={format} onChange={e=>setFormat(e.target.value as typeof format)}><option value="auto">Automático</option><option value="hls">HLS</option><option value="ts">MPEG-TS</option><option value="file">Vídeo direto</option></select></label></div><div className="min-h-0 flex-1"><NativeAddonVideo url={selected.url} kind={format==="auto"?kind:format} live={live} subtitles={subtitles} onEnded={onNext}/></div></>:<div className="min-h-0 flex-1 space-y-3 overflow-auto p-4">
   <h2 className="font-bold">Fontes dos addons</h2>{loading&&<p>Carregando fontes...</p>}{error&&<p role="alert">{error}</p>}{!loading&&<button className="text-sm text-purple-300 underline" onClick={()=>setRetry(n=>n+1)}>Atualizar fontes</button>}
   {streams.map((s,i)=>{const k=streamKind(s);return <button key={i} disabled={k==="unsupported"} className="block w-full rounded-lg border border-purple-500/30 bg-white/5 p-3 text-left disabled:opacity-50" onClick={()=>setSelected(s)}><span className="flex items-center gap-1 font-semibold"><Puzzle className="h-4 w-4"/> {s.addon}</span><span className="block whitespace-pre-line break-words text-sm">{typeof s.name==="string"?s.name:""} {typeof s.title==="string"?s.title:typeof s.description==="string"?s.description:""}</span><span className="text-xs text-purple-300">{k==="unsupported"?"Fonte não compatível com o navegador":k.toUpperCase()}</span></button>;})}
  </div>}
 </div>;
}
