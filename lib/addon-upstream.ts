import "server-only";
import {lookup} from "node:dns/promises";
import {request as httpRequest,type IncomingMessage} from "node:http";
import {request as httpsRequest} from "node:https";
import {isIP} from "node:net";
export type SafeHeaders=Record<string,string>;
export function safeHeaders(value:unknown):SafeHeaders{
 const out:SafeHeaders={};
 if(!value||typeof value!=="object")return out;
 for(const [key,v] of Object.entries(value)){const name=key.toLowerCase();if(["referer","origin","user-agent","accept","accept-language"].includes(name)&&typeof v==="string"&&v.length<=1000&&!/[\r\n\0]/.test(v))out[name]=v;}
 return out;
}
function allowedIPv4(address:string){
 if(isIP(address)!==4)return false;
 const [a,b,c]=address.split(".").map(Number);
 return !(a===0||a===10||a===127||a>=224||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&b===168||a===100&&b>=64&&b<=127||a===198&&(b===18||b===19||b===51)||a===192&&(b===0||b===88)||a===203&&b===0&&c===113);
}
export async function pinnedRequest(raw:string,headers:SafeHeaders,signal:AbortSignal,options:{httpsOnly?:boolean;redirects?:number;method?:"GET"|"HEAD"}={}):Promise<{response:IncomingMessage;url:URL}>{
 if(raw.length>12000)throw Error("Endereço muito longo.");
 let url:URL;try{url=new URL(raw);}catch{throw Error("Endereço inválido.");}
 if(!["http:","https:"].includes(url.protocol)||options.httpsOnly&&url.protocol!=="https:"||url.username||url.password||!url.hostname.includes(".")||isIP(url.hostname)||url.hostname.includes(":")||/\.(local|localhost|internal|test|invalid|home|lan)$/.test(url.hostname))throw Error("Destino não permitido.");
 if(url.port&&!(url.protocol==="https:"&&url.port==="443")&&!(url.protocol==="http:"&&url.port==="80")&&!(url.protocol==="http:"&&url.port==="8080"))throw Error("Porta não permitida.");
 const addresses=await lookup(url.hostname,{all:true,family:4});
 if(!addresses.length||addresses.some(a=>!allowedIPv4(a.address)))throw Error("Destino privado não permitido.");
 const address=addresses[0].address;
 const response=await new Promise<IncomingMessage>((resolve,reject)=>{
   if(signal.aborted){reject(Error("Cancelado."));return;}
   const fn=url.protocol==="https:"?httpsRequest:httpRequest;
   const req=fn(url,{method:options.method||"GET",headers:{...headers,"accept-encoding":"identity"},agent:false,family:4,lookup:(_host,_opts,cb)=>cb(null,address,4),signal},resolve);
   req.setTimeout(12000,()=>req.destroy(Error("Tempo limite.")));
   req.on("error",reject);req.end();
 });
 const status=response.statusCode||502;
 if([301,302,303,307,308].includes(status)&&response.headers.location){
   response.destroy();if((options.redirects??0)>=4)throw Error("Muitos redirecionamentos.");
   const next=new URL(response.headers.location,url);
   return pinnedRequest(next.toString(),next.origin===url.origin?headers:{accept:headers.accept||"*/*",...(headers.range?{range:headers.range}:{})},signal,{...options,redirects:(options.redirects??0)+1});
 }
 return {response,url};
}
export async function readBounded(response:IncomingMessage,max:number):Promise<Buffer>{
 const chunks:Buffer[]=[];let length=0;
 try{for await(const chunk of response){const b=Buffer.isBuffer(chunk)?chunk:Buffer.from(chunk);length+=b.length;if(length>max)throw Error("Resposta excede o limite.");chunks.push(b);}return Buffer.concat(chunks);}
 finally{response.destroy();}
}
