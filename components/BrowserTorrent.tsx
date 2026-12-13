"use client";
import {useEffect,useRef,useState} from "react";
import {Radio,RefreshCw} from "lucide-react";
import {browserEngines} from "@/lib/browser-media";
import {torrentMagnet,type Stream} from "@/lib/addons";
type TFile={name:string;length:number;streamTo:(video:HTMLVideoElement)=>void;streamURL:string};
type Torrent={files:TFile[];numPeers:number;downloadSpeed:number;progress:number;on:(name:string,callback:(e:Error)=>void)=>void;deselect:(start:number,end:number,priority?:number)=>void;pieces:unknown[]};
type Client={createServer:(options:{controller:ServiceWorkerRegistration;origin:false})=>{close:()=>void};add:(id:string,options:Record<string,unknown>,callback:(torrent:Torrent)=>void)=>Torrent;on:(name:string,callback:(e:Error)=>void)=>void;destroy:()=>void};
export default function BrowserTorrent({stream,onEnded}:{stream:Stream;onEnded?:()=>void}){
 const video=useRef<HTMLVideoElement>(null);
 const [started,setStarted]=useState(false),[attempt,setAttempt]=useState(0),[status,setStatus]=useState(""),[error,setError]=useState(""),[available,setAvailable]=useState<boolean|null>(null);
 const magnet=torrentMagnet(stream);
 useEffect(()=>{let active=true;void browserEngines().then(s=>{if(active)setAvailable(s.torrent);});return()=>{active=false;};},[]);
 useEffect(()=>{
  if(!started||!magnet||!available)return;let active=true,client:Client|undefined,server:{close:()=>void}|undefined,torrent:Torrent|undefined;
  let ready=false;let lastProgress=Date.now();
  const element=video.current;
  setError("");setStatus("Conectando a peers WebRTC...");
  const fail=(s:string)=>{if(active){setError(s);setStatus("");try{server?.close();client?.destroy();}catch{}client=undefined;server=undefined;}};
  const timer=setInterval(()=>{if(!active)return;if(!ready&&Date.now()-lastProgress>40000){fail("Nenhum peer WebRTC respondeu. Torrents TCP/UDP não funcionam diretamente no navegador.");return;}if(torrent&&client)setStatus(torrent.numPeers+" peers · "+(torrent.downloadSpeed/1024).toFixed(0)+" KiB/s");},1000);
  void(async()=>{
    if(!window.RTCPeerConnection||!navigator.serviceWorker)throw Error("Este navegador não suporta WebRTC/Service Worker.");
    const registration=await navigator.serviceWorker.register("/media-engine/torrent/sw.min.js",{scope:"/media-engine/torrent/"});
    for(let i=0;i<80&&!registration.active;i++){if(!active)return;await new Promise(r=>setTimeout(r,250));}
    if(!registration.active)throw Error("Não foi possível iniciar o worker P2P.");
    const moduleUrl=location.origin+"/media-engine/torrent/webtorrent.min.js";
    const mod=await import(/* webpackIgnore: true */ moduleUrl) as {default:new(options:Record<string,unknown>)=>Client};
    if(!active)return;
    client=new mod.default({maxConns:20,dht:false,lsd:false,webSeeds:false,uploadLimit:128*1024});
    client.on("error",()=>fail("Falha na conexão P2P."));
    server=client.createServer({controller:registration,origin:false});
    torrent=client.add(magnet,{destroyStoreOnDestroy:true},t=>{
     if(!active||!client)return;
     const valid=(f:TFile)=>/\.(mp4|m4v|webm|mkv|mov|avi|ts|m2ts)$/i.test(f.name);
     const file=Number.isInteger(stream.fileIdx)&&Number(stream.fileIdx)>=0?t.files[Number(stream.fileIdx)]:t.files.filter(valid).sort((a,b)=>b.length-a.length)[0];
     if(!file||!valid(file)){fail("Nenhum arquivo de vídeo compatível foi encontrado.");return;}
     try{if(t.pieces.length)t.deselect(0,t.pieces.length-1,0);if(!element)throw Error();file.streamTo(element);ready=true;void element.play().catch(()=>{});}catch{fail("Não foi possível abrir o vídeo P2P.");}
    });
    torrent.on("error",()=>fail("Torrent indisponível."));
  })().catch(e=>fail(e instanceof Error?e.message:"Não foi possível iniciar o P2P."));
  const videoError=()=>fail("O arquivo P2P usa um formato ou codec incompatível com o navegador.");
  element?.addEventListener("error",videoError);
  return()=>{active=false;clearInterval(timer);element?.removeEventListener("error",videoError);try{server?.close();client?.destroy();}catch{}element?.pause();element?.removeAttribute("src");element?.load();};
 },[started,attempt,magnet,available,stream.fileIdx]);
 if(available!==true)return <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center"><Radio className="h-8 w-8 text-purple-400"/><p>{available===null?"Verificando motor P2P...":"WebTorrent indisponível: o motor não foi aprovado na auditoria automática do build."}</p><p className="text-sm text-gray-400">Use uma fonte direta HTTPS ou um serviço Debrid autorizado.</p></div>;
 if(!started)return <div className="flex h-full flex-col items-center justify-center gap-3 p-4 text-center"><Radio className="h-8 w-8 text-purple-400"/><p className="font-semibold">Reprodução P2P experimental</p><p className="text-sm text-gray-300">A conexão usa WebRTC e pode compartilhar dados e seu IP com outros participantes. Use apenas conteúdo que você tem autorização para distribuir.</p><button onClick={()=>setStarted(true)} className="rounded-xl bg-purple-600 px-4 py-2">Iniciar P2P</button></div>;
 return <div className="flex h-full flex-col"><div className="relative min-h-0 flex-1"><video ref={video} controls playsInline onEnded={onEnded} className="h-full w-full"/>{error&&<div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-black/90 p-4 text-center"><p>{error}</p><button onClick={()=>setAttempt(n=>n+1)} className="flex items-center gap-2 rounded-xl bg-purple-600 px-4 py-2"><RefreshCw className="h-4 w-4"/> Tentar novamente</button></div>}</div>{status&&<p className="p-2 text-xs text-purple-300">{status}</p>}</div>;
}
