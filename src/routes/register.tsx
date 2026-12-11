import {createFileRoute} from '@tanstack/react-router';
import Screen from '@/features/sikom/Register';
export const Route=createFileRoute('/register')({head:()=>({meta:[{title:'Register | SIMHUM'},{name:'description',content:'Secure account access for SIMHUM monitoring.'},{property:'og:title',content:'Register | SIMHUM'},{property:'og:description',content:'Secure account access for SIMHUM monitoring.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),component:Screen});
