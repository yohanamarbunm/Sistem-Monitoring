import { createServerFn } from '@tanstack/react-start';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { z } from 'zod';
export const invokeOperation=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(input=>z.object({name:z.enum(['fetchNewsFromApify','crawlArticleContentFromApify','discoverNews','analyzeNewsTone']),body:z.record(z.string(),z.unknown())}).parse(input)).handler(async({data,context})=>{
 const {data:active}=await context.supabase.from('profiles').select('status').eq('id',context.userId).single();
 if(active?.status!=='Active')throw new Error('Account inactive');
 const { runOperation }=await import('./sikom-operations.server.js');
 return runOperation(data.name,data.body,context);
});
export const manageUsers=createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator(input=>z.discriminatedUnion('action',[
 z.object({action:z.literal('invite'),email:z.email(),role:z.enum(['admin','user_kehumasan'])}),
 z.object({action:z.literal('update'),id:z.uuid(),fields:z.object({full_name:z.string().optional(),status:z.enum(['Active','Inactive']).optional(),role:z.enum(['admin','user_kehumasan']).optional()})})]).parse(input)).handler(async({data,context})=>{
 const {data:admin}=await context.supabase.rpc('has_role',{_user_id:context.userId,_role:'admin'});if(!admin)throw new Error('Forbidden');
 const {supabaseAdmin}=await import('@/integrations/supabase/client.server');
 let id;
 if(data.action==='invite'){const {data:result,error}=await supabaseAdmin.auth.admin.inviteUserByEmail(data.email);if(error)throw new Error(error.message);id=result.user.id;}else{id=data.id;const {role,...fields}=data.fields; const {error}=await supabaseAdmin.from('profiles').update(fields).eq('id',id);if(error)throw new Error(error.message);}
 const role=data.action==='invite'?data.role:data.fields.role;
 if(role){const {error:delError}=await supabaseAdmin.from('user_roles').delete().eq('user_id',id);if(delError)throw new Error(delError.message);const {error}=await supabaseAdmin.from('user_roles').insert({user_id:id,role});if(error)throw new Error(error.message);}
 return {id};
});
