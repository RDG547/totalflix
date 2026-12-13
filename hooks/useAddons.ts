"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {useAuth} from "@/contexts/AuthContext";
import {parseInstalled,type InstalledAddon} from "@/lib/addons";
import {fetchJsonRetry,requestMessage,RequestError} from "@/lib/retry-fetch";
const key="totalflix.guest.addons.v1";
const memory=new Map<string,InstalledAddon[]>();
const inFlight=new Map<string,Promise<InstalledAddon[]>>();
export function useAddons(){
 const {user,loading:authLoading}=useAuth();const owner=user?.uid||"guest";
 const [state,setState]=useState<{owner:string;personal:InstalledAddon[]}>({owner:"",personal:[]});
 const [loading,setLoading]=useState(true),[error,setError]=useState("");
 const revision=useRef(0),latestOwner=useRef(owner);latestOwner.current=owner;
 const reload=useCallback(async()=>{
  const current=++revision.current;if(authLoading)return;
  const cached=memory.get(owner);
  if(cached)setState({owner,personal:cached});
  setLoading(!cached);setError("");
  try{
   let personal:InstalledAddon[];
   if(!user)personal=parseInstalled(JSON.parse(localStorage.getItem(key)||"[]"));
   else{
    let work=inFlight.get(owner);
    if(!work){
     work=(async()=>{
      const load=async(force=false)=>fetchJsonRetry<{personal:unknown}>("/api/addons",{headers:{Authorization:"Bearer "+await user.getIdToken(force)}},{message:"Não foi possível sincronizar seus addons."});
      let data;try{data=await load();}catch(e){if(e instanceof RequestError&&e.status===401)data=await load(true);else throw e;}
      return parseInstalled(data.personal);
     })();
     inFlight.set(owner,work);const clear=()=>{if(inFlight.get(owner)===work)inFlight.delete(owner);};void work.then(clear,clear);
    }
    personal=await work;
   }
   if(current===revision.current&&latestOwner.current===owner){memory.set(owner,personal);setState({owner,personal});}
  }catch(e){if(current===revision.current)setError(requestMessage(e,"Não foi possível carregar os addons. A lista anterior foi preservada."));}
  finally{if(current===revision.current)setLoading(false);}
 },[user,authLoading,owner]);
 useEffect(()=>{void reload();const refresh=()=>void reload();const storage=(e:StorageEvent)=>{if(e.key===key&&!user)refresh();};window.addEventListener("totalflix-addons-changed",refresh);window.addEventListener("storage",storage);window.addEventListener("online",refresh);return()=>{revision.current++;window.removeEventListener("totalflix-addons-changed",refresh);window.removeEventListener("storage",storage);window.removeEventListener("online",refresh);};},[reload,user]);
 const save=async(next:InstalledAddon[])=>{
  if(loading||authLoading||state.owner!==owner||error)throw Error("Sincronize a lista de addons antes de salvar.");
  const clean=parseInstalled(next);
  try{
   if(!user)localStorage.setItem(key,JSON.stringify(clean));
   else{
    const write=async(force=false)=>fetchJsonRetry<{ok:boolean}>("/api/addons",{method:"PUT",headers:{"Content-Type":"application/json",Authorization:"Bearer "+await user.getIdToken(force)},body:JSON.stringify(clean)},{message:"Não foi possível salvar os addons."});
    try{await write();}catch(e){if(e instanceof RequestError&&e.status===401)await write(true);else throw e;}
   }
   if(latestOwner.current!==owner)return;
   revision.current++;inFlight.delete(owner);memory.set(owner,clean);setState({owner,personal:clean});window.dispatchEvent(new Event("totalflix-addons-changed"));
  }catch(e){throw Error(requestMessage(e,"Não foi possível salvar os addons. Tente novamente."));}
 };
 const personal=state.owner===owner&&!authLoading?state.personal:[];
 return {personal,addons:personal.filter(a=>a.enabled),loading:loading||authLoading,error,save,reload};
}
