const {app,BrowserWindow,ipcMain,dialog,shell,screen,clipboard,Menu}=require('electron')
const path=require('node:path')
const fs=require('node:fs')
const run=require('node:util').promisify(require('node:child_process').execFile)
const {title,apps,launchRoots,locate,json}=require('./station.cjs')
if(!app.requestSingleInstanceLock()){app.quit();return}
const folder=app.getPath('appData')
const settings=path.join(app.getPath('userData'),'station.json')
const base=process.env.PORTABLE_EXECUTABLE_DIR||(app.isPackaged?path.dirname(process.execPath):__dirname)
let home,options
function reveal(win){
  if(!win||win.isDestroyed())return
  if(win.isMinimized())win.restore()
  win.show()
  win.focus()
}
app.on('second-instance',()=>reveal(home))
function save(next){
  fs.mkdirSync(path.dirname(settings),{recursive:true})
  fs.writeFileSync(settings+'.tmp',JSON.stringify(next))
  fs.renameSync(settings+'.tmp',settings)
  options=next
}
function templateHandler(channel,fn){
  ipcMain.handle(channel,(event,...args)=>{
    if(event.sender!==home?.webContents)throw Error('Invalid window')
    return fn(...args)
  })
}
templateHandler('templates',()=>options.templates)
function originalIndex(original){
  const index=options.templates.findIndex(t=>t.id===original.id)
  const current=options.templates[index]
  if(!current||current.name!==original.name||current.body!==original.body)throw Error('Template changed')
  return index
}
templateHandler('storeTemplate',({original,name,body})=>{
  const id=original?.id
  name=name.trim()
  if(!name||name.length>100||!body.trim())throw Error('Invalid template')
  if(options.templates.some(t=>t.id!==id&&t.name===name))throw Error('Template changed')
  const templates=options.templates.slice()
  const item={id:id||require('node:crypto').randomUUID(),name,body}
  if(id){
    templates[originalIndex(original)]=item
  }else templates.push(item)
  save({...options,templates})
  return item
})
templateHandler('removeTemplate',original=>{
  const index=originalIndex(original)
  save({...options,templates:options.templates.filter((_,i)=>i!==index)})
})
templateHandler('copyDM',text=>{
  if(typeof text!=='string'||!text.trim())throw Error('Empty message')
  clipboard.writeText(text)
})
const launching=new Set(),recent=new Map()
function resolveApp(key){
  if(!Object.hasOwn(apps,key))throw Error('Unknown application')
  const roots=launchRoots(base,key)
  if(!app.isPackaged){
    const dist=path.resolve(__dirname,'..',apps[key].dir,'dist')
    if(key==='display')roots.push(path.join(dist,'win-unpacked'))
    roots.push(dist)
  }
  return locate(key,options.paths[key],roots)
}
async function allPaths(){
  const result={}
  for(const key of Object.keys(apps))result[key]={file:await resolveApp(key),custom:!!options.paths[key],name:apps[key].name}
  return result
}
async function pick(key){
  if(!Object.hasOwn(apps,key))return
  const chosen=await dialog.showOpenDialog(home,{title:apps[key].name+' の起動ファイルを選ぶ',properties:['openFile'],filters:[{name:'Windows アプリ',extensions:['exe']}]})
  const file=chosen.filePaths[0]
  if(!chosen.canceled&&file&&path.extname(file).toLowerCase()==='.exe'){
    save({...options,paths:{...options.paths,[key]:file}})
    return file
  }
}
ipcMain.handle('paths',allPaths)
ipcMain.handle('choose',async(_,key)=>{await pick(key);return allPaths()})
ipcMain.handle('reset',(_,key)=>{
  const paths={...options.paths}
  delete paths[key]
  save({...options,paths})
  return allPaths()
})
ipcMain.handle('launch',async(_,key)=>{
  if(!Object.hasOwn(apps,key)||launching.has(key))return ''
  launching.add(key)
  try{
    const name=apps[key].name
    if(key==='display'){
      const ps=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
      const script=path.join(__dirname,'focus.ps1').replace('app.asar'+path.sep,'app.asar.unpacked'+path.sep)
      const {stdout}=await run(ps,['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',script,name],{windowsHide:true,timeout:9000})
      if(stdout.trim()==='focused')return '背景アプリを手前に表示しました。'
      if(stdout.trim()!=='closed')return '背景アプリは起動中です。タスクバーから開けます。'
    }
    if(Date.now()-(recent.get(key)||0)<12000)return '起動中です。少しお待ちください。'
    const file=await resolveApp(key)||await pick(key)
    if(!file)return '起動ファイルは「アプリ設定」からも選べます。'
    const error=await shell.openPath(file)
    if(error)return '起動できません。「アプリ設定」で起動ファイルをご確認ください。'
    recent.set(key,Date.now())
    return name+' を開きます。'
  }catch{
    return key==='display'?'背景アプリを確認できませんでした。タスクバーをご確認ください。':'アプリを開けませんでした。設定とファイルを確認してください。'
  }finally{launching.delete(key)}
})
function makeWindow(){
  const area=screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
  const width=Math.min(940,area.width),height=Math.min(area.height,width<800?620:480)
  const win=new BrowserWindow({title,icon:path.join(__dirname,'assets','station.png'),autoHideMenuBar:true,backgroundColor:'#f5f4ee',
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,nodeIntegration:false,contextIsolation:true},
    width,height,minWidth:440,minHeight:300})
  win.removeMenu()
  win.webContents.on('context-menu',(_,p)=>{
    if(!p.isEditable)return
    Menu.buildFromTemplate([
      {role:'undo',label:'元に戻す',enabled:p.editFlags.canUndo},
      {type:'separator'},
      {role:'cut',label:'切り取り',enabled:p.editFlags.canCut},
      {role:'copy',label:'コピー',enabled:p.editFlags.canCopy},
      {role:'paste',label:'貼り付け'},
      {role:'selectAll',label:'すべて選択'}
    ]).popup({window:win})
  })
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.loadFile('index.html',{query:{mode:'home'}})
  return win
}
app.whenReady().then(async()=>{
  app.setName(title)
  app.setAppUserModelId("jp.kuchinashi.imekaku.station")
  const previous=path.join(folder,'探偵カフェ イメカク作業アプリ','station.json')
  const config=await json(settings,null)??await json(previous,{})
  options={paths:{},templates:[],...config}
  delete options.top
  delete options.progress
  home=makeWindow()
  home.on('closed',()=>app.quit())
}).catch(()=>{dialog.showErrorBox(title,'設定を読み込めませんでした。');app.quit()})
