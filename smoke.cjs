const {app,BrowserWindow,shell,dialog}=require('electron')
const path=require('node:path'),fs=require('node:fs'),assert=require('node:assert/strict')
const root=fs.mkdtempSync(path.join(app.getPath('temp'),'cafe-test-'))
for(const key of ['userData','sessionData','appData'])app.setPath(key,root)
const opened=[]
let copied
require('electron').clipboard.writeText=text=>{copied=text}
shell.openPath=async file=>{opened.push(file);return ''}
const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms))
const ready=async check=>{for(let i=0;i<150;i++){if(await check())return;await wait(50)}throw Error('timeout '+check)}
const windows=[]
app.on('browser-window-created',(_,w)=>{
 w.hide()
 w.webContents.setBackgroundThrottling(false)
 w.webContents.on('console-message',(_,d)=>console.log(d.message))
 windows.push(w)
})
const run=(win,s)=>win.webContents.executeJavaScript(s)
const shot=async(w,name)=>{
 await wait(180)
 const pic=await w.webContents.capturePage()
 fs.mkdirSync(path.join(__dirname,'artifacts'),{recursive:true})
 fs.writeFileSync(path.join(__dirname,'artifacts',name+'.png'),pic.toPNG())
}
require('./main.cjs')
;(async()=>{
 await ready(()=>windows[0]&&windows[0].webContents.getURL().includes('mode=home'))
 const [home]=windows
 assert.equal(await run(home,"document.querySelectorAll('article').length"),0)
 const files=await run(home,'cafe.paths()')
 for(const key of Object.keys(files))console.log(key,files[key].file)

 if(process.platform==='win32'){
   const ps=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe')
   const testTitle='ImeKaku Focus Test '+process.pid
   home.setTitle(testTitle)
   const result=await require('node:util').promisify(require('node:child_process').execFile)(ps,['-NoProfile','-NonInteractive','-ExecutionPolicy','Bypass','-File',path.join(__dirname,'focus.ps1'),testTitle],{windowsHide:true})
   assert.match(result.stdout.trim(),/^(focused|running)$/)
   home.hide()
   console.log('PASS Windows focus helper')
 }
 for(const key of ['print','glass']){
   if(files[key].file)await run(home,"cafe.launch('"+key+"')")
 }
 assert.equal(opened.length,['print','glass'].filter(k=>files[k].file).length)
 await shot(home,'launcher')
 assert.equal(await run(home,'document.title'),'イメカク作業ツールまとめアプリ')
 const dm=cmd=>run(home,cmd)
 await dm("document.querySelector('#dm-open').onclick()")
 await dm("document.querySelector('#dm-save').onclick()")
 assert.ok(await dm("document.querySelector('#dm-status').classList.contains('error')"))
 await dm("document.querySelector('#dm-name').value='予約のご案内';document.querySelector('#dm-body').value='〇〇様\\nご予約ありがとうございます。';document.querySelector('#dm-save').onclick()")
 await dm("document.querySelector('#dm-body').value='青山様\\nご予約ありがとうございます。';document.querySelector('#dm-copy').onclick()")
 assert.equal(copied,'青山様\nご予約ありがとうございます。')
 assert.equal(await dm("(async()=> (await cafe.templates())[0].body)()"),'〇〇様\nご予約ありがとうございます。')
 await shot(home,'dm')
 await dm("document.querySelector('#dm-new').click();document.querySelector('#dm-name').value='受付';document.querySelector('#dm-body').value='テスト';document.querySelector('#dm-save').onclick()")
 await dm("document.querySelector('#dm-edit').click();document.querySelector('#dm-body').value='テスト2';document.querySelector('#dm-save').onclick()")
 assert.equal(JSON.parse(fs.readFileSync(path.join(root,'station.json'))).templates[1].body,'テスト2')
 await dm("window.confirm=()=>true;document.querySelector('#dm-edit').click();document.querySelector('#dm-delete').onclick()")
 assert.equal(await dm("document.querySelector('#dm-list').length"),1)
 assert.equal(await dm("document.querySelector('#dm-body').value"),'〇〇様\nご予約ありがとうございます。')
 await dm("document.querySelector('#dm-close').click()")
 console.log('PASS DM register, multiline copy, preserve original, edit and delete')

 assert.equal(windows.length,1)
 assert.ok(await run(home,"!window.cafe.board&&!document.querySelector('#board')"))
 home.close()
})().catch(e=>{console.error(e);app.exit(1)})
setTimeout(()=>app.exit(2),60000)
