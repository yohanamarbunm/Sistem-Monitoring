import {createFileRoute} from '@tanstack/react-router';
import Screen from '@/features/sikom/NewsMonitoring';
export const Route=createFileRoute('/_authenticated/news-monitoring')({
 head:()=>({meta:[{title:'Monitoring Media Online | SIMHUM'},{name:'description',content:'Monitoring Media Online — Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik.'},{property:'og:title',content:'Monitoring Media Online | SIMHUM'},{property:'og:description',content:'Monitoring Media Online — Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),component:Screen
});
