const $=selector=>document.querySelector(selector)
const api=window.cafe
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
