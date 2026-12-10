// Compatibility facade preserves source calls; all data and accounts now use Cloud.
import { supabase } from '@/integrations/supabase/client';
import { lovable } from '@/integrations/lovable';
import { createEntities } from '@/lib/entities';
import { invokeOperation, manageUsers } from '@/lib/sikom.functions';
import { getActiveAccount } from '@/lib/active-account';
import { sanitizeReturnTo } from '@/lib/authReturnTo';
async function me(){const {data,error}=await supabase.auth.getUser();if(error||!data.user)throw new Error(error?.message||'Sign in required');const {data:p,error:pe}=await supabase.from('profiles').select('*').eq('id',data.user.id).single();if(pe)throw new Error(pe.message);const {data:r,error:re}=await supabase.from('user_roles').select('role').eq('user_id',data.user.id);if(re)throw new Error(re.message);return {...p,role:r?.some(x=>x.role==='admin')?'admin':'user_kehumasan'};}
const entities=createEntities(supabase);
entities.User={list:async()=>{const {data:p,error}=await supabase.from('profiles').select('*').order('created_date',{ascending:false}).limit(500);if(error)throw new Error(error.message);const {data:r,error:re}=await supabase.from('user_roles').select('user_id,role').limit(1000);if(re)throw new Error(re.message);return p.map(u=>({...u,role:r?.some(x=>x.user_id===u.id&&x.role==='admin')?'admin':'user_kehumasan'}));},update:(id,fields)=>manageUsers({data:{action:'update',id,fields}})};
export const base44={entities,auth:{me,
  loginViaEmailPassword:async(email,password)=>{const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw new Error(error.message);if(!await getActiveAccount(supabase))throw new Error('Sign in required');},
  loginWithProvider:async(provider,returnTo='/')=>{const path=sanitizeReturnTo(returnTo);sessionStorage.setItem('sikom-return-to',path);const result=await lovable.auth.signInWithOAuth(provider,{redirect_uri:window.location.origin+'/login'});if(result.error)throw new Error(result.error.message);if(!result.redirected){if(!await getActiveAccount(supabase))throw new Error('Sign in required');sessionStorage.removeItem('sikom-return-to');window.location.assign(path==='/'?'/dashboard':path);}},
 logout:async()=>{await supabase.auth.signOut();window.location.assign('/login');},
 resetPasswordRequest:async email=>{const {error}=await supabase.auth.resetPasswordForEmail(email,{redirectTo:window.location.origin+'/reset-password'});if(error)throw new Error(error.message);}
},users:{inviteUser:(email,role)=>manageUsers({data:{action:'invite',email,role}})},functions:{invoke:async(name,body)=>({data:await invokeOperation({data:{name,body}})})}};
