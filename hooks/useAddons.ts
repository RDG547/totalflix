"use client";
import {useCallback,useEffect,useState} from "react";
import {useAuth} from "@/contexts/AuthContext";
import {parseInstalled,type InstalledAddon} from "@/lib/addons";
const key="totalflix.guest.addons.v1";
export function useAddons(){
  const {user,loading:authLoading,isAdmin}=useAuth();
  const [personal,setPersonal]=useState<InstalledAddon[]>([]);
  const [global,setGlobal]=useState<InstalledAddon[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const reload=useCallback(async()=>{
    if(authLoading)return;
    setLoading(true);setError("");setPersonal([]);setGlobal([]);
    try{
      if(!user){try{setPersonal(parseInstalled(JSON.parse(localStorage.getItem(key)||"[]")));}catch{}}
      const headers:Record<string,string>={};
      if(user)headers.Authorization="Bearer "+await user.getIdToken();
      const res=await fetch("/api/addons",{headers,cache:"no-store"});
      if(!res.ok)throw new Error("Não foi possível sincronizar os addons.");
      const data=await res.json();
      setGlobal(parseInstalled(data.global));if(user)setPersonal(parseInstalled(data.personal));
    }catch(e){setError(e instanceof Error?e.message:"Erro ao carregar addons.");}
    finally{setLoading(false);}
  },[user,authLoading]);
  useEffect(()=>{void reload();},[reload]);
  const save=async(next:InstalledAddon[],scope:"personal"|"global"="personal")=>{
    const clean=parseInstalled(next);
    if(!user&&scope==="personal"){localStorage.setItem(key,JSON.stringify(clean));setPersonal(clean);return;}
    if(!user)throw new Error("Entre na sua conta.");
    const res=await fetch("/api/addons?scope="+scope,{method:"PUT",headers:{"Content-Type":"application/json",Authorization:"Bearer "+await user.getIdToken()},body:JSON.stringify(clean)});
    if(!res.ok)throw new Error("Não foi possível salvar os addons.");
    if(scope==="global")setGlobal(clean);else setPersonal(clean);
  };
  const addons=[...personal,...global.filter(a=>!personal.some(p=>p.url===a.url))].filter(a=>a.enabled);
  return {personal,global,addons,loading,error,save,reload,isAdmin};
}
