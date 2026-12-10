import {createFileRoute} from '@tanstack/react-router';
import Screen from '@/features/sikom/AuditLog';
export const Route=createFileRoute('/_authenticated/audit-log')({
 head:()=>({meta:[{title:'Audit Log | SIKOM'},{name:'description',content:'Audit Log — Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik.'},{property:'og:title',content:'Audit Log | SIKOM'},{property:'og:description',content:'Audit Log — Sistem Informasi Monitoring Kehumasan RSUP H. Adam Malik.'},{property:'og:type',content:'website'},{name:'twitter:card',content:'summary_large_image'}]}),component:Screen
});
