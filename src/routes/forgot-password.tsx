import {createFileRoute} from '@tanstack/react-router';
import Screen from '@/features/sikom/ForgotPassword';
export const Route=createFileRoute('/forgot-password')({head:()=>({meta:[{title:'Forgot Password | SIMHUM'},{name:'description',content:'Secure account access for SIMHUM monitoring.'},{property:'og:title',content:'Forgot Password | SIMHUM'},{property:'og:description',content:'Secure account access for SIMHUM monitoring.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),component:Screen});
