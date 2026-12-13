import {pinnedRequest,readBounded} from "@/lib/addon-upstream";
export const runtime="nodejs";export const dynamic="force-dynamic";export const maxDuration=30;
const counts=new Map<string,{n:number;until:number}>();
export async function POST(request:Request){
 if(request.headers.get("origin")!==new URL(request.url).origin)return Response.json({error:"Origem inválida."},{status:403});
 const ip=(request.headers.get("x-vercel-forwarded-for")||request.headers.get("x-forwarded-for")||"unknown").split(",")[0];
 const now=Date.now();if(counts.size>1000)for(const [k,v] of counts)if(v.until<now)counts.delete(k);
 if(counts.size>2000)return Response.json({error:"Limite temporário."},{status:429});
 const record=counts.get(ip);if(record&&record.until>now&&record.n>=90)return Response.json({error:"Limite temporário."},{status:429});
 counts.set(ip,record&&record.until>now?{n:record.n+1,until:record.until}:{n:1,until:now+60000});
 try{
  const raw=await request.text();if(raw.length>14000)throw Error();
  const url=new URL(String(JSON.parse(raw).url||""));
  if(!/(?:\/manifest\.json|\/(?:stream|meta|catalog|subtitles)\/[^/]+\/[^/]+\.json)$/i.test(url.pathname))throw Error();
  const signal=AbortSignal.any([request.signal,AbortSignal.timeout(19000)]);
  const {response}=await pinnedRequest(url.toString(),{accept:"application/json","user-agent":"TotalFlix/1.0"},signal,{httpsOnly:true});
  if(response.statusCode!==200){response.destroy();return Response.json({error:"Addon indisponível."},{status:502});}
  const data=JSON.parse((await readBounded(response,2000000)).toString("utf8"));
  return Response.json(data,{headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
 }catch{return Response.json({error:"Não foi possível consultar o addon."},{status:502});}
}
