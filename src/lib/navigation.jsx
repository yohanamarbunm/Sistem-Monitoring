import React, { useMemo } from 'react';
import { Link as RouterLink, useNavigate as routerNavigate, useRouterState, Outlet } from '@tanstack/react-router';
export { Outlet };
export function useLocation() { return useRouterState({ select: s => ({pathname:s.location.pathname,search:s.location.searchStr,hash:s.location.hash}) }); }
export function Link({to, ...props}) { const path=to === '/' ? '/dashboard' : to; const [pathname,query]=path.split('?'); return <RouterLink to={pathname} search={Object.fromEntries(new URLSearchParams(query))} {...props}/>; }
export function useNavigate() { const nav=routerNavigate(); return (to,opts={}) => nav({href:to,...opts}); }
export function useSearchParams() { const location=useLocation(); const nav=routerNavigate(); const params=useMemo(()=>new URLSearchParams(location.search),[location.search]); return [params,(next,opts={})=>nav({href:location.pathname+'?'+new URLSearchParams(typeof next==='function'?next(params):next).toString(),...opts})]; }
