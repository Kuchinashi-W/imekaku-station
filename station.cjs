const fs=require('node:fs/promises')
const path=require('node:path')
const title='イメカク作業ツールまとめアプリ'
const apps={
 print:{name:'イメカク印刷お助けアプリ',legacyFile:'カクテル印刷お助けアプリ.exe',dir:'cocktail-to-excel',pattern:/^(?:CocktailPrintHelper|CocktailRecords)-(\d+\.\d+\.\d+)\.exe$/i},
 glass:{unpacked:'CocktailGlass.exe',name:'グラス作成画像帳',legacyFile:'グラス画像帳.exe',dir:'cocktail-glass',pattern:/^CocktailGlass-(\d+\.\d+\.\d+)\.exe$/i},
 display:{name:'画像ならべ〜るfor探カフェ',dir:'displayimage',pattern:/^(?:画像ならべ〜るfor探カフェ|displayimage|GazoNaraberu)(?:-(\d+\.\d+\.\d+)(?:-Windows-x64)?)?\.exe$/i}
}
async function json(file,fallback){
  try{return JSON.parse(await fs.readFile(file,'utf8'))}
  catch(e){if(e.code==='ENOENT')return fallback;throw e}
}

function launchRoots(base,key){
  const folder=path.join(base,'apps')
  return [path.join(folder,apps[key].dir),base,folder]
}
async function locate(key,custom,roots){
  if(!Object.hasOwn(apps,key))throw Error('unknown app')
  const {name,pattern}=apps[key]
  if(custom){
    if((await fs.stat(custom).catch(()=>null))?.isFile())return custom
    if(key==='print'&&path.basename(custom)===apps.print.legacyFile){
      const renamed=path.join(path.dirname(custom),name+'.exe')
      if((await fs.stat(renamed).catch(()=>null))?.isFile())return renamed
    }
    return ''
  }
  for(const dir of roots){
    const names=await fs.readdir(dir,{withFileTypes:true}).catch(()=>[])
    const candidates=names.filter(f=>f.isFile()&&(pattern.test(f.name)||f.name===name+'.exe'||f.name===apps[key].unpacked||f.name===apps[key].legacyFile))
    const version=f=>f.name===(apps[key].unpacked||name+'.exe')?'9999':f.name.match(pattern)?.[1]||'0'
    candidates.sort((a,b)=>version(b).localeCompare(version(a),'en',{numeric:true}))
    if(candidates.length)return path.join(dir,candidates[0].name)
  }
  return ''
}
module.exports={title,apps,launchRoots,locate,json}
