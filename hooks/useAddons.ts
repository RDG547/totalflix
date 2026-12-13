"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {useAuth} from "@/contexts/AuthContext";
import {parseInstalled,type InstalledAddon} from "@/lib/addons";
const key="totalflix.guest.addons.v1";
export function useAddons(){
  const {user,loading:authLoading}=useAuth();
  const owner=user?.uid||"guest";
  const [state,setState]=useState<{owner:string;personal:InstalledAddon[]}>({owner:"",personal:[]});
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const revision=useRef(0);
  const reload=useCallback(async()=>{
    const current=++revision.current;
    if(authLoading)return;
    setLoading(true);setError("");
    try{
      let personal:InstalledAddon[];
      if(!user){personal=parseInstalled(JSON.parse(localStorage.getItem(key)||"[]"));}
      else{
        const res=await fetch("/api/addons",{headers:{Authorization:"Bearer "+await user.getIdToken()},cache:"no-store"});
        if(!res.ok)throw new Error("Não foi possível sincronizar os addons.");
        personal=parseInstalled((await res.json()).personal);
      }
      if(current===revision.current)setState({owner,personal});
    }catch(e){if(current===revision.current)setError(e instanceof Error?e.message:"Erro ao carregar addons.");}
    finally{if(current===revision.current)setLoading(false);}
  },[user,authLoading,owner]);
  useEffect(()=>{void reload();const refresh=()=>void reload();const storage=(e:StorageEvent)=>{if(e.key===key&&!user)refresh();};window.addEventListener("totalflix-addons-changed",refresh);window.addEventListener("storage",storage);return()=>{revision.current++;window.removeEventListener("totalflix-addons-changed",refresh);window.removeEventListener("storage",storage);};},[reload,user]);
  const save=async(next:InstalledAddon[])=>{
    const clean=parseInstalled(next);
    if(!user)localStorage.setItem(key,JSON.stringify(clean));
    else{
      const res=await fetch("/api/addons",{method:"PUT",headers:{"Content-Type":"application/json",Authorization:"Bearer "+await user.getIdToken()},body:JSON.stringify(clean)});
      if(!res.ok)throw new Error("Não foi possível salvar os addons.");
    }
    setState({owner,personal:clean});
    window.dispatchEvent(new Event("totalflix-addons-changed"));
  };
  const personal=state.owner===owner&&!authLoading?state.personal:[];
  return {personal,addons:personal.filter(a=>a.enabled),loading:loading||authLoading,error,save,reload};
}
