"use client";
import {useState,useRef,useEffect} from "react";
import {useAuth} from "@/contexts/AuthContext";
import {getStoredGateGrant} from "@/lib/linkGate";
export default function DebridSource({contentKey,initialLink,onReady,onClose}:{contentKey:string;initialLink?:string;onReady:(url:string)=>void;onClose:()=>void}){
 const {user}=useAuth();const [link,setLink]=useState(initialLink||"");const [token,setToken]=useState("");const [message,setMessage]=useState("");const [busy,setBusy]=useState(false);const current=useRef<AbortController|null>(null);
 useEffect(()=>()=>current.current?.abort(),[]);
 async function resolve(){const controller=new AbortController();current.current=controller;setBusy(true);setMessage("");try{
 const headers:Record<string,string>={"Content-Type":"application/json"};if(user)headers.Authorization="Bearer "+await user.getIdToken();
 const response=await fetch("/api/addons/debrid",{method:"POST",headers,signal:controller.signal,body:JSON.stringify({contentKey,grant:getStoredGateGrant(contentKey),token,link})});const result=await response.json();if(!response.ok||typeof result.url!=="string")throw Error(result.error||"Falha ao resolver link.");
 if(!controller.signal.aborted){setToken("");onReady(result.url);}
 }catch(e){if(!controller.signal.aborted)setMessage(e instanceof Error?e.message:"Erro.");}finally{if(!controller.signal.aborted)setBusy(false);}}
 return <form onSubmit={e=>{e.preventDefault();void resolve();}} className="mx-auto flex h-full max-w-lg flex-col justify-center gap-3 overflow-auto p-4"><h3 className="font-semibold">Real-Debrid (opcional)</h3><p className="text-xs text-gray-400">Requer sua própria conta e link de hospedagem autorizado. O token é utilizado nesta solicitação e não é salvo pelo TotalFlix. Não adiciona torrents à conta.</p><input required type="password" autoComplete="off" value={token} onChange={e=>setToken(e.target.value)} placeholder="Token da sua conta" className="rounded-xl border border-purple-500/30 bg-black p-3"/><input required type="url" value={link} onChange={e=>setLink(e.target.value)} placeholder="URL autorizada do arquivo" className="rounded-xl border border-purple-500/30 bg-black p-3"/>{message&&<p role="alert" className="text-sm">{message}</p>}<div className="flex gap-2"><button disabled={busy} className="flex-1 rounded-xl bg-purple-600 p-3 disabled:opacity-50">{busy?"Resolvendo...":"Obter fonte"}</button><button type="button" onClick={onClose} className="rounded-xl border border-purple-500/30 px-4">Cancelar</button></div></form>;
}
