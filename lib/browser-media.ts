export type MediaKind="hls"|"ts"|"file";
export type EngineStatus={torrent:boolean;ffmpeg:boolean};
let engines:Promise<EngineStatus>|undefined;
export function browserEngines(){return engines??=fetch("/media-engine/status.json",{cache:"no-store"}).then(async r=>{if(!r.ok)throw Error();const j=await r.json();return {torrent:j.torrent===true,ffmpeg:j.ffmpeg===true};}).catch(()=>({torrent:false,ffmpeg:false}));}
export async function sniffMedia(url:string,signal:AbortSignal):Promise<MediaKind|null>{
 const controller=new AbortController();const stop=()=>controller.abort();signal.addEventListener("abort",stop,{once:true});if(signal.aborted)stop();
 const timer=setTimeout(stop,5000);let reader:ReadableStreamDefaultReader<Uint8Array>|undefined;
 try{
  const r=await fetch(url,{headers:{Range:"bytes=0-2047"},signal:controller.signal,credentials:"same-origin",referrerPolicy:"no-referrer",cache:"no-store"});if(!r.ok)return null;
  const type=r.headers.get("content-type")||"";
  if(/mpegurl/i.test(type))return "hls";
  if(/mp2t|mpegts|x-flv/i.test(type))return "ts";
  if(!r.body)return null;
  reader=r.body.getReader();const buffer=new Uint8Array(1024);let size=0;
  while(size<buffer.length){const {value,done}=await reader.read();if(done)break;const bytes=value.subarray(0,buffer.length-size);buffer.set(bytes,size);size+=bytes.length;}
  if(new TextDecoder().decode(buffer.subarray(0,16)).trimStart().startsWith("#EXTM3U"))return "hls";
  for(const step of [188,192,204])for(let i=0;i<step&&i+step*2<size;i++)if(buffer[i]===0x47&&buffer[i+step]===0x47&&buffer[i+2*step]===0x47)return "ts";
  if(buffer[0]===0x46&&buffer[1]===0x4c&&buffer[2]===0x56)return "ts";
  return "file";
 }catch{return null;}finally{clearTimeout(timer);signal.removeEventListener("abort",stop);controller.abort();if(reader)void reader.cancel().catch(()=>{});}
}
export async function browserCodecReport():Promise<string>{
 const video=document.createElement("video");const configs=[["H.264","avc1.42E01E"],["HEVC","hvc1.1.6.L93.B0"],["AV1","av01.0.04M.08"],["VP9","vp09.00.10.08"]] as const;
 const supported=await Promise.all(configs.map(async([name,codec])=>{
  if(typeof VideoDecoder!=="undefined"){try{if((await VideoDecoder.isConfigSupported({codec,codedWidth:640,codedHeight:360})).supported)return name;}catch{}}
  return video.canPlayType('video/mp4; codecs="'+codec+'"')?name:null;
 }));
 return supported.filter(Boolean).join(", ")||"Não detectados";
}
export async function boundedVideo(url:string,signal:AbortSignal,onProgress:(n:number)=>void):Promise<Uint8Array>{
 const max=48*1024*1024;const res=await fetch(url,{signal,credentials:"same-origin",referrerPolicy:"no-referrer",cache:"no-store"});
 if(!res.ok||!res.body)throw Error("Não foi possível baixar o vídeo para conversão.");
 const length=Number(res.headers.get("content-length")||0);if(length>max){void res.body.cancel();throw Error("Arquivo excede 48 MiB. A conversão local é limitada a vídeos pequenos.");}
 const reader=res.body.getReader();const chunks:Uint8Array[]=[];let n=0;
 try{while(true){const {value,done}=await reader.read();if(done)break;n+=value.length;if(n>max)throw Error("Arquivo excede 48 MiB. Use outra fonte.");chunks.push(value);onProgress(n);}}
 finally{await reader.cancel().catch(()=>{});}
 const bytes=new Uint8Array(n);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
 if(!n)throw Error("Arquivo vazio.");return bytes;
}
