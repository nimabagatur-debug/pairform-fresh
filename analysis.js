export const weights={form:20,venue:15,xG:15,absences:15,strength:10,motivation:10,value:10,h2h:5}
const clamp=n=>Math.min(100,Math.max(0,n))
const num=n=>typeof n==='number'&&Number.isFinite(n)
const groups=['venue','absences','strength','motivation','h2h']
const markets=['Home win','Away win','Draw','Home or draw','Away or draw','Both score','Both score no',...['Over','Under'].flatMap(s=>[1.5,2.5,3.5,4.5].map(n=>s+' '+n))]
function supports(m,h,a){
 if(m.startsWith('Over'))return h+a>Number(m.slice(5))
 if(m.startsWith('Under'))return h+a<Number(m.slice(6))
 return {'Home win':h>a,'Away win':a>h,Draw:h===a,'Home or draw':h>=a,'Away or draw':a>=h,'Both score':h*a>0,'Both score no':h*a===0}[m]
}
function poisson(m,h,a){
 let total=0,ph=Math.exp(-h)
 for(let i=0;i<50;i++,ph*=h/i){
 let pa=Math.exp(-a)
 for(let j=0;j<50;j++,pa*=a/j)if(supports(m,i,j))total+=ph*pa
 }
 return clamp(total*100)
}
export function rank(rows,sources,clean,start,end,strict){
 const fixtures=new Map()
 for(const row of rows){
 if(!row||!['home','away','league','utc'].every(k=>typeof row[k]==='string'&&row[k].trim())||!Array.isArray(row.markets))continue
 const t=Date.parse(row.utc),names=[row.home,row.away].map(s=>s.toLowerCase().replace(/[^\p{L}\p{N}]/gu,'')).sort()
 if(!names[0]||names[0]===names[1]||!/(Z|[+-]\d\d:\d\d)$/.test(row.utc)||!(t>Math.max(start,Date.now())&&t<end))continue
 const id=JSON.stringify(names)
 const url=x=>{const u=clean(x);return u&&sources.has(u)?u:null}
 const source=url(row.source)
 if(!source||fixtures.has(id))continue
 const teams=['h','a'].map(key=>{
 const q=row[key]||{},link=url(q.url),games=q.games
 const valid=link&&Array.isArray(games)&&games.length===10&&games.every(g=>typeof g==='string'&&/^\d{1,2}-\d{1,2}$/.test(g))
 const scores=valid?games.map(g=>g.split('-').map(Number)):null
 const xg=url(q.xurl)&&Array.isArray(q.xg)&&q.xg.length===2&&q.xg.every(n=>num(n)&&n>=0&&n<=10)?q.xg:null
 return {scores,link,xg,xurl:xg?url(q.xurl):null}
 })
 const full=teams.every(q=>q.scores&&q.xg)
 const list=[]
 for(const m of row.markets){
 if(!m||!markets.includes(m.name)||!num(m.p)||m.p<=0||m.p>=100||!m.why?.trim?.()||!m.risk?.trim?.()||list.some(x=>x.pick===m.name))continue
 const oddsSource=url(m.priceUrl),odds=oddsSource&&num(m.odds)&&m.odds>1?m.odds:null
 const factors={},links={}
 if(teams.every(q=>q.scores)){
 factors.form=5*(teams[0].scores.filter(([x,y])=>supports(m.name,x,y)).length+teams[1].scores.filter(([x,y])=>supports(m.name,y,x)).length)
 }
 const [h,a]=teams.map(q=>q.xg)
 if(h&&a)factors.xG=poisson(m.name,(h[0]+a[1])/2,(a[0]+h[1])/2)
 for(const [j,k] of groups.entries()){
 const n=m.ratings?.[j],u=url(row.refs?.[j])
 if(num(n)&&n>=0&&n<=100&&u){factors[k]=n;links[k]=u}
 }
 const be=odds?100/odds:null,ev=odds?m.p*odds-100:null
 if(odds)factors.value=clamp(50+2*ev)
 let points=0,coverage=0
 for(const [k,w] of Object.entries(weights)){
 if(num(factors[k]))coverage+=w
 points+=w*(factors[k]??50)/100
 }
 // Heuristic ranking, separate from the model's probability.
 const rating=.5*points+.5*m.p
 list.push({home:row.home,away:row.away,utc:new Date(t).toISOString(),league:row.league,source,teams,full,links,factors,coverage,rating,points,odds,oddsSource,be,ev,prob:m.p,pick:m.name,why:m.why,risk:m.risk,score:/^\d+-\d+$/.test(m.score)?m.score:''})
 }
 if(list.length)fixtures.set(id,list.sort((a,b)=>b.rating-a.rating))
 }
 const all=[...fixtures.values()].sort((a,b)=>b[0].rating-a[0].rating)
 const candidates=all.filter(g=>!strict||(g[0].full&&g.length>=2))
 const picks=strict&&candidates.length<15?[]:candidates.slice(0,3).map(g=>g[0])
 return {start,end,picks,strict,weights,count:all.length,qualified:candidates.length,comparisons:all.map(g=>({match:g[0].home+' vs '+g[0].away,full:g[0].full,markets:g.map(m=>[m.pick,m.rating])}))}
}
