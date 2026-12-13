import WebTorrent from "./webtorrent.min.js";
const video=document.querySelector("video");
let client,server,torrent,timer,stopped=false,started=false,ready=false,last=Date.now();
const notify=(type,message)=>parent.postMessage({totalflixTorrent:true,type,message},location.origin);
function cleanup(){
 stopped=true;clearInterval(timer);
 try{video.pause();video.removeAttribute("src");video.load();}catch{}
 try{server?.close();}catch{}try{client?.destroy();}catch{}
 client=server=torrent=undefined;
}
function fail(message){if(stopped)return;cleanup();notify("error",message);}
window.addEventListener("pagehide",cleanup);
window.addEventListener("message",async event=>{
 if(event.origin!==location.origin||event.source!==parent||!event.data?.totalflixTorrent)return;
 const data=event.data;
 if(data.type==="stop"){cleanup();return;}
 if(data.type!=="start"||started)return;
 started=true;last=Date.now();
 try{
  const magnet=String(data.magnet||"");if(!magnet.startsWith("magnet:?")||magnet.length>15000)throw Error("Magnet inválido.");
  if(!navigator.serviceWorker.controller)throw Error("Worker P2P não controla a página isolada.");
  const registration=await navigator.serviceWorker.getRegistration(location.href);if(!registration?.active)throw Error("Worker P2P indisponível.");
  if(stopped)return;
  client=new WebTorrent({maxConns:20,dht:false,lsd:false,webSeeds:false,uploadLimit:128*1024});
  client.on("error",()=>fail("Falha na conexão P2P."));
  server=client.createServer({controller:registration,origin:false});
  torrent=client.add(magnet,{destroyStoreOnDestroy:true,storeCacheSlots:20},t=>{
   if(stopped)return;
   const valid=f=>/\.(mp4|m4v|webm|mkv|mov|avi|ts|m2ts)$/i.test(f.name);
   const file=Number.isInteger(data.fileIdx)&&data.fileIdx>=0?t.files[data.fileIdx]:t.files.filter(valid).sort((a,b)=>b.length-a.length)[0];
   if(!file||!valid(file)){fail("Nenhum arquivo de vídeo compatível foi encontrado.");return;}
   try{if(t.pieces.length)t.deselect(0,t.pieces.length-1,0);file.streamTo(video);ready=true;last=Date.now();void video.play().catch(()=>{});}catch{fail("Não foi possível abrir o vídeo P2P.");}
  });
  torrent.on("error",()=>fail("Torrent indisponível."));
  timer=setInterval(()=>{
   if(stopped)return;
   if(torrent?.downloadSpeed>0||video.readyState>=2)last=Date.now();
   if(Date.now()-last>40000){fail(ready?"O torrent não forneceu dados suficientes.":"Nenhum peer WebRTC respondeu. Torrents TCP/UDP não funcionam diretamente no navegador.");return;}
   if(torrent)notify("status",torrent.numPeers+" peers · "+(torrent.downloadSpeed/1024).toFixed(0)+" KiB/s");
  },1000);
 }catch(e){fail(e.message||"Não foi possível iniciar P2P.");}
});
video.addEventListener("error",()=>{if(!stopped&&started)fail("O arquivo P2P usa um formato ou codec incompatível com o navegador.");});
video.addEventListener("ended",()=>notify("ended",""));
notify("ready","");
