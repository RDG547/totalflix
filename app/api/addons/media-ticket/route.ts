import {authenticateUserRequest} from "@/lib/admin-server";
import {getGateSubject} from "@/lib/gate-subject";
import {verifyGateToken} from "@/lib/gate-token";
import {safeHeaders} from "@/lib/addon-upstream";
import {issueMediaTicket} from "@/lib/addon-media-token";
import {mediaUrl} from "@/lib/addons";
export const runtime="nodejs";export const dynamic="force-dynamic";
export async function POST(request:Request){
 if(request.headers.get("origin")!==new URL(request.url).origin)return Response.json({error:"Origem inválida."},{status:403});
 try{
  const raw=await request.text();if(raw.length>25000)throw Error();
  const body=JSON.parse(raw);const contentKey=String(body.contentKey||"");
  if(!contentKey||contentKey.length>200)throw Error();
  let allowed=false;
  if(request.headers.has("authorization"))try{allowed=(await authenticateUserRequest(request)).vip;}catch{}
  if(!allowed&&typeof body.grant==="string"){try{const grant=verifyGateToken(body.grant,"access");const subject=await getGateSubject(request);allowed=grant.subject===subject.subject&&(grant.scope==="site"||grant.key===contentKey);}catch{}}
  if(!allowed)return Response.json({error:"Libere o acesso ao conteúdo primeiro."},{status:403});
  const url=mediaUrl(String(body.url||""));
  const kind=["ts","hls","file","auto"].includes(body.kind)?body.kind:"file";
  const headers=safeHeaders(body.headers);
  const token=issueMediaTicket({url:url.toString(),kind,headers,exp:Date.now()+30*60*1000});
  return Response.json({url:"/api/addons/media?ticket="+encodeURIComponent(token)},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return Response.json({error:"Não foi possível preparar a fonte."},{status:400});}
}
