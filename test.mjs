import assert from 'node:assert/strict'
import predict from './api/predict.js'
import fs from 'node:fs'
process.env.PAIRFORM_PASSWORD='1234567890123456'
process.env.ANTHROPIC_API_KEY='mock'
const url='https://example.org/test',team={games:Array(10).fill('2-1'),url,xg:[1,1],xurl:url}
const rows=Array.from({length:15},(_,i)=>({home:'Home'+i,away:'Away'+i,utc:new Date(Date.now()+3600000).toISOString(),league:'Test',source:url,h:team,a:team,refs:Array(5).fill(url),markets:['Over 1.5','Under 1.5'].map((name,j)=>({name,why:'mock',risk:'mock',ratings:Array(5).fill(60),p:j?20:56+i,odds:1.5,priceUrl:url}))}))
let body
global.fetch=async()=>Response.json({content:[{type:'web_search_tool_result',content:[{url}]},{type:'text',text:rows.map(x=>JSON.stringify(x)).join('\n')}]})
async function call(strict=true){
 await predict({method:'POST',headers:{'content-type':'application/json','x-access':process.env.PAIRFORM_PASSWORD},body:{strict}},{setHeader(){},status(){return this},json(x){body=x}})
}
const code=fs.readFileSync('public/index.html','utf8').split('<script>')[1].split('</script>')[0]
new Function(code)
await call()
assert.equal(body.count,15)
assert.equal(body.picks.length,3)
const p=body.picks[0]
assert.equal(p.home,'Home14')
assert.equal(p.ev,5);assert.equal(p.be,100/1.5)
assert.equal(p.factors.form,100)
assert.equal(p.factors.xG.toFixed(2),'59.40')
rows.push(rows[1],{...rows[0],home:'Expired',utc:'2020-01-01T00:00Z'})
rows[0].h={}
await call();assert.equal(body.count,15);assert.equal(body.qualified,14);assert.equal(body.picks.length,0)
rows[14].markets[0].priceUrl='https://bad.example/'
await call(false);assert.equal(body.picks.length,3);assert.equal(body.picks.find(p=>p.home==='Home14').ev,null)
console.log('All checks passed')
const els={},elem=()=>({children:[],append(e){this.children.push(e)},replaceChildren(){this.children=[]}})
global.document={getElementById:k=>els[k]??=elem(),createElement:elem,querySelector:()=>({})}
global.localStorage={getItem:()=>null}
new Function('d',code+'\nshow(d)')(body)
assert.equal(els.cards.children.length,3)
global.fetch=async(_,opts)=>{
 const request=JSON.parse(opts.body)
 assert.equal(request.tools[0].max_uses,3)
 assert(!request.messages[0].content.includes('15 to 18'))
 const events=[{type:'content_block_start',index:0,content_block:{type:'web_search_tool_result',content:[{url}]}},{type:'content_block_start',index:1,content_block:{type:'text',text:''}},{type:'content_block_delta',index:1,delta:{type:'text_delta',text:JSON.stringify(rows[1])+'\n'+JSON.stringify(rows[2])+'\n{"home":'}}]
 const bytes=new TextEncoder().encode(events.map(ev=>'data: '+JSON.stringify(ev)+'\n\n').join(''))
 let n=0
 return new Response(new ReadableStream({pull(c){if(n>=bytes.length)return c.error(new Error('interrupted'));c.enqueue(bytes.slice(n,n+43));n+=43}}))
}
await predict({method:'POST',headers:{'content-type':'application/json','x-access':process.env.PAIRFORM_PASSWORD},body:{mode:'quick'}},{setHeader(){},status(){return this},json(x){body=x}})
assert.equal(body.partial,true)
assert.equal(body.picks.length,2)
console.log('Interrupted stream preserved two complete picks')
