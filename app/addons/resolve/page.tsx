"use client";
import {useEffect,useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
export default function ResolveAddon(){
 const router=useRouter(); const [message,setMessage]=useState("Localizando conteúdo...");
 useEffect(()=>{const params=new URLSearchParams(window.location.search);const id=params.get("id")||"";const type=params.get("type")==="series"?"tv":"movie";const controller=new AbortController();if(!/^tt\d+$/.test(id)){setMessage("ID não compatível.");return;}
 const key=process.env.NEXT_PUBLIC_TMDB_API_KEY||"";
 void fetch("https://api.themoviedb.org/3/find/"+id+"?"+new URLSearchParams({api_key:key,external_source:"imdb_id"}),{signal:controller.signal}).then(r=>{if(!r.ok)throw Error();return r.json();}).then(data=>{const match=(type==="tv"?data.tv_results:data.movie_results)?.[0];if(match?.id)router.replace("/details/"+type+"/"+match.id);else setMessage("Conteúdo não encontrado no TMDB.");}).catch(()=>{if(!controller.signal.aborted)setMessage("Não foi possível localizar o conteúdo.");});return()=>controller.abort();},[router]);
 return <main className="min-h-screen pt-24 text-center"><p>{message}</p><Link className="text-purple-400" href="/addons">Voltar aos addons</Link></main>;
}
