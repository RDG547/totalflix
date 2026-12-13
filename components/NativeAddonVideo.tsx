"use client";
import {useEffect,useRef,useState} from "react";
import Hls from "hls.js";
import {publicHttps,type Subtitle} from "@/lib/addons";
export default function NativeAddonVideo({url,kind,subtitles,onEnded,live=false,onFailure,onRetry}:{url:string;kind:"hls"|"ts"|"file";subtitles?:Subtitle[];onEnded?:()=>void;live?:boolean;onFailure?:()=>void;onRetry?:()=>void}){
 const failureRef=useRef(onFailure);failureRef.current=onFailure;
 const videoRef=useRef<HTMLVideoElement>(null);const [error,setError]=useState("");const [retry,setRetry]=useState(0);const [audio,setAudio]=useState<{id:number;name:string}[]>([]);const [qualities,setQualities]=useState<{id:number;name:string}[]>([]);const hlsRef=useRef<Hls|null>(null);const [tracks,setTracks]=useState<{url:string;lang:string}[]>([]);
 useEffect(()=>{
  const video=videoRef.current;if(!video)return;let active=true;let destroy=()=>{};setError("");setAudio([]);setQualities([]);
  let failed=false;
  const fail=(detail?:string)=>{if(!active||failed)return;failed=true;setError(detail||"Não foi possível reproduzir esta fonte. O servidor ou codec pode ser incompatível.");failureRef.current?.();};
  const videoError=()=>fail(video.error?.code===3?"O navegador não conseguiu decodificar o vídeo.":"Falha ao carregar vídeo.");
  video.addEventListener("error",videoError);
  const start=()=>{void video.play().catch(()=>{});};
  const timer=window.setTimeout(()=>{if(video.readyState<2)fail();},25000);
  const ready=()=>{window.clearTimeout(timer);setError("");};
  video.addEventListener("canplay",ready);
  let lastTime=video.currentTime,stalls=0;const watchdog=window.setInterval(()=>{if(!active||video.paused||video.ended||video.seeking)return;if(Math.abs(video.currentTime-lastTime)<0.05){if(++stalls>=4)fail("A transmissão parou de receber dados.");}else stalls=0;lastTime=video.currentTime;},5000);
  if(kind==="hls"&&Hls.isSupported()){
    const hls=new Hls({enableWorker:true,backBufferLength:60});hlsRef.current=hls;
    hls.on(Hls.Events.MANIFEST_PARSED,()=>{if(!active)return;setQualities(hls.levels.map((l,id)=>({id,name:l.height?l.height+"p":"Qualidade "+(id+1)})));start();});
    hls.on(Hls.Events.AUDIO_TRACKS_UPDATED,()=>{if(active)setAudio(hls.audioTracks.map((t,id)=>({id,name:t.name||t.lang||"Áudio "+(id+1)})));});
    let networkRetries=0,mediaRetries=0;
    hls.on(Hls.Events.ERROR,(_,data)=>{if(!data.fatal)return;if(data.type===Hls.ErrorTypes.NETWORK_ERROR&&networkRetries++<2){hls.startLoad();return;}if(data.type===Hls.ErrorTypes.MEDIA_ERROR&&mediaRetries++<1){hls.recoverMediaError();return;}fail();});
    hls.attachMedia(video);hls.loadSource(url);destroy=()=>{hls.destroy();hlsRef.current=null;};
  }else if(kind==="ts"){
    void import("mpegts.js").then(({default:mpegts})=>{if(!active)return;if(!mpegts.isSupported()){fail("Este navegador não oferece Media Source Extensions para MPEG-TS.");return;}
      const player=mpegts.createPlayer({type:/\.flv(?:$|[?#])/i.test(url)?"flv":"mpegts",isLive:live,url,cors:true,withCredentials:false},{enableWorker:false,enableStashBuffer:true});
      destroy=()=>player.destroy();player.on(mpegts.Events.ERROR,(type:string,detail:string)=>fail(/CODEC|FORMAT/.test(detail)?"Codec ou formato MPEG-TS incompatível com este navegador.":type==="NetworkError"?"Falha de conexão com a fonte MPEG-TS.":"Falha no processamento MPEG-TS."));player.attachMediaElement(video);player.load();start();
    }).catch(()=>fail());
  }else{video.src=url;video.load();start();}
  return()=>{active=false;window.clearTimeout(timer);window.clearInterval(watchdog);video.removeEventListener("error",videoError);video.removeEventListener("canplay",ready);destroy();video.pause();video.removeAttribute("src");video.load();};
 },[url,kind,retry,live]);
 useEffect(()=>{
   const controller=new AbortController();const urls:string[]=[];setTracks([]);
   void Promise.allSettled((subtitles||[]).slice(0,15).map(async s=>{
     const url=publicHttps(s.url).toString();const response=await fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",signal:controller.signal});if(!response.ok||!response.body)throw Error();
     const reader=response.body.getReader();const decoder=new TextDecoder();let data="",length=0;try{while(true){const {done,value}=await reader.read();if(done)break;length+=value.byteLength;if(length>2_000_000)throw Error();data+=decoder.decode(value,{stream:true});}data+=decoder.decode();}finally{await reader.cancel().catch(()=>{});}
     if(!data.trimStart().startsWith("WEBVTT"))data="WEBVTT\n\n"+data.replace(/(\d{2}:\d{2}:\d{2}),(\d{3})/g,"$1.$2");if(controller.signal.aborted)throw Error();const blob=URL.createObjectURL(new Blob([data],{type:"text/vtt"}));urls.push(blob);return {url:blob,lang:typeof s.lang==="string"?s.lang:"und"};
   })).then(r=>{if(!controller.signal.aborted)setTracks(r.flatMap(x=>x.status==="fulfilled"?[x.value]:[]));});
   return()=>{controller.abort();urls.forEach(URL.revokeObjectURL);};
 },[subtitles]);
 return <div className="flex h-full min-h-0 flex-col bg-black">
  <div className="relative min-h-0 flex-1"><video ref={videoRef} controls playsInline onEnded={onEnded} className="h-full w-full" >{tracks.map((t,i)=><track key={t.url} kind="subtitles" src={t.url} srcLang={t.lang} label={t.lang+" "+(i+1)}/>)}</video>
  {error&&<div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/85 p-4 text-center"><p>{error}</p><button onClick={()=>{onRetry?.();setRetry(n=>n+1);}} className="rounded bg-purple-600 px-4 py-2">Tentar novamente</button></div>}</div>
  {(audio.length>1||qualities.length>1)&&<div className="flex flex-wrap gap-3 p-2 text-sm">{audio.length>1&&<label>Áudio <select className="bg-black" onChange={e=>{if(hlsRef.current)hlsRef.current.audioTrack=Number(e.target.value);}}>{audio.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}</select></label>}{qualities.length>1&&<label>Qualidade <select className="bg-black" defaultValue="-1" onChange={e=>{if(hlsRef.current)hlsRef.current.currentLevel=Number(e.target.value);}}><option value="-1">Automática</option>{qualities.map(q=><option key={q.id} value={q.id}>{q.name}</option>)}</select></label>}</div>}
 </div>;
}
