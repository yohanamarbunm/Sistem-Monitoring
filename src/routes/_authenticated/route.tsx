import {createFileRoute,Outlet,redirect} from '@tanstack/react-router';
import {supabase} from '@/integrations/supabase/client';
import Layout from '@/components/Layout';
export const Route=createFileRoute('/_authenticated')({ssr:false,beforeLoad:async({location})=>{const {data,error}=await supabase.auth.getUser();if(error||!data.user)throw redirect({to:'/login',search:{returnTo:location.href}});const {data:profile}=await supabase.from('profiles').select('status').eq('id',data.user.id).single();if(profile?.status!=='Active')throw redirect({to:'/login',search:{returnTo:location.href}});},component:Layout});
