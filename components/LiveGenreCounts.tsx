"use client";
import {Film,Tv,RefreshCw} from "lucide-react";
import {useGenreCounts} from "@/hooks/useGenreCounts";
import {formatGenreCount,genreCountTitle,type GenreCount} from "@/lib/genre-count-types";
export default function LiveGenreCounts({genreId,type,movieTotal,seriesTotal}:{genreId:number;type:string;movieTotal:number;seriesTotal:number}){
 const entries=[...(type!=="tv"?[{type:"movie" as const,id:genreId}]:[]),...(type!=="movie"?[{type:"tv" as const,id:genreId}]:[])];
 const counts=useGenreCounts(entries);
 const initial=(n:number):GenreCount|null=>n<20000?{count:n,exact:true,updatedAt:Date.now()}:null;
 const movie=counts["movie:"+genreId]||initial(movieTotal),tv=counts["tv:"+genreId]||initial(seriesTotal);
 return <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm text-gray-400" aria-live="polite">
 {type!=="tv"&&<div className="flex items-center gap-2" title={genreCountTitle(movie)}><Film className="h-4 w-4 text-purple-400"/><span>{formatGenreCount(movie)} filmes</span></div>}
 {type!=="movie"&&<div className="flex items-center gap-2" title={genreCountTitle(tv)}><Tv className="h-4 w-4 text-purple-400"/><span>{formatGenreCount(tv)} séries</span></div>}
 <div className="flex items-center gap-2"><RefreshCw className="h-4 w-4 text-purple-400"/><span>Atualização automática</span></div>
 {(movie&&!movie.exact||tv&&!tv.exact)&&<p className="w-full text-xs">≥ indica o mínimo confirmado pelo catálogo TMDB; conteúdos sem data podem não estar incluídos.</p>}
 </div>;
}
