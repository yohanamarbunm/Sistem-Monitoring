import React,{useState} from 'react';
import {Link} from '@/lib/navigation';
import {supabase} from '@/integrations/supabase/client';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Mail,UserPlus} from 'lucide-react';
import AuthLayout from '@/components/AuthLayout';
import {safeReturnTo} from '@/lib/authReturnTo';
export default function Register(){const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[confirm,setConfirm]=useState(''),[error,setError]=useState(''),[sent,setSent]=useState(false),[busy,setBusy]=useState(false);
async function submit(e){e.preventDefault();if(password!==confirm){setError('Passwords do not match');return;}setBusy(true);setError('');const {error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin+'/login?returnTo='+encodeURIComponent(safeReturnTo())}});setBusy(false);if(error)setError(error.message);else setSent(true);}
return <AuthLayout icon={sent?Mail:UserPlus} title={sent?'Verify your email':'Create your account'} subtitle={sent?'Check your inbox and follow the confirmation link.':'Sign up to get started'} footer={<Link to={'/login?returnTo='+encodeURIComponent(safeReturnTo())}>Already have an account? Log in</Link>}>{sent?<p className="text-sm text-muted-foreground">A confirmation link was sent to {email}.</p>:<form onSubmit={submit} className="space-y-4">{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}<div className="space-y-2"><Label htmlFor="email">Email</Label><Input id="email" type="email" value={email} onChange={e=>setEmail(e.target.value)} required/></div><div className="space-y-2"><Label htmlFor="password">Password</Label><Input id="password" type="password" minLength={8} value={password} onChange={e=>setPassword(e.target.value)} required/></div><div className="space-y-2"><Label htmlFor="confirm">Confirm password</Label><Input id="confirm" type="password" minLength={8} value={confirm} onChange={e=>setConfirm(e.target.value)} required/></div><Button className="w-full h-12" disabled={busy}>{busy?'Creating account…':'Create account'}</Button></form>}</AuthLayout>;}
