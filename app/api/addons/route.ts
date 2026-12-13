import { authenticateAdminRequest, authenticateUserRequest, adminAuthErrorResponse, requireFirebaseAdmin } from "@/lib/admin-server";
import { getFirebaseAdminDb } from "@/lib/firebase-admin";
import { parseInstalled } from "@/lib/addons";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
export async function GET(request:Request){
  try{
    requireFirebaseAdmin();
    const db=getFirebaseAdminDb();
    const global=(await db.doc("settings/addons").get()).data()?.addons??[];
    const user=request.headers.has("authorization")?await authenticateUserRequest(request):null;
    const personal=user?(await db.collection("userAddonSettings").doc(user.uid).get()).data()?.addons??[]:[];
    return Response.json({global:parseInstalled(global),personal:parseInstalled(personal)},{headers});
  }catch(e){return adminAuthErrorResponse(e);}
}
export async function PUT(request:Request){
  try{
    const global=new URL(request.url).searchParams.get("scope")==="global";
    const user=global?await authenticateAdminRequest(request):await authenticateUserRequest(request);
    requireFirebaseAdmin();
    const raw=await request.text(); if(raw.length>1_300_000)return Response.json({error:"Dados muito grandes."},{status:413});
    let addons;try{addons=parseInstalled(JSON.parse(raw));}catch{return Response.json({error:"Lista de addons inválida."},{status:400});}
    const db=getFirebaseAdminDb();
    const ref=global?db.doc("settings/addons"):db.collection("userAddonSettings").doc(user.uid);
    await ref.set({addons,updatedAt:Date.now()});
    return Response.json({ok:true},{headers});
  }catch(e){return adminAuthErrorResponse(e);}
}
