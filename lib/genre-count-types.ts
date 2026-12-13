export type GenreCount={count:number;exact:boolean;updatedAt:number;datedOnly?:boolean};
export function formatGenreCount(value?:GenreCount|null):string{
 if(!value)return "—";
 return (value.exact?"":"≥ ")+value.count.toLocaleString("pt-BR");
}
export function genreCountTitle(value?:GenreCount|null):string{
 if(!value)return "Contagem ainda indisponível";
 return (value.exact?"Total informado pelo catálogo TMDB.":"Limite inferior calculado por períodos; títulos sem data podem não estar incluídos.")+" Consulta: "+new Date(value.updatedAt).toLocaleTimeString("pt-BR");
}
