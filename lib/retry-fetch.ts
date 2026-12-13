export class RequestError extends Error {
 constructor(message:string,public status=0,public retryAfter=0){super(message);this.name="RequestError";}
}
export function requestMessage(error:unknown,fallback="Não foi possível conectar. Verifique sua conexão e tente novamente."):string{
 if(error instanceof RequestError)return error.message;
 if(error instanceof TypeError||error instanceof DOMException&&error.name==="AbortError"||error instanceof Error&&/failed to fetch|networkerror|load failed|network request failed|fetch failed|timeout|aborted/i.test(error.message))return fallback;
 return error instanceof Error?error.message:fallback;
}
export function wait(ms:number,signal?:AbortSignal):Promise<void>{
 return new Promise((resolve,reject)=>{
  if(signal?.aborted){reject(new DOMException("Cancelado","AbortError"));return;}
  const cancel=()=>{clearTimeout(timer);signal?.removeEventListener("abort",cancel);reject(new DOMException("Cancelado","AbortError"));};
  const timer=setTimeout(()=>{signal?.removeEventListener("abort",cancel);resolve();},ms);
  signal?.addEventListener("abort",cancel,{once:true});
 });
}
export async function fetchJsonRetry<T>(url:string,options:RequestInit={},settings:{attempts?:number;timeout?:number;message?:string}={}):Promise<T>{
 const signal=options.signal||undefined;let last:unknown;const attempts=settings.attempts??3;
 for(let i=0;i<attempts;i++){
  if(signal?.aborted)throw new DOMException("Cancelado","AbortError");
  const controller=new AbortController();const cancel=()=>controller.abort();signal?.addEventListener("abort",cancel,{once:true});
  if(signal?.aborted)cancel();const timer=setTimeout(cancel,settings.timeout??15000);
  try{
   const r=await fetch(url,{...options,signal:controller.signal,cache:options.cache||"no-store"});
   if(!r.ok){const body=await r.json().catch(()=>null);const header=r.headers.get("retry-after");const retryAfter=header?Math.min(5000,Math.max(0,Number(header)*1000||Date.parse(header)-Date.now()||0)):0;throw new RequestError(typeof body?.error==="string"?body.error:settings.message||"Servidor temporariamente indisponível.",r.status,retryAfter);}
   return await r.json() as T;
  }catch(e){
   last=e;if(signal?.aborted)throw e;
   if(e instanceof RequestError&&e.status>=400&&e.status<500&&![408,425,429].includes(e.status))throw e;
  }finally{clearTimeout(timer);signal?.removeEventListener("abort",cancel);}
  if(i<attempts-1)await wait(Math.max(350*2**i,last instanceof RequestError?last.retryAfter:0),signal);
 }
 throw new RequestError(requestMessage(last,settings.message),last instanceof RequestError?last.status:0);
}
