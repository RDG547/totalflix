import {RequestError,requestMessage,wait} from "@/lib/retry-fetch";
export type Resource = { name: string; types?: string[]; idPrefixes?: string[] };
export type Manifest = { id: string; name: string; version: string; description?: string; logo?: string; background?: string; types: string[]; resources: (string | Resource)[]; idPrefixes?: string[]; catalogs?: { type: string; id: string; name?: string; extra?: {name:string;isRequired?:boolean}[] }[]; behaviorHints?: { configurationRequired?: boolean; configurable?: boolean } };
export type InstalledAddon = { url: string; manifest: Manifest; enabled: boolean };
export type Stream = { name?: string; title?: string; description?: string; url?: string; infoHash?: string; fileIdx?: number; sources?: string[]; externalUrl?: string; behaviorHints?: { notWebReady?: boolean; proxyHeaders?: unknown; videoSize?: number }; addon: string };
export type Subtitle = { id?: string; lang?: string; url: string };
export type CatalogItem = { id: string; name: string; type?: string; poster?: string; description?: string };
export type AddonVideoItem={id:string;title?:string;season?:number;episode?:number;released?:string};
export const liveTypes = ["tv","channel","live","live_tv","livetv","live-tv","iptv"];
export function catalogCategory(type:string):"movie"|"series"|"tv"|null {return type==="movie"?"movie":type==="series"?"series":liveTypes.includes(type)?"tv":null;}
export async function addonKey(url:string):Promise<string>{const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(url));return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");}
export function publicHttps(value: string): URL {
  const url = new URL(value.replace(/^stremio:\/\//i, "https://"));
  const host = url.hostname.toLowerCase();
  if (url.protocol !== "https:" || url.username || url.password || url.port || !host.includes(".") || /^[\d.]+$/.test(host) || host.includes(":") || /\.(local|localhost|internal|test|invalid|home|lan)$/.test(host)) throw new Error("Informe um endereço HTTPS público.");
  return url;
}
export function manifestUrl(value: string): string {
  const url = publicHttps(value.trim());
  if (!url.pathname.endsWith("/manifest.json")) throw new Error("O endereço deve terminar em /manifest.json.");
  url.hash = "";
  return url.toString();
}
export function parseManifest(value: unknown): Manifest {
  const m = value as Manifest;
  if (!m || typeof m.id !== "string" || typeof m.name !== "string" || typeof m.version !== "string" || !Array.isArray(m.types) || !m.types.every(x=>typeof x==="string") || !Array.isArray(m.resources) || !m.resources.every(x=>typeof x==="string" || (x && typeof x.name==="string" && (!x.types || Array.isArray(x.types)) && (!x.idPrefixes || Array.isArray(x.idPrefixes))))) throw new Error("Manifesto inválido ou incompatível.");
  if (m.idPrefixes && !Array.isArray(m.idPrefixes)) throw new Error("Manifesto inválido.");
  if (m.catalogs && (!Array.isArray(m.catalogs) || !m.catalogs.every(c=>c && typeof c.type==="string" && typeof c.id==="string" && (!c.extra || Array.isArray(c.extra))))) throw new Error("Catálogo inválido.");
  const strings=(x:unknown):string[]|undefined=>Array.isArray(x)?x.filter((v):v is string=>typeof v==="string").slice(0,100):undefined;
  const clean:Manifest={id:m.id.slice(0,250),name:m.name.slice(0,250),version:m.version.slice(0,80),types:strings(m.types)??[],resources:m.resources.slice(0,100).map(r=>typeof r==="string"?r:{name:r.name,...(r.types?{types:strings(r.types)??[]}:{}),...(r.idPrefixes?{idPrefixes:strings(r.idPrefixes)??[]}: {})})};
  if(typeof m.description==="string")clean.description=m.description.slice(0,2000);
  for(const key of ["logo","background"] as const){if(typeof m[key]==="string"&&m[key]!.length<3000){try{clean[key]=publicHttps(m[key]!).toString();}catch{}}}
  if(m.idPrefixes)clean.idPrefixes=strings(m.idPrefixes)??[];
  if(m.catalogs)clean.catalogs=m.catalogs.slice(0,100).map(c=>({type:c.type,id:c.id,...(typeof c.name==="string"?{name:c.name.slice(0,250)}:{}),...(c.extra?{extra:c.extra.filter(e=>e&&typeof e.name==="string").map(e=>({name:e.name,isRequired:e.isRequired===true}))}: {})}));
  if(m.behaviorHints)clean.behaviorHints={configurationRequired:m.behaviorHints.configurationRequired===true,configurable:m.behaviorHints.configurable===true};
  return clean;
}
export function parseInstalled(value: unknown): InstalledAddon[] {
  if (!Array.isArray(value) || value.length > 30) throw new Error("Limite de 30 addons.");
  if (JSON.stringify(value).length > 500000) throw new Error("Lista de addons muito grande.");
  const seen = new Set<string>();
  return value.map(a=>{
    const url = manifestUrl(String(a.url || ""));
    if (seen.has(url)) throw new Error("Addon duplicado.");
    seen.add(url);
    const manifest = parseManifest(a.manifest);
    if (JSON.stringify(manifest).length > 40000) throw new Error("Manifesto muito grande.");
    return {url, manifest, enabled: a.enabled === true};
  });
}
async function readJsonOnce<T>(url: string, signal?: AbortSignal, proxied=false): Promise<T> {
  publicHttps(url);
  const controller = new AbortController();
  const cancel = () => controller.abort();
  signal?.addEventListener("abort", cancel, {once:true});
  if(signal?.aborted) cancel();
  const timer = setTimeout(cancel, proxied?24000:12000);
  try {
    const res = await fetch(proxied?"/api/addons/json":url,{signal:controller.signal,credentials:proxied?"same-origin":"omit",referrerPolicy:"no-referrer",redirect:proxied?"error":"follow",cache:"no-store",...(proxied?{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({url})}:{})});
    if(!res.ok || !res.body) throw new RequestError(res.status===429?"O addon está ocupado.":"O addon não respondeu.",res.status);
    const reader=res.body.getReader(); const decoder=new TextDecoder(); let size=0, body="";
    try { while(true){const {done,value}=await reader.read(); if(done) break; size+=value.byteLength; if(size>2_000_000) throw new Error("Resposta muito grande."); body+=decoder.decode(value,{stream:true});} body+=decoder.decode(); }
    finally { await reader.cancel().catch(()=>{}); reader.releaseLock(); }
    return JSON.parse(body) as T;
  } finally {clearTimeout(timer);signal?.removeEventListener("abort",cancel);}
}
const proxyPreference=new Map<string,number>();
export async function readJson<T>(url:string,signal?:AbortSignal):Promise<T>{
  const origin=publicHttps(url).origin;
  const browser=typeof window!=="undefined";
  const prefer=browser&&(proxyPreference.get(origin)||0)>Date.now();
  let last:unknown;
  const modes=browser?(prefer?[true,false,true]:[false,true,false,true]):[false,false,false];
  for(let attempt=0;attempt<modes.length;attempt++){
    if(signal?.aborted)throw new DOMException("Cancelado","AbortError");
    const proxied=modes[attempt];
    try{
      const data=await readJsonOnce<T>(url,signal,proxied);
      if(browser){if(proxyPreference.size>=100)proxyPreference.clear();if(proxied)proxyPreference.set(origin,Date.now()+300000);else proxyPreference.delete(origin);}
      return data;
    }catch(e){last=e;if(signal?.aborted)throw e;}
    if(attempt<modes.length-1)await wait(350*2**attempt,signal);
  }
  throw new Error(requestMessage(last,"Não foi possível conectar ao addon. Verifique sua conexão ou a disponibilidade do servidor."));
}
export async function loadManifest(input: string): Promise<InstalledAddon> {
  const url=manifestUrl(input); const manifest=parseManifest(await readJson(url));
  if(manifest.behaviorHints?.configurationRequired) throw new Error("Configure o addon no site de origem e copie o manifesto personalizado.");
  return {url,manifest,enabled:true};
}
export function supports(a: InstalledAddon, resource: string, type: string, id: string): boolean {
  if(!a.enabled) return false;
  return a.manifest.resources.some(r=>{
    const obj:Resource=typeof r==="string"?{name:r}:r;
    const types=obj.types??a.manifest.types; const prefixes=obj.idPrefixes??a.manifest.idPrefixes;
    return obj.name===resource && types.includes(type) && (!prefixes?.length || prefixes.some(p=>typeof p==="string"&&id.startsWith(p)));
  });
}
export function endpoint(a: InstalledAddon, resource: string, type: string, id: string): string {
  const url=new URL(a.url);
  url.pathname=url.pathname.slice(0,-"manifest.json".length)+[resource,type,id].map(encodeURIComponent).join("/")+".json";
  return url.toString();
}
export function mediaUrl(value:string):URL{
 const url=new URL(value);
 if(!["http:","https:"].includes(url.protocol)||url.username||url.password||!url.hostname.includes(".")||/^[\d.]+$/.test(url.hostname)||url.hostname.includes(":")||/\.(local|localhost|internal|test|invalid|home|lan)$/.test(url.hostname))throw Error("Endereço de mídia inválido.");
 return url;
}
export function streamKind(s: Stream): "hls"|"ts"|"file"|"unsupported" {
  if (typeof s.url !== "string") return "unsupported";
  try {mediaUrl(s.url);} catch {return "unsupported";}
  if(/(?:\.m3u8?|[?&](?:format|type|output)=(?:m3u8|hls))(?=$|[?#&])/i.test(s.url)) return "hls";
  if(/(?:\.(?:ts|m2ts|mts|flv)|[?&](?:format|type|output)=(?:ts|mpegts))(?=$|[?#&])/i.test(s.url)) return "ts";
  return "file";
}
export function streamNeedsProxy(s:Stream):boolean{
 return Boolean(s.behaviorHints?.proxyHeaders||s.behaviorHints?.notWebReady||s.url?.startsWith("http:"));
}
export function streamLabel(s:Stream):string{
 const k=streamKind(s);
 if(k!=="unsupported")return k.toUpperCase()+(streamNeedsProxy(s)?" · Compatibilidade":"");
 if(typeof s.externalUrl==="string"){try{publicHttps(s.externalUrl);return "Player externo";}catch{}}
 if(torrentMagnet(s))return "P2P · WebTorrent (experimental)";
 return "Fonte não compatível";
}
export function externalStreamUrl(s:Stream):string|null{
 try{return typeof s.externalUrl==="string"?publicHttps(s.externalUrl).toString():null;}catch{return null;}
}
export function torrentMagnet(s:Stream):string|null{
 let hash=typeof s.infoHash==="string"?s.infoHash:"";
 let trackers:string[]=[];
 if(typeof s.url==="string"&&s.url.startsWith("magnet:")){try{const params=new URL(s.url).searchParams;hash=params.get("xt")?.replace(/^urn:btih:/i,"")||hash;trackers=params.getAll("tr");}catch{}}
 if(!/^(?:[a-f0-9]{40}|[a-z2-7]{32})$/i.test(hash))return null;
 if(Array.isArray(s.sources))trackers.push(...s.sources.filter(x=>typeof x==="string"&&x.startsWith("tracker:")).map(x=>x.slice(8)));
 const out=new URLSearchParams({xt:"urn:btih:"+hash});
 for(const raw of Array.from(new Set(trackers)).slice(0,12)){try{const u=new URL(raw);if(u.protocol==="wss:"&&!u.username&&!u.password&&u.hostname.includes(".")&&!/^[\d.]+$/.test(u.hostname)&&!/\.(local|localhost|internal|test|home|lan)$/.test(u.hostname))out.append("tr",u.toString());}catch{}}
 return "magnet:?"+out.toString();
}
export function canSelectStream(s:Stream):boolean{return streamKind(s)!=="unsupported"||Boolean(externalStreamUrl(s)||torrentMagnet(s));}
export async function queryStreams(addons: InstalledAddon[], type:string, ids:string[], signal:AbortSignal):Promise<Stream[]> {
  const calls=addons.flatMap(a=>{
    const matching=ids.filter(i=>supports(a,"stream",type,i));
    if(!matching.length)return [];
    return [(async()=>{let responded=false;let failure:unknown;for(const id of matching){try{const r=await readJson<{streams?:Stream[]}>(endpoint(a,"stream",type,id),signal);responded=true;const streams=(Array.isArray(r.streams)?r.streams:[]).slice(0,100).filter(s=>s&&typeof s==="object").map(s=>({...s,addon:a.manifest.name}));if(streams.length)return streams;}catch(e){failure=e;if(signal.aborted)throw e;}}if(!responded)throw failure;return [];})()];
  });
  const settled=await Promise.allSettled(calls);
  if(calls.length && settled.every(r=>r.status==="rejected")) throw new Error("Os servidores dos addons não responderam após novas tentativas. Tente novamente em instantes.");
  const seen=new Set<string>();
  return settled.flatMap(r=>r.status==="fulfilled"?r.value:[]).filter(s=>{const key=s.url||(s.infoHash?s.infoHash+":"+(s.fileIdx??""):s.externalUrl);if(typeof key!=="string"||seen.has(key))return false;seen.add(key);return true;}).sort((a,b)=>{
    const score=(s:Stream)=>{const t=String(s.name||"")+" "+String(s.title||"")+" "+String(s.description||"");return (/\b(pt-br|dublado|dual|portugu[eê]s)\b/i.test(t)?100:0)+(/4k|2160p/i.test(t)?4:/1080p/i.test(t)?3:/720p/i.test(t)?2:1)+(streamKind(s)!=="unsupported"?1000:0);};return score(b)-score(a);
  });
}
