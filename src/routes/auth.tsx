import {createFileRoute} from '@tanstack/react-router';
import Screen from '@/features/sikom/Login';
export const Route=createFileRoute('/auth')({head:()=>({meta:[{title:'Account Access | SIMHUM'},{name:'description',content:'Access your SIMHUM account to continue monitoring and reporting.'},{property:'og:title',content:'Account Access | SIMHUM'},{property:'og:description',content:'Access your SIMHUM account to continue monitoring and reporting.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),component:Screen});
