import {getGenreCount} from "@/lib/genre-count-server";
export const runtime="nodejs";export const maxDuration=60;
const ids={movie:new Set([28,12,16,35,80,99,18,10751,14,36,27,10402,9648,10749,878,10770,53,10752,37]),tv:new Set([10759,16,35,80,99,18,10751,10762,9648,10763,10764,10765,10766,10767,10768,37])};
export async function GET(request:Request){
 const p=new URL(request.url).searchParams;const type=p.get("type");const id=Number(p.get("genreId"));
 if((type!=="movie"&&type!=="tv")||!Number.isInteger(id))return Response.json({error:"Categoria inválida."},{status:400});
 if(!ids[type].has(id))return Response.json({count:0,exact:true,updatedAt:Date.now()},{headers:{"Cache-Control":"public, s-maxage=60"}});
 try{return Response.json(await getGenreCount(type,id),{headers:{"Cache-Control":"public, s-maxage=60, stale-while-revalidate=120"}});}
 catch{return Response.json({error:"Contagem temporariamente indisponível."},{status:503,headers:{"Cache-Control":"no-store"}});}
}
