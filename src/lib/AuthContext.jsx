import React,{createContext,useContext,useEffect,useState} from 'react';
import { supabase } from '@/integrations/supabase/client';
import { base44 } from '@/api/base44Client';
const AuthContext=createContext(null);
export function AuthProvider({children}){const [user,setUser]=useState(null);const [loading,setLoading]=useState(true);
 useEffect(()=>{let live=true;async function refresh(){try{const u=await base44.auth.me();if(live)setUser(u);}catch{if(live)setUser(null);}finally{if(live)setLoading(false);}}refresh();const {data}=supabase.auth.onAuthStateChange(event=>{if(['SIGNED_IN','SIGNED_OUT','USER_UPDATED'].includes(event))setTimeout(refresh,0);});return()=>{live=false;data.subscription.unsubscribe();};},[]);
 return <AuthContext.Provider value={{user,isAuthenticated:!!user,isLoadingAuth:loading,authChecked:!loading,logout:base44.auth.logout}}>{children}</AuthContext.Provider>;
}
export function useAuth(){return useContext(AuthContext);}
