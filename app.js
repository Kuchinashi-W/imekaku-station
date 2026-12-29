const $=selector=>document.querySelector(selector)
const api=window.cafe,small=new URLSearchParams(location.search).get('mode')==='board'
if(small){
  document.body.classList.add('small')
  document.title='本日の予約 ｜ イメカク作業ツールまとめアプリ'
}
function el(tag,text,cls){
  const n=document.createElement(tag)
  if(text!==undefined)n.textContent=text
  if(cls)n.className=cls
  return n
}
let timer
function notify(text){
  if(!text)return
  clearTimeout(timer)
  $('#message').textContent=text
  $('#message').hidden=false
  timer=setTimeout(()=>$('#message').hidden=true,4200)
}
window.addEventListener('unhandledrejection',()=>notify('処理に失敗しました。設定と保存先をご確認ください。'))
function tick(){
  const now=new Date()
  $('#clock').textContent=now.toLocaleTimeString('ja-JP',{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
  $('#date').textContent=now.toLocaleDateString('ja-JP',{month:'long',day:'numeric',weekday:'short'})
}
tick()
setInterval(tick,1000)
for(const button of document.querySelectorAll('[data-app]'))button.onclick=async()=>{
  button.disabled=true
  try{notify(await api.launch(button.dataset.app))}
  finally{button.disabled=false}
}
function paths(data){
  $('#files').replaceChildren()
  for(const [key,app] of Object.entries(data)){
    const row=el('div'),info=el('div')
    info.append(el('b',app.name),el('p',app.file||'起動ファイルを選んでください'))
    const pick=el('button','選択…')
    pick.onclick=async()=>paths(await api.choose(key))
    row.append(info,pick)
    if(app.custom){
      const auto=el('button','自動検出')
      auto.onclick=async()=>paths(await api.reset(key))
      row.append(auto)
    }
    $('#files').append(row)
  }
}
$('#settings').onclick=async()=>{paths(await api.paths());$('#prefs').showModal()}
$('#board').onclick=()=>api.board()
$('#keep-open').onclick=async()=>render(await api.keepOpen())
$('#pin').onclick=async()=>render(await api.pin())
$('#refresh').onclick=async()=>{render(await api.refresh());notify('予約一覧を更新しました。')}
const expanded=new Set()
let state,content,foldDate
function groupRow(group){
  const {id,name,time,account,items,shared}=group
  const served=state.served[id]===true
  const row=el('article',undefined,served?'served':'')
  row.dataset.id=id
  row.classList.toggle('current',selectedId===id)
  const bar=el('div',undefined,'reservation')
  const toggle=el('button',undefined,'toggle')
  const panel=el('div',undefined,'drinks')
  panel.id='cups-'+id
  toggle.setAttribute('aria-controls',panel.id)
  toggle.setAttribute('aria-expanded',String(expanded.has(id)))
  panel.hidden=!expanded.has(id)
  const details=el('span',undefined,'guest')
  details.append(el('b',name),el('small',headText(group)+'・'+cupText(group)))
  toggle.append(el('time',time||'未定'),details)
  if(account)toggle.append(el('small',account))
  const genres=[...new Set([...items.map(item=>item.genre),shared].filter(Boolean)
    .flatMap(text=>text.split(' / ')).map(value=>value.trim()).filter(Boolean))]
  if(genres.length){
    const summary=el('span',genres.join(' ／ '),'genre-summary')
    summary.title=summary.textContent
    toggle.append(summary)
  }
  toggle.onclick=()=>{
    if(autoOpened&&autoOpened!==id){
      expanded.delete(autoOpened)
      const previous=document.getElementById('cups-'+autoOpened)
      if(previous){
        previous.hidden=true
        previous.closest('article').querySelector('.toggle').setAttribute('aria-expanded','false')
      }
    }
    autoOpened=null
    highlight(id)
    if(panel.hidden)expanded.add(id)
    else expanded.delete(id)
    panel.hidden=!panel.hidden
    toggle.setAttribute('aria-expanded',String(!panel.hidden))
    updateFold()
  }
  const check=el('input')
  check.type='checkbox'
  check.checked=served
  check.setAttribute('aria-label',name+' 提供済み')
  const label=el('label')
  label.append(check,'提供済み')
  check.onchange=async()=>{
    check.disabled=true
    try{render(await api.served(id,check.checked))}
    catch{check.checked=served;notify('提供状況を保存できませんでした。')}
    finally{check.disabled=false}
  }
  bar.append(toggle,label)
  row.append(bar,panel)
  if(shared)panel.append(el('div','グループのジャンル　'+shared,'shared'))
  for(const [i,item] of items.entries()){
    const line=el('div',undefined,'grid cup')
    line.append(el('span',(i+1)+'杯目','ordinal'),el('span',item.genre||'—'),el('b',item.character||'—'))
    const bg=el('div')
    bg.append(el('span',item.background||'—',item.background?'badge':'muted'))
    line.append(bg)
    panel.append(line)
  }
  if(!items.length&&!shared)panel.append(el('div','—','shared'))
  return row
}
function updateFold(){
  $('#fold').hidden=!state.rows.length
  $('#fold').textContent=expanded.size?'すべて閉じる':'すべて開く'
}
$('#fold').onclick=()=>{
  autoOpened=null
  const openAll=!expanded.size
  expanded.clear()
  if(openAll)for(const row of state.rows)expanded.add(row.id)
  content=null
  render(state)
}
function render(data){
  state=data
  const {rows,served,top,warning,stale,date}=data
  const done=rows.filter(g=>served[g.id]).length
  $('#totals').replaceChildren(el('b',(small?'':'本日の予約　')+rows.length+'組'),el('span','未提供 '+(rows.length-done)+'組'))
  if(!small)return
  if(date!==foldDate){autoOpened=null;selectedId=null;expanded.clear();foldDate=date}
  $('#keep-open').hidden=!top
  $('#keep-open').setAttribute('aria-pressed',String(!!data.keepOpen))
  $('#keep-open').textContent=data.keepOpen?'✓ 固定中・解除':'大きいまま固定'
  $('#pin').setAttribute('aria-pressed',String(top))
  $('#pin span').textContent=top?'最前面 ON':'最前面 OFF'
  $('#warning').textContent=warning
  $('#empty').hidden=rows.length>0||!!stale
  const key=JSON.stringify([rows,served,data.seats])
  if(content!==key){
    const present=new Set(rows.map(r=>r.id))
    for(const id of expanded)if(!present.has(id))expanded.delete(id)
    if(!present.has(autoOpened))autoOpened=null
    const ordered=rows.slice().sort((a,b)=>Number(!!served[a.id])-Number(!!served[b.id]))
    $('#groups').replaceChildren(...ordered.map(groupRow))
    drawFloor()
    content=key
    updateFold()
  }
  $('#refresh').textContent=stale?'↻ 再読み込み':'自動更新中　↻ 今すぐ更新'
}
api.onChange(render)
api.refresh().then(render)
