"use client";
import {useState} from "react";
import {Puzzle,RefreshCw,Trash2,ChevronUp,ChevronDown} from "lucide-react";
import {useAddons} from "@/hooks/useAddons";
import {loadManifest,type InstalledAddon} from "@/lib/addons";
import AddonCatalogs from "@/components/AddonCatalogs";
export default function AddonsPage(){
  const {personal,global,loading,error,save,reload,isAdmin}=useAddons();
  const [scope,setScope]=useState<"personal"|"global">("personal");
  const [url,setUrl]=useState("");const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
  const list=scope==="global"?global:personal;
  const change=async(action:()=>Promise<void>)=>{setBusy(true);setMessage("");try{await action();}catch(e){setMessage(e instanceof Error?e.message:"Não foi possível concluir.");}finally{setBusy(false);}};
  const install=()=>change(async()=>{const a=await loadManifest(url);if(list.some(x=>x.url===a.url))throw new Error("Este addon já está instalado.");await save([...list,a],scope);setUrl("");setMessage("Addon instalado.");});
  const reorder=(i:number,d:number)=>change(async()=>{const next=[...list];[next[i],next[i+d]]=[next[i+d],next[i]];await save(next,scope);});
  const update=(i:number,a:InstalledAddon)=>save(list.map((x,n)=>n===i?a:x),scope);
  return <main className="min-h-screen bg-black px-4 pt-24 pb-12"><div className="mx-auto max-w-4xl space-y-6">
    <h1 className="flex items-center gap-3 text-3xl font-bold text-white"><Puzzle className="text-purple-400"/> Addons</h1>
    <p className="text-gray-300">Instale addons compatíveis com o protocolo Stremio/Nuvio e use fontes autorizadas no TotalFlix.</p>
    {isAdmin&&<div className="flex gap-2">{(["personal","global"] as const).map(s=><button key={s} onClick={()=>setScope(s)} disabled={busy} className={"rounded-lg px-4 py-2 "+(scope===s?"bg-purple-600":"bg-white/10")}>{s==="personal"?"Meus addons":"Addons globais"}</button>)}</div>}
    <form onSubmit={e=>{e.preventDefault();void install();}} className="space-y-3 rounded-xl border border-purple-500/30 p-4">
      <label htmlFor="manifest" className="block font-semibold">URL do manifesto</label>
      <div className="flex flex-col gap-2 sm:flex-row"><input id="manifest" type="text" autoComplete="off" spellCheck={false} value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://addon.example/manifest.json" className="min-w-0 flex-1 rounded-lg border border-white/20 bg-black p-3" required/><button disabled={busy||loading} className="rounded-lg bg-purple-600 px-5 py-3 disabled:opacity-50">Instalar</button></div>
      <p className="text-xs text-gray-400">Use apenas addons confiáveis. O servidor do addon recebe os identificadores dos conteúdos consultados. {scope==="global"?"URLs globais são públicas: não inclua tokens ou chaves pessoais.":"Para sincronizar entre dispositivos, entre na sua conta."}</p>
    </form>
    {(message||error)&&<p role="status" className="text-sm text-purple-300">{message||error} {error&&<button onClick={()=>void reload()} className="underline">Tentar novamente</button>}</p>}
    <h2 className="text-xl font-semibold">{scope==="global"?"Globais":"Instalados"}</h2>
    {loading?<p>Carregando...</p>:list.length===0?<p className="text-gray-400">Nenhum addon instalado.</p>:list.map((a,i)=><div key={a.url} className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/5 p-4 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1"><h3 className="break-words font-semibold">{a.manifest.name} <span className="text-xs text-gray-400">v{a.manifest.version}</span></h3><p className="break-words text-sm text-gray-400">{a.manifest.description}</p><p className="text-xs text-purple-300">{a.manifest.resources.map(r=>typeof r==="string"?r:r.name).join(" · ")}</p></div>
      <div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2"><input type="checkbox" checked={a.enabled} disabled={busy} onChange={e=>void change(()=>update(i,{...a,enabled:e.target.checked}))}/> Ativo</label>
      <button aria-label="Subir" disabled={busy||i===0} onClick={()=>void reorder(i,-1)}><ChevronUp/></button><button aria-label="Descer" disabled={busy||i===list.length-1} onClick={()=>void reorder(i,1)}><ChevronDown/></button>
      <button aria-label="Atualizar addon" disabled={busy} onClick={()=>void change(async()=>{const next=await loadManifest(a.url);await update(i,{...next,enabled:a.enabled});})}><RefreshCw size={18}/></button>
      <button aria-label="Remover addon" disabled={busy} onClick={()=>void change(()=>save(list.filter((_,n)=>n!==i),scope))}><Trash2 size={18}/></button></div></div>)}
    {scope==="personal"&&global.length>0&&<p className="text-sm text-gray-400">Addons globais ativos: {global.filter(a=>a.enabled).map(a=>a.manifest.name).join(", ")||"nenhum"}</p>}
    <AddonCatalogs/>
  </div></main>;
}
