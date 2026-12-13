"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {useAuth} from "@/contexts/AuthContext";
import {parseInstalled,type InstalledAddon} from "@/lib/addons";
const key="totalflix.guest.addons.v1";
export function useAddons(){
  const {user,loading:authLoading,isAdmin}=useAuth();
  const [personal,setPersonal]=useState<InstalledAddon[]>([]);
  const [global,setGlobal]=useState<InstalledAddon[]>([]);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const revision=useRef(0);
  const reload=useCallback(async()=>{
    const current=++revision.current;
    if(authLoading)return;
    setLoading(true);setError("");setPersonal([]);setGlobal([]);
    try{
      if(!user){try{setPersonal(parseInstalled(JSON.parse(localStorage.getItem(key)||"[]")));}catch{}}
      const headers:Record<string,string>={};
      if(user)headers.Authorization="Bearer "+await user.getIdToken();
      const res=await fetch("/api/addons",{headers,cache:"no-store"});
      if(!res.ok)throw new Error("Não foi possível sincronizar os addons.");
      const data=await res.json();
      if(current!==revision.current)return;
      setGlobal(parseInstalled(data.global));if(user)setPersonal(parseInstalled(data.personal));
    }catch(e){if(current===revision.current)setError(e instanceof Error?e.message:"Erro ao carregar addons.");}
    finally{if(current===revision.current)setLoading(false);}
  },[user,authLoading]);
  useEffect(()=>{void reload();const refresh=()=>void reload();window.addEventListener("totalflix-addons-changed",refresh);return()=>{revision.current++;window.removeEventListener("totalflix-addons-changed",refresh);};},[reload]);
  const save=async(next:InstalledAddon[],scope:"personal"|"global"="personal")=>{
    const clean=parseInstalled(next);
    if(!user&&scope==="personal"){localStorage.setItem(key,JSON.stringify(clean));setPersonal(clean);window.dispatchEvent(new Event("totalflix-addons-changed"));return;}
    if(!user)throw new Error("Entre na sua conta.");
    const res=await fetch("/api/addons?scope="+scope,{method:"PUT",headers:{"Content-Type":"application/json",Authorization:"Bearer "+await user.getIdToken()},body:JSON.stringify(clean)});
    if(!res.ok)throw new Error("Não foi possível salvar os addons.");
    if(scope==="global")setGlobal(clean);else setPersonal(clean);
    window.dispatchEvent(new Event("totalflix-addons-changed"));
  };
  const addons=[...personal,...global.filter(a=>!personal.some(p=>p.url===a.url))].filter(a=>a.enabled);
  return {personal,global,addons,loading,error,save,reload,isAdmin};
}
