import {createFileRoute} from '@tanstack/react-router';
import Screen from '@/features/sikom/Keywords';
export const Route=createFileRoute('/_authenticated/keywords')({
 head:()=>({meta:[{title:'Kata Kunci | SIMHUM'},{name:'description',content:'Kata Kunci — Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik.'},{property:'og:title',content:'Kata Kunci | SIMHUM'},{property:'og:description',content:'Kata Kunci — Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),component:Screen
});
