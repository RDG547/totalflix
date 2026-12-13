const fs=require("node:fs"),path=require("node:path"),os=require("node:os"),{spawnSync}=require("node:child_process");
const root=path.join(process.cwd(),"public","media-engine");
fs.rmSync(root,{recursive:true,force:true});fs.mkdirSync(root,{recursive:true});
const state={torrent:false,ffmpeg:false};
function prepare(name,dependencies,copy){
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"totalflix-engine-"));
 try{
  fs.writeFileSync(path.join(tmp,"package.json"),JSON.stringify({name:"totalflix-"+name+"-engine",version:"1.0.0",private:true,dependencies}));
  const install=spawnSync("npm",["install","--ignore-scripts","--omit=optional","--no-audit","--no-fund","--registry=https://registry.npmjs.org"],{cwd:tmp,encoding:"utf8",timeout:90000});
  if(install.status!==0)throw Error("isolated dependency install failed");
  const audit=spawnSync("npm",["audit","--omit=dev","--omit=optional","--audit-level=high","--json","--registry=https://registry.npmjs.org"],{cwd:tmp,encoding:"utf8",timeout:45000});
  let report;try{report=JSON.parse(audit.stdout);}catch{throw Error("audit unavailable");}
  const v=report.metadata?.vulnerabilities;
  if(audit.status!==0||!v||v.high||v.critical){const names=Object.entries(report.vulnerabilities||{}).filter(([,item])=>["high","critical"].includes(item.severity)).map(([name,item])=>name+" ("+item.severity+")");console.warn("[media-engine] "+name+" blocked packages: "+names.join(", "));throw Error("audit blocked: high="+(v?.high??"?")+", critical="+(v?.critical??"?"));}
  const target=path.join(root,name);fs.mkdirSync(target,{recursive:true});
  copy(path.join(tmp,"node_modules"),target);
  state[name]=true;console.log("[media-engine] "+name+" enabled; isolated npm audit high=0 critical=0");
 }catch(e){fs.rmSync(path.join(root,name),{recursive:true,force:true});console.warn("[media-engine] "+name+" disabled: "+e.message);}
 finally{fs.rmSync(tmp,{recursive:true,force:true});}
}
prepare("torrent",{"webtorrent":"3.0.21"},(modules,target)=>{
 const dist=path.join(modules,"webtorrent","dist");
 for(const name of ["webtorrent.min.js","sw.min.js"])fs.copyFileSync(path.join(dist,name),path.join(target,name));
 for(const name of ["player.html","player.js"])fs.copyFileSync(path.join(process.cwd(),"scripts","browser-torrent",name),path.join(target,name));
});
prepare("ffmpeg",{"@ffmpeg/ffmpeg":"0.12.15","@ffmpeg/core":"0.12.10"},(modules,target)=>{
 const api=path.join(modules,"@ffmpeg","ffmpeg","dist","esm");const core=path.join(modules,"@ffmpeg","core","dist","esm");
 fs.cpSync(api,path.join(target,"api"),{recursive:true,filter:source=>fs.statSync(source).isDirectory()||source.endsWith(".js")});
 fs.mkdirSync(path.join(target,"core"));
 for(const name of ["ffmpeg-core.js","ffmpeg-core.wasm"])fs.copyFileSync(path.join(core,name),path.join(target,"core",name));
 if(!fs.existsSync(path.join(target,"api","index.js"))||!fs.existsSync(path.join(target,"api","worker.js")))throw Error("missing worker assets");
});
fs.writeFileSync(path.join(root,"status.json"),JSON.stringify(state));console.log("[media-engine] "+JSON.stringify(state));
