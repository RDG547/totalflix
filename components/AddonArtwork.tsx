"use client";
import {useEffect,useState} from "react";
import {Puzzle} from "lucide-react";
import {loadManifest,type InstalledAddon} from "@/lib/addons";
const cache=new Map<string,Promise<string|undefined>>();
export default function AddonArtwork({addon}:{addon:InstalledAddon}){
 const saved=addon.manifest.logo||addon.manifest.background;
 const [remote,setRemote]=useState<string|undefined>();
 const [failed,setFailed]=useState(false);
 useEffect(()=>{let active=true;setRemote(undefined);setFailed(false);if(saved)return;
 let work=cache.get(addon.url);if(!work){work=loadManifest(addon.url).then(a=>a.manifest.logo||a.manifest.background).catch(()=>{cache.delete(addon.url);return undefined;});cache.set(addon.url,work);}
 void work.then(url=>{if(active)setRemote(url);});return()=>{active=false;};},[addon.url,saved]);
 const image=saved||remote;
 return <div className="flex h-20 w-20 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-purple-500/20 bg-purple-950/30">{image&&!failed?<img src={image} alt="" loading="lazy" referrerPolicy="no-referrer" className="h-full w-full object-contain" onError={()=>setFailed(true)}/>:<Puzzle className="h-9 w-9 text-purple-400"/>}</div>;
}
