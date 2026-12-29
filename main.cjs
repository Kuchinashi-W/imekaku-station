const {app,BrowserWindow,ipcMain,dialog,shell,screen,clipboard,Menu}=require('electron')
const path=require('node:path')
const fs=require('node:fs')
const run=require('node:util').promisify(require('node:child_process').execFile)
const {title,apps,dateKey,readToday,launchRoots,locate,json}=require('./station.cjs')
if(!app.requestSingleInstanceLock()){app.quit();return}
const folder=app.getPath('appData')
const settings=path.join(app.getPath('userData'),'station.json')
const base=process.env.PORTABLE_EXECUTABLE_DIR||(app.isPackaged?path.dirname(process.execPath):__dirname)
let home,board,options,live,last='',loading
let pinned=true,quitting=false,keepOpen=false
let toolbar,collapseTimer,barOrigin
function reveal(win){
  if(!win||win.isDestroyed())return
  if(win.isMinimized())win.restore()
  win.show()
  win.focus()
}
app.on('second-instance',()=>{reveal(home);if(board?.isVisible())reveal(board)})
app.on('before-quit',()=>{quitting=true})
function save(next){
  fs.mkdirSync(path.dirname(settings),{recursive:true})
  fs.writeFileSync(settings+'.tmp',JSON.stringify(next))
  fs.renameSync(settings+'.tmp',settings)
  options=next
}
function templateHandler(channel,fn){
  ipcMain.handle(channel,(event,...args)=>{
    if(event.sender!==home?.webContents&&event.sender!==board?.webContents)throw Error('Invalid window')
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
function publish(){
  const snapshot={...live,seats:options.seats,served:options.served,top:pinned,keepOpen}
  const value=JSON.stringify(snapshot)
  if(value!==last){
    last=value
    for(const win of [home,board,toolbar])if(win&&!win.isDestroyed())win.webContents.send('state',snapshot)
  }
  return snapshot
}
async function refresh(){
  if(loading)return loading
  loading=(async()=>{
    const date=dateKey(new Date())
    if(options.date!==date)save({...options,date,seats:{},served:{}})
    try{live={date,...await readToday(folder,date)}}
    catch{live={date,rows:live?.date===date?live.rows:[],warning:'最新の予約を読み込めませんでした。自動で再試行します。',stale:true}}
    return publish()
  })()
  try{return await loading}finally{loading=null}
}
ipcMain.handle('refresh',refresh)
let editor
ipcMain.handle('openSeats',event=>{
  if(event.sender!==board?.webContents)return
  if(editor)return reveal(editor)
  const area=screen.getDisplayMatching(board.getBounds()).workArea
  editor=new BrowserWindow({parent:board,modal:true,alwaysOnTop:pinned,
    width:Math.min(900,area.width),height:Math.min(760,area.height),minWidth:620,minHeight:480,
    icon:path.join(__dirname,'assets','station.png'),backgroundColor:'#f5f4ed',autoHideMenuBar:true,
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true}})
  editor.removeMenu()
  editor.on('closed',()=>{editor=null})
  editor.webContents.on('will-navigate',e=>e.preventDefault())
  editor.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  editor.loadFile('editor.html')
})
ipcMain.handle('saveSeats',async(event,date,draft)=>{
  await refresh()
  if(event.sender!==editor?.webContents||date!==options.date||live.stale||
    live.rows.length!==Object.keys(draft).length)return false
  const seats={},used=new Set()
  for(const {id} of live.rows){
    if(!Object.hasOwn(draft,id))return false
    const {places,people,split}=draft[id]
    if(typeof split!=='boolean')return false
    if(!Array.isArray(places)||(people!==null&&(!Number.isInteger(people)||people<1||people>9999)))return false
    for(const n of places){
      if(!Number.isInteger(n)||n<1||n>10||used.has(n))return false
      used.add(n)
    }
    seats[id]={places,people,split}
  }
  save({...options,seats})
  publish()
  return true
})
ipcMain.handle('served',(_,id,value)=>{
  if(options.date!==dateKey(new Date())||!live?.rows.some(r=>r.id===id)||typeof value!=='boolean')return refresh()
  save({...options,served:{...options.served,[id]:value}})
  return publish()
})
function makeWindow(small){
  const area=screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
  const boardWidth=Math.min(760,Math.round(area.width*.52))
  const sideBySide=area.width>=1030
  const width=small?(sideBySide?boardWidth:Math.min(600,area.width)):Math.min(sideBySide?area.width-boardWidth-36:area.width,940)
  const height=Math.min(area.height,small?710:width<800?664:536)
  const x=small?area.x+area.width-width-10:area.x+12
  const y=area.y+Math.min(18,area.height-height)
  const win=new BrowserWindow({title:small?'本日の予約 ｜ '+title:title,icon:path.join(__dirname,'assets','station.png'),autoHideMenuBar:true,backgroundColor:'#f5f4ee',
    webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,nodeIntegration:false,contextIsolation:true},
    show:!small,width,height,minWidth:small?390:440,minHeight:300,x:Math.max(area.x,x),y,
    alwaysOnTop:small&&pinned})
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
  win.loadFile('index.html',{query:{mode:small?'board':'home'}})
  return win
}
function collapseBoard(){
  if(!pinned||keepOpen||editor||quitting||!board||!toolbar)return
  const bounds=board.getBounds()
  const area=screen.getDisplayMatching(bounds).workArea
  const [w,h]=toolbar.getSize()
  const right=bounds.x+bounds.width/2>=area.x+area.width/2
  toolbar.setPosition(
    Math.max(area.x,Math.min(bounds.x+(right?bounds.width-w:0),area.x+area.width-w)),
    Math.max(area.y,Math.min(bounds.y,area.y+area.height-h)))
  barOrigin=toolbar.getBounds()
  board.hide()
  toolbar.showInactive()
}
function expandBoard(){
  clearTimeout(collapseTimer)
  if(editor)return reveal(editor)
  if(toolbar.isVisible()){
    const bar=toolbar.getBounds()
    toolbar.hide()
    if(barOrigin&&(bar.x!==barOrigin.x||bar.y!==barOrigin.y)&&!board.isMaximized()){
      const area=screen.getDisplayMatching(bar).workArea
      const [w,h]=board.getSize()
      const right=bar.x+bar.width/2>=area.x+area.width/2
      board.setBounds({
        x:Math.max(area.x,Math.min(bar.x+(right?bar.width-w:0),area.x+area.width-w)),
        y:Math.max(area.y,Math.min(bar.y,area.y+area.height-h)),
        width:Math.min(w,area.width),height:Math.min(h,area.height)
      })
    }
  }
  reveal(board)
}
function createToolbar(){
  const win=new BrowserWindow({width:272,height:42,frame:false,show:false,resizable:false,
    minimizable:false,maximizable:false,fullscreenable:false,alwaysOnTop:true,skipTaskbar:true,
    backgroundColor:'#103f3c',title:'本日の予約',webPreferences:{
      preload:path.join(__dirname,'preload.cjs'),sandbox:true,contextIsolation:true}})
  win.webContents.on('will-navigate',e=>e.preventDefault())
  win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  win.on('close',event=>{
    if(quitting||home.isDestroyed())return
    event.preventDefault()
    board.close()
  })
  win.on('closed',()=>{toolbar=null})
  win.loadFile('toolbar.html')
  return win
}
function showBoard(){
  if(board)return expandBoard()
  board=makeWindow(true)
  toolbar=createToolbar()
  toolbar.webContents.once('did-finish-load',()=>{if(!board?.isVisible())collapseBoard()})
  board.on('focus',()=>clearTimeout(collapseTimer))
  board.on('blur',()=>{
    clearTimeout(collapseTimer)
    collapseTimer=setTimeout(()=>{
      if(board?.isVisible()&&!board.isFocused()&&!board.isMinimized())collapseBoard()
    },180)
  })
  board.on('close',event=>{
    if(quitting||home.isDestroyed())return
    // Keep the open group, scroll position and unfinished DM in this window.
    event.preventDefault()
    clearTimeout(collapseTimer)
    toolbar?.hide()
    keepOpen=false
    pinned=false
    board.setAlwaysOnTop(false)
    board.hide()
    if(live)publish()
  })
  board.on('closed',()=>{board=null})
}
ipcMain.handle('board',showBoard)
ipcMain.handle('hideToolbar',event=>{
  if(event.sender===toolbar?.webContents)board.close()
})
ipcMain.handle('keepOpen',event=>{
  if(event.sender===board?.webContents&&pinned)keepOpen=!keepOpen
  return publish()
})
ipcMain.handle('pin',()=>{
  keepOpen=false
  pinned=!pinned
  board?.setAlwaysOnTop(pinned)
  return publish()
})
app.whenReady().then(async()=>{
  app.setName(title)
  app.setAppUserModelId("jp.kuchinashi.imekaku.station")
  const previous=path.join(folder,'探偵カフェ イメカク作業アプリ','station.json')
  const config=await json(settings,null)??await json(previous,{})
  options={paths:{},seats:{},served:{},templates:[],...config}
  delete options.top
  delete options.progress
  home=makeWindow(false)
  showBoard()
  home.on('closed',()=>app.quit())
  setInterval(()=>refresh().catch(()=>{}),5000)
}).catch(()=>{dialog.showErrorBox(title,'設定を読み込めませんでした。');app.quit()})
