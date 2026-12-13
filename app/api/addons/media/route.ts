import {pinnedRequest,readBounded} from "@/lib/addon-upstream";
import {issueMediaTicket,readMediaTicket} from "@/lib/addon-media-token";
export const runtime="nodejs";export const dynamic="force-dynamic";export const maxDuration=60;
export async function GET(request:Request){
 try{
  const ticket=readMediaTicket(new URL(request.url).searchParams.get("ticket")||"");
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(55000)]);
  const range=request.headers.get("range");
  const {response,url}=await pinnedRequest(ticket.url,{accept:"*/*",...ticket.headers,...(range&&/^bytes=\d*-\d*$/.test(range)?{range}:{})},signal);
  const status=response.statusCode||502;
  if(status!==200&&status!==206){response.destroy();return Response.json({error:"Servidor de vídeo indisponível."},{status:502});}
  const type=String(response.headers["content-type"]||"").toLowerCase();
  if(type.includes("html")||type.includes("json")||type.includes("xml")){response.destroy();return Response.json({error:"Resposta não é mídia."},{status:415});}
  const headers=new Headers({"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox"});
  if(type.includes("mpegurl")||/\.m3u8?$/i.test(url.pathname)||ticket.kind==="hls"){
    const text=(await readBounded(response,2000000)).toString("utf8");
    if(!text.trimStart().startsWith("#EXTM3U"))return Response.json({error:"Playlist inválida."},{status:415});
    const child=(raw:string)=>{const target=new URL(raw,url);if(!["http:","https:"].includes(target.protocol))throw Error();const next=issueMediaTicket({url:target.toString(),headers:target.origin===url.origin?ticket.headers:{},exp:ticket.exp,kind:/\.m3u8?$/i.test(target.pathname)?"hls":"auto"});return "/api/addons/media?ticket="+encodeURIComponent(next);};
    const rewritten=text.split(/\r?\n/).map(line=>{const t=line.trim();if(!t)return line;if(t.startsWith("#"))return line.replace(/URI="([^"]+)"/gi,(_m,v:string)=>'URI="'+child(v)+'"');return child(t);}).join("\n");
    headers.set("Content-Type","application/vnd.apple.mpegurl");return new Response(rewritten,{headers});
  }
  const allowedType=/^(video\/|audio\/|application\/octet-stream|binary\/octet-stream|application\/mp4)/.test(type);
  headers.set("Content-Type",allowedType?type:ticket.kind==="ts"?"video/mp2t":"application/octet-stream");
  for(const name of ["content-length","content-range","accept-ranges"]){const value=response.headers[name];if(typeof value==="string")headers.set(name,value);}
  const iterator=response[Symbol.asyncIterator]();
  let total=0;
  const stream=new ReadableStream<Uint8Array>({async pull(controller){try{const {done,value}=await iterator.next();if(done){controller.close();return;}const b=Buffer.isBuffer(value)?value:Buffer.from(value);total+=b.length;if(total>128*1024*1024){response.destroy();controller.error(Error("Limite de transferência."));return;}controller.enqueue(new Uint8Array(b));}catch(e){controller.error(e);response.destroy();}},cancel(){response.destroy();}});
  return new Response(stream,{status,headers});
 }catch{return Response.json({error:"Fonte indisponível ou autorização expirada."},{status:502});}
}
