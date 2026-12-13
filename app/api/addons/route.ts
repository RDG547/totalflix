import { authenticateUserRequest, adminAuthErrorResponse, requireFirebaseAdmin } from "@/lib/admin-server";
import { getFirebaseAdminDb } from "@/lib/firebase-admin";
import { parseInstalled } from "@/lib/addons";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store"};
export async function GET(request:Request){
  try{
    const user=await authenticateUserRequest(request);
    requireFirebaseAdmin();
    const personal=(await getFirebaseAdminDb().collection("userAddonSettings").doc(user.uid).get()).data()?.addons??[];
    return Response.json({personal:parseInstalled(personal)},{headers});
  }catch(e){return adminAuthErrorResponse(e);}
}
export async function PUT(request:Request){
  try{
    if(new URL(request.url).searchParams.get("scope")==="global")return Response.json({error:"Addons globais foram descontinuados."},{status:410,headers});
    const user=await authenticateUserRequest(request);
    requireFirebaseAdmin();
    const raw=await request.text();if(raw.length>500_000)return Response.json({error:"Dados muito grandes."},{status:413,headers});
    let addons;try{addons=parseInstalled(JSON.parse(raw));}catch{return Response.json({error:"Lista de addons inválida."},{status:400,headers});}
    await getFirebaseAdminDb().collection("userAddonSettings").doc(user.uid).set({addons,updatedAt:Date.now()});
    return Response.json({ok:true},{headers});
  }catch(e){return adminAuthErrorResponse(e);}
}
