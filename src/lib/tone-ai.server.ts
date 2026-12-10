import {streamResponse} from '@lovable.dev/ai-gateway';
import {z} from 'zod';
const output=z.object({results:z.array(z.object({index:z.number().int(),tone:z.enum(['Positive','Neutral','Negative']),confidence_score:z.number().min(0).max(100),analisis_isi:z.string(),topik:z.array(z.string())}))});
export async function invokeLLM({prompt}:{prompt:string}){
 const stream=await streamResponse({model:'openai/gpt-6.1-sol',input:[{role:'user',content:prompt}],text:{format:{type:'json_schema',name:'news_tone',strict:true,schema:{type:'object',properties:{results:{type:'array',items:{type:'object',properties:{index:{type:'integer'},tone:{type:'string',enum:['Positive','Neutral','Negative']},confidence_score:{type:'number'},analisis_isi:{type:'string'},topik:{type:'array',items:{type:'string'}}},required:['index','tone','confidence_score','analisis_isi','topik'],additionalProperties:false}}},required:['results'],additionalProperties:false}}}});
 let text='';for await(const event of stream){if(event.type==='response.output_text.delta')text+=event.delta;if(event.type==='response.incomplete'||event.type==='response.refusal.done')throw new Error('Analisis AI tidak dapat diselesaikan. Coba lagi melalui tombol analisis.');}
 return output.parse(JSON.parse(text));
}
