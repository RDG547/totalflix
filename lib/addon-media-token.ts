import "server-only";
import {createHash,createCipheriv,createDecipheriv,randomBytes} from "node:crypto";
import type {SafeHeaders} from "@/lib/addon-upstream";
type Ticket={url:string;headers:SafeHeaders;exp:number;kind:string};
function key(){const secret=process.env.LINK_GATE_SIGNING_SECRET||process.env.SOFTURL_API_TOKEN||process.env.SHORTXLINKS_API_TOKEN;if(!secret||secret.length<24)throw Error("Proxy não configurado.");return createHash("sha256").update("totalflix-media-v1:"+secret).digest();}
export function issueMediaTicket(data:Ticket){const iv=randomBytes(12);const cipher=createCipheriv("aes-256-gcm",key(),iv);return Buffer.concat([iv,cipher.update(JSON.stringify(data)),cipher.final(),cipher.getAuthTag()]).toString("base64url");}
export function readMediaTicket(value:string):Ticket{if(value.length>25000)throw Error();const b=Buffer.from(value,"base64url");const decipher=createDecipheriv("aes-256-gcm",key(),b.subarray(0,12));decipher.setAuthTag(b.subarray(-16));const t=JSON.parse(Buffer.concat([decipher.update(b.subarray(12,-16)),decipher.final()]).toString("utf8")) as Ticket;if(!t.url||t.exp<Date.now())throw Error("Autorização expirada.");return t;}
