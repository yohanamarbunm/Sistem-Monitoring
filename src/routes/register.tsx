import {createFileRoute} from '@tanstack/react-router';
import Screen from '@/features/sikom/Register';
export const Route=createFileRoute('/register')({head:()=>({meta:[{title:'Register | SIKOM'},{name:'description',content:'Secure account access for SIKOM monitoring.'},{property:'og:title',content:'Register | SIKOM'},{property:'og:description',content:'Secure account access for SIKOM monitoring.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),component:Screen});
