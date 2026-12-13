"use client";
import {useState} from "react";
import {requestMessage} from "@/lib/retry-fetch";
import {Puzzle,RefreshCw,Trash2,ChevronUp,ChevronDown,Link2,PackageCheck,Plus} from "lucide-react";
import {useAddons} from "@/hooks/useAddons";
import {loadManifest,type InstalledAddon} from "@/lib/addons";
import AddonArtwork from "@/components/AddonArtwork";
export default function AddonsPage(){
  const {personal,loading,error,save,reload}=useAddons();
  const [url,setUrl]=useState("");const [busy,setBusy]=useState(false);const [message,setMessage]=useState("");
  const list=personal;
  const change=async(action:()=>Promise<void>)=>{setBusy(true);setMessage("");try{await action();}catch(e){setMessage(requestMessage(e,"Não foi possível concluir. Verifique a conexão."));}finally{setBusy(false);}};
  const install=()=>change(async()=>{const a=await loadManifest(url);if(list.some(x=>x.url===a.url))throw new Error("Este addon já está instalado.");await save([...list,a]);setUrl("");setMessage("Addon instalado.");});
  const reorder=(i:number,d:number)=>change(async()=>{const next=[...list];[next[i],next[i+d]]=[next[i+d],next[i]];await save(next);});
  const update=(i:number,a:InstalledAddon)=>save(list.map((x,n)=>n===i?a:x));
  return <main className="min-h-screen bg-black px-4 pt-24 pb-12"><div className="mx-auto max-w-4xl space-y-6">
    <h1 className="flex items-center gap-3 text-3xl font-bold text-white"><Puzzle className="text-purple-400"/> Addons</h1>
    <p className="text-gray-300">Instale addons compatíveis com o protocolo Stremio/Nuvio para filmes, séries e TV ao vivo. Seus addons são particulares.</p>
    <form onSubmit={e=>{e.preventDefault();void install();}} className="space-y-3 rounded-xl border border-purple-500/30 p-4">
      <label htmlFor="manifest" className="flex items-center gap-2 font-semibold"><Link2 className="h-5 w-5 text-purple-400" aria-hidden="true"/> URL do Addon</label>
      <div className="flex flex-col gap-2 sm:flex-row"><input id="manifest" type="text" autoComplete="off" spellCheck={false} value={url} onChange={e=>setUrl(e.target.value)} placeholder="https://addon.example/manifest.json" className="min-w-0 flex-1 rounded-lg border border-white/20 bg-black p-3" required/><button disabled={busy||loading||Boolean(error)} className="flex items-center justify-center gap-2 rounded-lg bg-purple-600 px-5 py-3 disabled:opacity-50"><Plus className="h-5 w-5" aria-hidden="true"/> Instalar</button></div>
      <p className="text-xs text-gray-400">Use apenas addons confiáveis. O servidor do addon recebe os identificadores dos conteúdos consultados. Para sincronizar seus addons entre dispositivos, entre na sua conta.</p>
    </form>
    {(message||error)&&<p role="status" className="text-sm text-purple-300">{message||error} {error&&<button onClick={()=>void reload()} className="underline">Tentar novamente</button>}</p>}
    <h2 className="flex items-center gap-2 text-xl font-semibold"><PackageCheck className="h-5 w-5 text-purple-400" aria-hidden="true"/> Instalados</h2>
    {loading?<p>Carregando...</p>:list.length===0?<p className="text-gray-400">Nenhum addon instalado.</p>:list.map((a,i)=><div key={a.url} className="flex flex-col gap-3 rounded-xl border border-white/10 bg-white/5 p-4 sm:flex-row sm:items-center">
      <div className="flex min-w-0 flex-1 items-center gap-4"><AddonArtwork addon={a}/><div className="min-w-0 flex-1"><h3 className="break-words font-semibold">{a.manifest.name} <span className="text-xs text-gray-400">v{a.manifest.version}</span></h3><p className="break-words text-sm text-gray-400">{a.manifest.description}</p><p className="text-xs text-purple-300">{a.manifest.resources.map(r=>typeof r==="string"?r:r.name).join(" · ")}</p></div></div>
      <div className="flex flex-wrap items-center gap-3"><label className="flex items-center gap-2"><input type="checkbox" checked={a.enabled} disabled={busy||Boolean(error)} onChange={e=>void change(()=>update(i,{...a,enabled:e.target.checked}))}/> Ativo</label>
      <button aria-label="Subir" disabled={busy||i===0} onClick={()=>void reorder(i,-1)}><ChevronUp/></button><button aria-label="Descer" disabled={busy||i===list.length-1} onClick={()=>void reorder(i,1)}><ChevronDown/></button>
      <button aria-label="Atualizar addon" disabled={busy} onClick={()=>void change(async()=>{const next=await loadManifest(a.url);await update(i,{...next,enabled:a.enabled});})}><RefreshCw size={18}/></button>
      <button aria-label="Remover addon" disabled={busy} onClick={()=>void change(()=>save(list.filter((_,n)=>n!==i)))}><Trash2 size={18}/></button></div></div>)}
  </div></main>;
}
