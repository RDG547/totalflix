"use client";
import {useEffect,useState} from "react";
import {ArrowLeftRight,MonitorPlay,Radio,FileVideo,Settings2,ExternalLink,RefreshCw} from "lucide-react";
import {PlatformDropdown} from "@/components/PlatformDropdown";
import NativeAddonVideo from "@/components/NativeAddonVideo";
import {useAuth} from "@/contexts/AuthContext";
import {getStoredGateGrant} from "@/lib/linkGate";
import {streamKind,streamNeedsProxy,externalStreamUrl,type Stream,type Subtitle} from "@/lib/addons";
type Kind="hls"|"ts"|"file";
const formats=[{value:"auto",label:"Automático",icon:Settings2},{value:"hls",label:"HLS",icon:Radio},{value:"ts",label:"MPEG-TS",icon:MonitorPlay},{value:"file",label:"Vídeo direto",icon:FileVideo}];
export default function AddonPlayback({stream,contentKey,live=false,subtitles,onNext,onBack}:{stream:Stream;contentKey:string;live?:boolean;subtitles?:Subtitle[];onNext?:()=>void;onBack:()=>void}){
 const {user}=useAuth();
 const [format,setFormat]=useState<"auto"|Kind>("auto");
 const [proxy,setProxy]=useState(()=>streamNeedsProxy(stream));
 const [url,setUrl]=useState("");
 const [error,setError]=useState("");
 const [pending,setPending]=useState(false);
 const [attempt,setAttempt]=useState(0);
 const detected=streamKind(stream);const kind:Kind=format==="auto"?(detected==="unsupported"?"file":detected):format;
 useEffect(()=>{
   let active=true;const controller=new AbortController();setUrl("");setError("");setPending(false);
   if(detected==="unsupported"||!stream.url)return;
   if(!proxy){setUrl(stream.url);return;}
   setPending(true);
   void(async()=>{
      const headers:Record<string,string>={"Content-Type":"application/json"};
      if(user)headers.Authorization="Bearer "+await user.getIdToken();
      const hints=stream.behaviorHints?.proxyHeaders as {request?:Record<string,string>}|undefined;
      const res=await fetch("/api/addons/media-ticket",{method:"POST",headers,signal:controller.signal,body:JSON.stringify({url:stream.url,kind,contentKey,grant:getStoredGateGrant(contentKey),headers:hints?.request||hints||{}})});
      const result=await res.json();if(!res.ok||typeof result.url!=="string")throw Error(typeof result.error==="string"?result.error:"Falha ao preparar a fonte.");
      if(active)setUrl(new URL(result.url,window.location.origin).toString());
   })().catch(e=>{if(active&&!controller.signal.aborted)setError(e instanceof Error?e.message:"Não foi possível preparar a fonte.");}).finally(()=>{if(active)setPending(false);});
   return()=>{active=false;controller.abort();};
 },[stream,kind,proxy,contentKey,user,attempt,detected]);
 const external=externalStreamUrl(stream);
 return <div className="flex h-full min-h-0 flex-col bg-black">
  <div className="relative z-[100] flex shrink-0 flex-wrap items-center gap-2 border-b border-purple-500/20 bg-black/95 p-2 text-sm">
   <button onClick={onBack} className="flex items-center gap-2 rounded-xl bg-purple-600 px-3 py-2 font-semibold hover:bg-purple-700"><ArrowLeftRight className="h-4 w-4"/> Trocar fonte</button>
   <span className="max-w-[45%] truncate text-purple-200">{stream.addon}</span>
   {detected!=="unsupported"&&<PlatformDropdown value={format} options={formats} onChange={v=>{setFormat(v as typeof format);setAttempt(n=>n+1);}} ariaLabel="Formato de vídeo" size="sm" className="ml-auto max-w-full"/>}
   {proxy&&<span className="text-xs text-purple-300">Modo compatibilidade</span>}
  </div>
  <div className="min-h-0 flex-1">
   {external&&detected==="unsupported"?<div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center"><p>Esta fonte disponibiliza um player externo.</p><a href={external} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2"><ExternalLink className="h-4 w-4"/> Abrir player</a></div>:pending?<div className="flex h-full items-center justify-center text-gray-300">Preparando fonte compatível...</div>:error?<div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center"><p>{error}</p><button onClick={()=>setAttempt(n=>n+1)} className="flex items-center gap-2 rounded-xl bg-purple-600 px-3 py-2"><RefreshCw className="h-4 w-4"/> Tentar novamente</button></div>:url?<NativeAddonVideo key={url+kind+attempt} url={url} kind={kind} live={live} subtitles={subtitles} onEnded={onNext} onFailure={()=>{if(!proxy)setProxy(true);}} onRetry={()=>{if(proxy)setAttempt(n=>n+1);}}/>:<p className="p-4">Fonte não compatível.</p>}
  </div>
 </div>;
}
