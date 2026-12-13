import {authenticateUserRequest} from "@/lib/admin-server";
import {getGateSubject} from "@/lib/gate-subject";
import {verifyGateToken} from "@/lib/gate-token";
import {mediaUrl} from "@/lib/addons";
export const runtime="nodejs";export const dynamic="force-dynamic";export const maxDuration=20;
export async function POST(request:Request){
 if(request.headers.get("origin")!==new URL(request.url).origin)return Response.json({error:"Origem inválida."},{status:403});
 try{
  const raw=await request.text();if(raw.length>16000)throw Error();
  const b=JSON.parse(raw);const contentKey=String(b.contentKey||"");
  let allowed=false;if(request.headers.has("authorization"))try{allowed=(await authenticateUserRequest(request)).vip;}catch{}
  if(!allowed&&typeof b.grant==="string"){try{const grant=verifyGateToken(b.grant,"access");const subject=await getGateSubject(request);allowed=grant.subject===subject.subject&&(grant.scope==="site"||grant.key===contentKey);}catch{}}
  if(!allowed)return Response.json({error:"Libere o acesso ao conteúdo primeiro."},{status:403});
  const token=String(b.token||"");if(!/^[A-Za-z0-9_-]{20,256}$/.test(token))return Response.json({error:"Token inválido."},{status:400});
  const link=mediaUrl(String(b.link||"")).toString();
  const response=await fetch("https://api.real-debrid.com/rest/1.0/unrestrict/link",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({link}),signal:AbortSignal.timeout(15000),cache:"no-store",redirect:"error"});
  if(!response.ok)return Response.json({error:"O Real-Debrid recusou a solicitação. Verifique sua conta e o link autorizado."},{status:502});
  const data=await response.json();const url=mediaUrl(String(data.download||""));if(url.protocol!=="https:")throw Error();
  return Response.json({url:url.toString()},{headers:{"Cache-Control":"private, no-store"}});
 }catch{return Response.json({error:"Não foi possível obter o link Debrid."},{status:400});}
}
