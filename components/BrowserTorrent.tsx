"use client";
import {useEffect,useRef,useState} from "react";
import {Radio,RefreshCw} from "lucide-react";
import {browserEngines} from "@/lib/browser-media";
import {torrentMagnet,type Stream} from "@/lib/addons";
export default function BrowserTorrent({stream,onEnded}:{stream:Stream;onEnded?:()=>void}){
 const frame=useRef<HTMLIFrameElement>(null),onEndedRef=useRef(onEnded);onEndedRef.current=onEnded;
 const [started,setStarted]=useState(false),[attempt,setAttempt]=useState(0),[status,setStatus]=useState(""),[error,setError]=useState(""),[available,setAvailable]=useState<boolean|null>(null),[frameReady,setFrameReady]=useState(false);
 const magnet=torrentMagnet(stream);
 useEffect(()=>{let active=true;void browserEngines().then(s=>{if(active)setAvailable(s.torrent);});return()=>{active=false;};},[]);
 useEffect(()=>{
  if(!started||!magnet||!available)return;let active=true;
  setError("");setStatus("Iniciando motor WebRTC...");setFrameReady(false);
  const timer=setTimeout(()=>{if(active){setError("Não foi possível iniciar o motor P2P.");setFrameReady(false);}},30000);
  const message=(event:MessageEvent)=>{
   if(!active||event.origin!==location.origin||event.source!==frame.current?.contentWindow||!event.data?.totalflixTorrent)return;
   const d=event.data;
   if(d.type==="ready"){clearTimeout(timer);setStatus("Conectando a peers WebRTC...");frame.current?.contentWindow?.postMessage({totalflixTorrent:true,type:"start",magnet,fileIdx:stream.fileIdx},location.origin);}
   if(d.type==="status"&&typeof d.message==="string")setStatus(d.message);
   if(d.type==="error"){setError(typeof d.message==="string"?d.message:"Erro P2P.");setStatus("");}
   if(d.type==="ended")onEndedRef.current?.();
  };
  window.addEventListener("message",message);
  void(async()=>{
   if(!window.RTCPeerConnection||!navigator.serviceWorker)throw Error("Este navegador não suporta WebRTC/Service Worker.");
   const registration=await navigator.serviceWorker.register("/media-engine/torrent/sw.min.js",{scope:"/media-engine/torrent/"});
   for(let i=0;i<80&&!registration.active;i++){if(!active)return;await new Promise(r=>setTimeout(r,250));}
   if(!registration.active)throw Error("Não foi possível iniciar o worker P2P.");
   if(active)setFrameReady(true);
  })().catch(e=>{if(active){clearTimeout(timer);setError(e instanceof Error?e.message:"Não foi possível iniciar P2P.");}});
  return()=>{active=false;clearTimeout(timer);window.removeEventListener("message",message);frame.current?.contentWindow?.postMessage({totalflixTorrent:true,type:"stop"},location.origin);};
 },[started,attempt,magnet,available,stream.fileIdx]);
 if(available!==true)return <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center"><Radio className="h-8 w-8 text-purple-400"/><p>{available===null?"Verificando motor P2P...":"WebTorrent indisponível: o motor não foi aprovado na auditoria automática do build."}</p><p className="text-sm text-gray-400">Use uma fonte direta HTTPS ou um serviço Debrid autorizado.</p></div>;
 if(!started)return <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center"><Radio className="h-8 w-8 text-purple-400"/><p className="font-semibold">Reprodução P2P experimental</p><p className="text-sm text-gray-300">A conexão usa WebRTC e pode compartilhar dados e seu IP com outros participantes. Use apenas conteúdo que você tem autorização para distribuir.</p><button onClick={()=>setStarted(true)} className="rounded-xl bg-purple-600 px-4 py-2">Iniciar P2P</button></div>;
 return <div className="flex h-full min-h-0 flex-col"><div className="relative min-h-0 flex-1">{frameReady&&!error&&<iframe key={attempt} ref={frame} src="/media-engine/torrent/player.html" title="Player P2P" allow="autoplay; fullscreen" allowFullScreen className="h-full w-full border-0"/>}{error&&<div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/90 p-4 text-center"><p>{error}</p><button onClick={()=>{setFrameReady(false);setError("");setAttempt(n=>n+1);}} className="flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2"><RefreshCw className="h-4 w-4"/> Tentar novamente</button></div>}</div>{status&&<p className="p-2 text-xs text-purple-300">{status}</p>}</div>;
}
