import {describe,it,expect,vi} from 'vitest';
import {createEntities,TABLES} from '@/lib/entities';
import {effectiveTone,clampDateRange} from '@/lib/sikom';
import {safeReturnTo} from '@/lib/authReturnTo';
describe('SIKOM migration rules',()=>{
 it('keeps a reviewed final tone ahead of the AI tone',()=>{expect(effectiveTone({tone:'Negative',tone_reviewed:true,tone_final:'Positive'})).toBe('Positive');});
 it('rejects an inverted report date range',()=>{expect(clampDateRange('2026-12-10','2026-12-01').valid).toBe(false);});
 it('rejects an external post-login destination',()=>{window.history.replaceState({},'', '/login?returnTo=https%3A%2F%2Fevil.example');expect(safeReturnTo()).toBe('/');});
 it('preserves the requested news-monitoring tab after sign-in',()=>{window.history.replaceState({},'', '/login?returnTo=%2Fnews-monitoring%3Ftab%3Dtone');expect(safeReturnTo()).toBe('/news-monitoring?tab=tone');});
 it('writes keywords into the Cloud keyword table',async()=>{
 const single=vi.fn().mockResolvedValue({data:{id:'saved',keyword:'RS Adam Malik'},error:null});const select=vi.fn(()=>({single}));const insert=vi.fn(()=>({select}));const from=vi.fn(()=>({insert}));const entities=createEntities({from});
 const keywords=entities['Keyword'];if(!keywords)throw new Error('Keyword adapter missing');
 await keywords.create({keyword:'RS Adam Malik'});expect(from).toHaveBeenCalledWith('keywords');expect(insert).toHaveBeenCalledWith({keyword:'RS Adam Malik'});expect(TABLES['NewsArticle']).toBe('news_articles');
 });
 it('surfaces a denied Cloud write rather than pretending it succeeded',async()=>{
 const single=()=>Promise.resolve({data:null,error:{message:'permission denied'}});const entities=createEntities({from:()=>({insert:()=>({select:()=>({single})})})});
 const mediaSources=entities['MediaSource'];if(!mediaSources)throw new Error('MediaSource adapter missing');
 await expect(mediaSources.create({nama_media:'Restricted'})).rejects.toThrow('permission denied');
 });
});
