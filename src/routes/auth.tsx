import {createFileRoute} from '@tanstack/react-router';
import Screen from '@/features/sikom/Login';
export const Route=createFileRoute('/auth')({head:()=>({meta:[{title:'Login | SIKOM'},{name:'description',content:'Secure account access for SIKOM monitoring.'},{property:'og:title',content:'Login | SIKOM'},{property:'og:description',content:'Secure account access for SIKOM monitoring.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),component:Screen});
