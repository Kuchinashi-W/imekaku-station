const {test}=require('node:test')
const assert=require('node:assert/strict')
const path=require('node:path'),os=require('node:os'),fs=require('node:fs/promises')
const {launchRoots,locate}=require('./station.cjs')
async function temp(t){
  const root=await fs.mkdtemp(path.join(os.tmpdir(),'cafe-test-'))
  t.after(()=>fs.rm(root,{recursive:true,force:true}))
  return root
}
test('バージョン順と明示的な起動先を優先する',async t=>{
  const root=await temp(t)
  for(const file of ['CocktailGlass-0.1.9.exe','CocktailGlass-0.1.12.exe','displayimage-0.4.0-Windows-x64.exe','画像ならべ〜るfor探カフェ.exe'])await fs.writeFile(path.join(root,file),'')
  assert.equal(path.basename(await locate('glass',null,[root])),'CocktailGlass-0.1.12.exe')
  assert.equal(path.basename(await locate('display',null,[root])),'画像ならべ〜るfor探カフェ.exe')
  assert.equal(await locate('glass',path.join(root,'gone.exe'),[root]),'')
})
test('各アプリを独立したフォルダから起動し、旧版と手動指定にも対応',async t=>{
  const root=await temp(t)
  for(const [key,folder,exe] of [['print','cocktail-to-excel','イメカク印刷お助けアプリ.exe'],['glass','cocktail-glass','CocktailGlass.exe'],['display','displayimage','画像ならべ〜るfor探カフェ.exe']]){
    const dest=path.join(root,'apps',folder)
    await fs.mkdir(dest,{recursive:true})
    const file=path.join(dest,exe)
    const old=path.join(root,exe)
    await fs.writeFile(file,'')
    await fs.writeFile(old,'')
    assert.equal(await locate(key,null,launchRoots(root,key)),file)
    assert.equal(await locate(key,old,launchRoots(root,key)),old)
    await fs.unlink(file)
    assert.equal(await locate(key,null,launchRoots(root,key)),old)
  }
})

test('印刷アプリの旧exeにも対応し、併存時は新しい名称を優先する',async t=>{
  const root=await temp(t)
  const old=path.join(root,'カクテル印刷お助けアプリ.exe')
  const current=path.join(root,'イメカク印刷お助けアプリ.exe')
  await fs.writeFile(old,'')
  assert.equal(await locate('print',null,[root]),old)
  await fs.writeFile(current,'')
  assert.equal(await locate('print',null,[root]),current)
})
test('手動指定の旧印刷exeが消えた場合のみ同じフォルダの改名版へ引き継ぐ',async t=>{
  const root=await temp(t)
  const old=path.join(root,'カクテル印刷お助けアプリ.exe')
  const current=path.join(root,'イメカク印刷お助けアプリ.exe')
  await fs.writeFile(current,'')
  assert.equal(await locate('print',old,[]),current)
  assert.equal(await locate('print',path.join(root,'missing.exe'),[root]),'')
  await fs.writeFile(old,'')
  assert.equal(await locate('print',old,[]),old)
})
