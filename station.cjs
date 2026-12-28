const fs=require('node:fs/promises')
const path=require('node:path')
const {createHash}=require('node:crypto')
const title='イメカク作業ツールまとめアプリ'
const apps={
 print:{name:'カクテル印刷お助けアプリ',dir:'cocktail-to-excel',pattern:/^(?:CocktailPrintHelper|CocktailRecords)-(\d+\.\d+\.\d+)\.exe$/i},
 glass:{unpacked:'CocktailGlass.exe',name:'グラス作成画像帳',legacyFile:'グラス画像帳.exe',dir:'cocktail-glass',pattern:/^CocktailGlass-(\d+\.\d+\.\d+)\.exe$/i},
 display:{name:'画像ならべ〜るfor探カフェ',dir:'displayimage',pattern:/^(?:画像ならべ〜るfor探カフェ|displayimage|GazoNaraberu)(?:-(\d+\.\d+\.\d+)(?:-Windows-x64)?)?\.exe$/i}
}
const dateKey=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
function background(text){
  const lines=String(text??'').split(/\r\n?|\n/).map(s=>s.trim())
  for(let i=0;i<lines.length;i++){
    if(/^(?:[★☆]\s*)?(?:印刷用紙|カクテル(?:説明|解説))/.test(lines[i]))break
    if(!lines[i].startsWith('★'))continue
    const raw=lines[i].replace(/^★+\s*/,'').split(/[★☆]/)[0].trim()
    const label=raw.replace(/^(?:背景(?:画像)?|バック画像)\s*[:：]\s*/,'').trim()
    if(label)return label
    const next=lines[i+1]||''
    return /^[★☆・･]/.test(next)?'':next
  }
  return ''
}
function summarize(group){
  const {name,time='',account='',date,genres=[],drinks=[],glassNotes=[]}=group
  const cups=Math.max(drinks.length,glassNotes.length)
  const items=Array.from({length:cups},(_,i)=>{
    const drink=drinks[i]||{}
    const character=drink.character||''
    let genre=drink.genre
    if(genre==null){
      // Older deliveries have a set of genres, not one genre per cup.
      const title=(drink.description||'').trim().split(/\r?\n/)[0].trim()
      genre=genres.length===1||cups===1?genres.join(' / '):genres.find(g=>g===title)||''
    }
    return {genre,character,background:background(drink.recipe)||background(glassNotes[i])}
  })
  const shared=!cups||items.some((item,i)=>!item.genre&&drinks[i]?.genre==null)?genres.join(' / '):''
  // Follow the same identity as the glass book. Editing a recipe is not a new reservation.
  const id=createHash('sha256').update(JSON.stringify([date,name])).digest('hex')
  const count=String(group.reservationCount??'').normalize('NFKC').replace(/\s/g,'')
  const pair=count.match(/^(\d{1,4})(?:名様?|人)?\/(\d{1,4})杯?$/)||count.match(/^(\d{1,4})(?:名様?|人)(\d{1,4})杯$/)
  const people=Number(pair?.[1])||null
  return {id,name,time,account,people,cups:Number(pair?.[2])||cups,items,shared}
}
function today(groups,date){
  return groups.filter(g=>g.date===date).map(summarize).sort((a,b)=>
    (a.time||'99:99').padStart(5,'0').localeCompare((b.time||'99:99').padStart(5,'0'))||a.name.localeCompare(b.name,'ja'))
}
async function json(file,fallback){
  try{return JSON.parse(await fs.readFile(file,'utf8'))}
  catch(e){if(e.code==='ENOENT')return fallback;throw e}
}
// Older glass book versions omit reservationCount. Never match on a name alone.
async function fillCounts(root,date,byName){
  if(![...byName.values()].some(g=>g.reservationCount==null))return
  const history=await json(path.join(root,'cocktail-to-excel','recent-exports.json'),[]).catch(()=>[])
  if(!Array.isArray(history))return
  const matches=new Map()
  for(const entry of history){
    if(!Array.isArray(entry?.records))continue
    for(const row of entry.records){
      if(!Array.isArray(row))continue
      const [label,time,count,name,account]=row.map(v=>String(v??'').trim())
      const g=byName.get(name)
      if(!g||g.reservationCount!=null||!time||time!==g.time||account!==(g.account||'')||!count)continue
      const m=label.normalize('NFKC').replace(/\s/g,'').match(/^(?:(\d{4})[年.\/-])?(\d{1,2})[月.\/-](\d{1,2})日?$/)
      if(!m)continue
      const year=m[1]||new Date(entry.savedAt).getFullYear()
      if([year,m[2].padStart(2,'0'),m[3].padStart(2,'0')].join('-')!==date)continue
      if(!matches.has(g))matches.set(g,new Set())
      matches.get(g).add(count.normalize('NFKC').replace(/\s/g,''))
    }
  }
  for(const [g,counts] of matches)if(counts.size===1)g.reservationCount=[...counts][0]
}
async function readToday(root,date){
  const db=path.join(root,'CocktailGlass','groups.json')
  const groups=await json(db,[])
  const link=await json(path.join(root,'CocktailGlassLink.json'),null)
  const byName=new Map(groups.filter(g=>g.date===date).map(g=>[g.name,g]))
  let warning=''
  if(link?.enabled){
    try{
      if(!path.isAbsolute(link.folder))throw Error()
      const files=(await fs.readdir(link.folder)).filter(f=>/^cocktail-glass-\d+-[a-f0-9-]{36}\.(?:json|manual|photo)$/.test(f)).sort()
      for(const file of files){
        const source=path.join(link.folder,file)
        // Only read the first metadata line of photo deliveries, never the embedded image.
        let group
        try{
          if(file.endsWith('.photo')){
            const handle=await fs.open(source,'r')
            try{
              const chunks=[]
              for(let size=0;size<4*1024*1024;){
                const buf=Buffer.alloc(8192)
                const {bytesRead}=await handle.read(buf)
                if(!bytesRead)throw Error()
                const end=buf.subarray(0,bytesRead).indexOf(10)
                chunks.push(buf.subarray(0,end<0?bytesRead:end))
                if(end>=0){group=JSON.parse(Buffer.concat(chunks).toString());break}
                size+=bytesRead
              }
            }finally{await handle.close()}
          }else group=await json(source,null)
        }catch(e){if(e.code!=='ENOENT')warning='一部の連携データを読み込めませんでした。';continue}
        if(!group||group.date!==date||!group.name)continue
        const prior=byName.get(group.name)
        if(prior&&file.endsWith('.manual')&&!group.replace)continue
        byName.set(group.name,{...prior,...group})
      }
    }catch{warning='連携先を開けないため、画像帳に保存済みの予約を表示しています。'}
  }else warning='自動連携はオフです。印刷アプリの「連携設定」でオンにできます。'
  await fillCounts(root,date,byName)
  return {rows:today([...byName.values()],date),warning}
}
function launchRoots(base,key){
  const folder=path.join(base,'apps')
  return [path.join(folder,apps[key].dir),base,folder]
}
async function locate(key,custom,roots){
  if(!Object.hasOwn(apps,key))throw Error('unknown app')
  const {name,pattern}=apps[key]
  if(custom)return (await fs.stat(custom).catch(()=>null))?.isFile()?custom:''
  for(const dir of roots){
    const names=await fs.readdir(dir,{withFileTypes:true}).catch(()=>[])
    const candidates=names.filter(f=>f.isFile()&&(pattern.test(f.name)||f.name===name+'.exe'||f.name===apps[key].unpacked||f.name===apps[key].legacyFile))
    const version=f=>f.name===(apps[key].unpacked||name+'.exe')?'9999':f.name.match(pattern)?.[1]||'0'
    candidates.sort((a,b)=>version(b).localeCompare(version(a),'en',{numeric:true}))
    if(candidates.length)return path.join(dir,candidates[0].name)
  }
  return ''
}
module.exports={title,apps,dateKey,background,today,readToday,launchRoots,locate,json}
