import {createEntities} from './entities';
import {invokeLLM} from './tone-ai.server';
import fetchNews from './operations/fetchNewsFromApify.server';
import crawlArticle from './operations/crawlArticleContentFromApify.server';
import analyzeTone from './operations/analyzeNewsTone.server';
export async function runOperation(name,body,context){const handlers={fetchNewsFromApify:fetchNews,crawlArticleContentFromApify:crawlArticle,crawlArticleContentFromApify:crawlArticle,analyzeNewsTone:analyzeTone};const handler=handlers[name];if(!handler)throw new Error('Unknown operation');const base44={entities:createEntities(context.supabase),auth:{me:async()=>({id:context.userId})},asServiceRole:{integrations:{Core:{InvokeLLM:invokeLLM}}}};const response=await handler(new Request('https://sikom.internal/operation',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}),base44);return response.json();}
