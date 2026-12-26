import {createContext, useContext, type ReactNode} from "react";

// Separate from the dialog so lists can also render in isolated previews.
export const PlayerLinkContext=createContext<((id:string)=>void)|null>(null);
export const usePlayerLink=()=>useContext(PlayerLinkContext);
export function PlayerLink({id,children}:{id:string;children:ReactNode}){
  const show=usePlayerLink();
  if(!id||!show)return <>{children}</>;
  return <button type="button" className="hb-player-link" aria-haspopup="dialog"
    onClick={()=>show(id)}>{children}</button>;
}
