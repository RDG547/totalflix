"use client";
import {useEffect,useRef,useState} from "react";
import {ArrowLeftRight,MonitorPlay,Radio,FileVideo,Settings2,ExternalLink,RefreshCw,Cpu,Link2} from "lucide-react";
import {PlatformDropdown} from "@/components/PlatformDropdown";
import NativeAddonVideo from "@/components/NativeAddonVideo";
import BrowserTorrent from "@/components/BrowserTorrent";
import BrowserConvert from "@/components/BrowserConvert";
import DebridSource from "@/components/DebridSource";
import {useAuth} from "@/contexts/AuthContext";
import {getStoredGateGrant} from "@/lib/linkGate";
import {streamKind,streamNeedsProxy,externalStreamUrl,torrentMagnet,type Stream,type Subtitle} from "@/lib/addons";
import {sniffMedia,type MediaKind} from "@/lib/browser-media";
import {fetchJsonRetry,requestMessage,RequestError} from "@/lib/retry-fetch";
type Kind=MediaKind;
const formats=[{value:"auto",label:"Automático",icon:Settings2},{value:"hls",label:"HLS",icon:Radio},{value:"ts",label:"MPEG-TS",icon:MonitorPlay},{value:"file",label:"Vídeo direto",icon:FileVideo}];
export default function AddonPlayback({stream,contentKey,live=false,subtitles,onNext,onBack}:{stream:Stream;contentKey:string;live?:boolean;subtitles?:Subtitle[];onNext?:()=>void;onBack:()=>void}){
 const {user}=useAuth();
 const [format,setFormat]=useState<"auto"|Kind>("auto");
 const [resolved,setResolved]=useState<string>("");
 const [proxy,setProxy]=useState(()=>streamNeedsProxy(stream));
 const [url,setUrl]=useState("");
 const [error,setError]=useState("");
 const [pending,setPending]=useState(false);
 const [attempt,setAttempt]=useState(0);
 const [detectedFormat,setDetectedFormat]=useState<Kind|null>(null);
 const [convert,setConvert]=useState(false),[converted,setConverted]=useState(""),[debrid,setDebrid]=useState(false);
 const [failed,setFailed]=useState(false);
 const recoveries=useRef(0);
 const source=resolved||stream.url;
 const selected:Stream=resolved?{url:resolved,addon:"Real-Debrid"}:stream;
 const detected=streamKind(selected);
 const magnet=resolved?null:torrentMagnet(stream);
 const external=resolved?null:externalStreamUrl(stream);
 const kind:Kind=format==="auto"?(detectedFormat||(detected==="unsupported"?"file":detected)):format;
 useEffect(()=>()=>{if(converted)URL.revokeObjectURL(converted);},[converted]);
 useEffect(()=>{
   let active=true;const controller=new AbortController();setUrl("");setError("");setPending(false);setDetectedFormat(null);setFailed(false);
   if(detected==="unsupported"||!source)return;
   setPending(true);
   void(async()=>{
      let playback=source;
      if(proxy){
       const headers:Record<string,string>={"Content-Type":"application/json"};
       if(user)headers.Authorization="Bearer "+await user.getIdToken();
       const hints=resolved?undefined:stream.behaviorHints?.proxyHeaders as {request?:Record<string,string>}|undefined;
       const payload=JSON.stringify({url:source,kind:format==="auto"?(detected==="file"?"auto":detected):format,contentKey,grant:getStoredGateGrant(contentKey),headers:hints?.request||hints||{}});
       const send=()=>fetchJsonRetry<{url:string}>("/api/addons/media-ticket",{method:"POST",headers,signal:controller.signal,body:payload},{message:"Não foi possível conectar ao servidor de reprodução."});
       let result;try{result=await send();}catch(e){if(user&&e instanceof RequestError&&e.status===401){headers.Authorization="Bearer "+await user.getIdToken(true);result=await send();}else throw e;}
       if(typeof result.url!=="string")throw Error("Falha ao preparar a fonte.");
       playback=new URL(result.url,window.location.origin).toString();
      }
      if(format==="auto"&&detected==="file"){const sniffed=await sniffMedia(playback,controller.signal);if(active)setDetectedFormat(sniffed);}
      if(active)setUrl(playback);
   })().catch(e=>{if(active&&!controller.signal.aborted)setError(requestMessage(e,"Não foi possível preparar a fonte. Verifique sua conexão."));}).finally(()=>{if(active)setPending(false);});
   return()=>{active=false;controller.abort();};
 },[source,format,proxy,contentKey,user,attempt,detected,resolved,stream.behaviorHints]);
 function retry(){recoveries.current=0;setAttempt(n=>n+1);setFailed(false);}
 function failure(){
  if(!proxy){setProxy(true);return;}
  if(recoveries.current<2){recoveries.current++;setAttempt(n=>n+1);return;}
  setFailed(true);
 }
 function changeFormat(value:string){setFormat(value as typeof format);setConverted("");setConvert(false);retry();}
 return <div className="flex h-full min-h-0 flex-col bg-black">
  <div className="relative z-[100] flex shrink-0 flex-wrap items-center gap-2 border-b border-purple-500/20 bg-black/95 p-2 text-sm">
   <button onClick={onBack} className="flex items-center gap-2 rounded-xl bg-purple-600 px-3 py-2 font-semibold hover:bg-purple-700"><ArrowLeftRight className="h-4 w-4"/> Trocar fonte</button>
   <span className="max-w-[45%] truncate text-purple-200">{selected.addon}</span>
   {detected!=="unsupported"&&!converted&&<PlatformDropdown value={format} options={formats} onChange={changeFormat} ariaLabel="Formato de vídeo" size="sm" className="ml-auto max-w-full"/>}
   {proxy&&<span className="text-xs text-purple-300">Modo compatibilidade</span>}
   {!live&&!converted&&url&&kind!=="hls"&&<button onClick={()=>setConvert(true)} className="flex items-center gap-1 rounded-xl border border-purple-500/30 px-2 py-2 text-xs"><Cpu className="h-4 w-4"/> Converter</button>}
   <button onClick={()=>setDebrid(true)} className="flex items-center gap-1 rounded-xl border border-purple-500/30 px-2 py-2 text-xs"><Link2 className="h-4 w-4"/> Debrid</button>
  </div>
  <div className="min-h-0 flex-1">
   {debrid?<DebridSource contentKey={contentKey} initialLink={detected!=="unsupported"?source:undefined} onClose={()=>setDebrid(false)} onReady={link=>{setResolved(link);setDebrid(false);setConvert(false);setConverted("");setFormat("auto");setProxy(false);retry();}}/>:
   convert&&url?<BrowserConvert url={url} onClose={()=>setConvert(false)} onReady={blob=>{setConverted(blob);setConvert(false);}}/>:
   converted?<NativeAddonVideo key={converted} url={converted} kind="file" subtitles={subtitles} onEnded={onNext}/>:
   magnet&&detected==="unsupported"?<BrowserTorrent stream={stream} onEnded={onNext}/>:
   external&&detected==="unsupported"?<div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center"><p>Esta fonte disponibiliza um player externo.</p><a href={external} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2"><ExternalLink className="h-4 w-4"/> Abrir player</a></div>:
   pending?<div className="flex h-full items-center justify-center text-gray-300">Preparando fonte compatível...</div>:
   error?<div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center"><p>{error}</p><button onClick={retry} className="flex items-center gap-2 rounded-xl bg-purple-600 px-3 py-2"><RefreshCw className="h-4 w-4"/> Tentar novamente</button></div>:
   url?<div className="flex h-full min-h-0 flex-col">{failed&&!live&&kind!=="hls"&&<button onClick={()=>setConvert(true)} className="shrink-0 bg-purple-950 p-2 text-sm text-purple-200">Codec incompatível? Tentar conversão local</button>}<div className="min-h-0 flex-1"><NativeAddonVideo key={url+kind+attempt} url={url} kind={kind} live={live} subtitles={subtitles} onEnded={onNext} onFailure={failure} onRetry={retry}/></div></div>:<p className="p-4">Fonte não compatível.</p>}
  </div>
 </div>;
}
