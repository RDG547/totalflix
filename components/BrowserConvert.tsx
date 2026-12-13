"use client";
import {useEffect,useRef,useState} from "react";
import {Cpu,X} from "lucide-react";
import {boundedVideo,browserCodecReport,browserEngines} from "@/lib/browser-media";
type Engine={load:(config:Record<string,string>)=>Promise<unknown>;writeFile:(name:string,data:Uint8Array)=>Promise<unknown>;exec:(args:string[],timeout?:number)=>Promise<number>;readFile:(name:string)=>Promise<Uint8Array|string>;terminate:()=>void;on:(event:string,cb:(data:{progress:number})=>void)=>void};
export default function BrowserConvert({url,onReady,onClose}:{url:string;onReady:(url:string)=>void;onClose:()=>void}){
 const [status,setStatus]=useState("Verificando suporte...");
 const [capabilities,setCapabilities]=useState("");
 const [available,setAvailable]=useState(false);const [running,setRunning]=useState(false);
 const active=useRef(true), controller=useRef<AbortController|null>(null), engine=useRef<Engine|null>(null);
 useEffect(()=>{active.current=true;void browserEngines().then(s=>{if(active.current){setAvailable(s.ffmpeg);setStatus(s.ffmpeg?"Conversão local experimental, apenas arquivos finitos de até 48 MiB.":"Conversão indisponível: o motor não foi aprovado no build.");}});void browserCodecReport().then(r=>{if(active.current)setCapabilities(r);});return()=>{active.current=false;controller.current?.abort();engine.current?.terminate();};},[]);
 async function start(){
  if(running)return;setRunning(true);const c=new AbortController();controller.current=c;const timeout=setTimeout(()=>{c.abort();engine.current?.terminate();},180000);
  try{
   setStatus("Baixando vídeo para memória...");
   const data=await boundedVideo(url,c.signal,n=>{if(active.current)setStatus("Baixando: "+(n/1048576).toFixed(1)+" MiB");});
   if(c.signal.aborted)throw Error("Cancelado.");
   setStatus("Carregando FFmpeg.wasm...");
   const moduleUrl=new URL("/media-engine/ffmpeg/api/index.js",location.origin).toString();
   const mod=await import(/* webpackIgnore: true */ moduleUrl) as {FFmpeg:new()=>Engine};
   if(c.signal.aborted)throw Error("Cancelado.");
   const ff=new mod.FFmpeg();engine.current=ff;
   const base=location.origin+"/media-engine/ffmpeg";
   await ff.load({coreURL:base+"/core/ffmpeg-core.js",wasmURL:base+"/core/ffmpeg-core.wasm",classWorkerURL:base+"/api/worker.js"});
   await ff.writeFile("input",data);
   setStatus("Convertendo vídeo e áudio...");
   ff.on("progress",({progress})=>{if(active.current&&Number.isFinite(progress))setStatus("Convertendo: "+Math.round(Math.max(0,Math.min(1,progress))*100)+"%");});
   let code=await ff.exec(["-i","input","-map","0:v:0","-map","0:a:0?","-c:v","copy","-c:a","aac","-movflags","+faststart","-y","remux.mp4"],45000);
   let output:string="remux.mp4";
   if(code!==0){output="output.mp4";setStatus("Convertendo para H.264 e AAC...");code=await ff.exec(["-i","input","-map","0:v:0","-map","0:a:0?","-vf","scale=w='min(1280,iw)':h=-2","-c:v","libx264","-preset","ultrafast","-crf","25","-c:a","aac","-movflags","+faststart","-y",output],90000);}
   if(code!==0||c.signal.aborted)throw Error("Não foi possível converter dentro do limite do dispositivo.");
   const result=await ff.readFile(output);if(typeof result==="string"||!result.length||result.length>96*1024*1024)throw Error("Vídeo convertido inválido ou muito grande.");
   const copy=new Uint8Array(result.length);copy.set(result);
   if(active.current)onReady(URL.createObjectURL(new Blob([copy],{type:"video/mp4"})));
  }catch(e){if(active.current)setStatus(e instanceof Error?e.message:"Conversão falhou.");}
  finally{clearTimeout(timeout);engine.current?.terminate();engine.current=null;if(active.current)setRunning(false);}
 }
 return <div className="flex h-full flex-col items-center justify-center gap-3 overflow-auto p-4 text-center"><Cpu className="h-8 w-8 text-purple-400"/><p className="font-semibold">Conversão no dispositivo</p><p className="text-sm text-gray-300">{status}</p>{capabilities&&<p className="text-xs text-gray-400">Codecs detectados (WebCodecs/nativo): {capabilities}</p>}{available&&!running&&<button className="rounded-xl bg-purple-600 px-4 py-2" onClick={()=>void start()}>Converter para MP4</button>}<button onClick={onClose} className="flex items-center gap-2 rounded-xl border border-purple-500/30 px-4 py-2"><X className="h-4 w-4"/>{running?"Cancelar":"Voltar"}</button></div>;
}
