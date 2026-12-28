function seatEditor(root,data,commit,close){
  const draft={},cards=new Map(),tiles=new Map()
  const node=(tag,cls,text)=>{
    const n=document.createElement(tag)
    n.className=cls
    if(text!==undefined)n.textContent=text
    return n
  }
  const label=n=>n===9?'テーブル前':n===10?'テーブル奥':'C'+n
  let selected,dragged
  const header=node('div','ed-head')
  header.append(node('b','','座席変更モード'),node('span','','「完成」で予約一覧に反映します'))
  const floor=node('div','ed-map')
  const guide=node('div','ed-guide')
  guide.append(node('b','','グループを席へドラッグ'),node('span','','カウンターは人数分の連席を取ります。'),node('span','','席を移すときは、新しい席へドラッグします。'))
  const instructions=guide.lastChild
  floor.append(guide)
  const status=node('div','ed-status')
  status.setAttribute('role','status')
  const list=node('div','ed-list')
  const bottom=node('div','ed-bottom')
  const cancel=node('button','','キャンセル'),finish=node('button','ed-finish','完成')
  cancel.onclick=close
  const clearAll=node('button','ed-all','全て解除')
  clearAll.onclick=()=>{
    for(const entry of Object.values(draft))entry.places=[]
    selected=null
    paint('全ての席を外しました。「完成」を押すまで元の配置は変わりません。')
  }
  bottom.append(clearAll,node('span','','「解除」は席だけを外します。'),cancel,finish)
  root.replaceChildren(header,floor,status,list,bottom)
  const owner=n=>data.rows.find(g=>draft[g.id].places.includes(n))
  const count=g=>draft[g.id].people??g.people
  const cups=g=>g.cups?g.cups+'杯':'杯数不明'
  const hint='グループ名をクリックしてから席をクリックしても配置できます。'
  function divided(g){
    const p=draft[g.id].places
    return p.length>1&&(Math.max(...p)>8||Math.max(...p)-Math.min(...p)+1!==p.length)||
      p.length>0&&p.every(n=>n<=8)&&p.length!==(count(g)||1)
  }
  function paint(message=hint){
    const splitting=selected&&draft[selected.id].split
    guide.children[1].hidden=!!splitting
    instructions.textContent=splitting?'席を1つずつ追加。選択済みの席を押すと外れます。':'新しい席に置くと、元の席から移動します。'
    status.textContent=message
    for(const [n,tile] of tiles){
      const g=owner(n)
      tile.classList.toggle('occupied',!!g)
      tile.classList.toggle('chosen',!!g&&g===selected)
      tile.classList.toggle('seat-done',!!g&&!!data.served[g.id])
      tile.draggable=!!g
      tile.replaceChildren(node('span','',label(n)),node('b','',g?g.name:'＋'))
      if(g)tile.append(node('span','',(divided(g)?'計':'')+(n>8?(count(g)?count(g)+'名':'人数未入力')+'・':'')+cups(g)))
      if(g&&data.served[g.id])tile.append(node('small','done-tag','提供済み'))
    }
    for(const [g,card] of cards){
      const places=draft[g.id].places
      card.querySelector('.ed-split').checked=draft[g.id].split
      card.classList.toggle('chosen',selected===g)
      card.querySelector('.ed-loc').textContent=places.map(label).join('・')||'未配置'
      card.querySelector('.ed-clear').hidden=!places.length
    }
  }
  function plan(g,n){
    if(!g)return []
    if(draft[g.id].split||n>8)return !owner(n)||owner(n)===g?[n]:[]
    const size=count(g)||1
    for(let start=n;start>=Math.max(1,n-size+1);start--){
      if(start+size>9)continue
      const range=Array.from({length:size},(_,i)=>start+i)
      if(range.every(k=>!owner(k)||owner(k)===g))return range
    }
    return []
  }
  function askSplit(g,n){
    const dialog=node('dialog','ed-confirm')
    const actions=node('div','ed-actions')
    const together=node('button','ed-together','まとめて配置')
    const ok=node('button','ed-ok','OK')
    const cancel=node('button','','キャンセル')
    actions.append(ok,together,cancel)
    dialog.append(node('span','',g.name+'　'+count(g)+'名'),node('h3','','複数の座席に分けますか？'),
      node('p','','OKでこのグループの「座席を分ける」にチェックし、選んだ席を追加します。'),actions)
    root.append(dialog)
    dialog.onclose=()=>dialog.remove()
    cancel.onclick=()=>dialog.close()
    together.onclick=()=>{dialog.close();place(g,n,true,true)}
    ok.onclick=()=>{dialog.close();draft[g.id].split=true;place(g,n,true,true)}
    dialog.showModal()
    ok.focus()
  }
  function place(g,n,drop=false,confirmed=false){
    if(!g)return paint('先に下のグループを選んでください。')
    if(owner(n)&&owner(n)!==g)return paint('別のグループが使用中です。')
    if(!confirmed&&!draft[g.id].split&&count(g)>=5)return askSplit(g,n)
    const range=plan(g,n)
    if(!range.length)return paint('連席が足りません。「座席を分ける」で席を個別に選べます。')
    if(draft[g.id].split){
      const p=draft[g.id].places
      if(!p.includes(n))p.push(n)
      else if(!drop)p.splice(p.indexOf(n),1)
      p.sort((a,b)=>a-b)
      selected=g
      return paint(g.name+'　→　'+(p.map(label).join('・')||'未配置'))
    }
    draft[g.id].places=range
    selected=g
    paint(g.name+'　→　'+range.map(label).join('・')+(!count(g)&&n<=8?'　人数未入力のため1席を仮配置しました。':''))
  }
  function clearPreview(){
    for(const tile of tiles.values())tile.classList.remove('preview','blocked')
  }
  function source(button,get){
    button.draggable=true
    button.ondragstart=ev=>{
      dragged=get()
      if(!dragged)return ev.preventDefault()
      ev.dataTransfer.setData('text/plain',dragged.id)
      ev.dataTransfer.effectAllowed='move'
    }
    button.ondragend=()=>{dragged=null;clearPreview()}
  }
  for(const n of [9,10,8,7,6,5,4,3,2,1]){
    const tile=node('button','ed-tile'+(n>8?' ed-table':''))
    tile.dataset.seat=n
    tiles.set(n,tile)
    source(tile,()=>owner(n))
    tile.onclick=()=>{
      if(!selected&&owner(n)){selected=owner(n);paint(selected.name+' の移動先を選んでください。')}
      else place(selected,n)
    }
    tile.ondragover=ev=>{
      if(!dragged)return
      ev.preventDefault()
      clearPreview()
      const range=plan(dragged,n)
      ev.dataTransfer.dropEffect='move'
      if(!range.length)tile.classList.add('blocked')
      for(const k of range)tiles.get(k).classList.add('preview')
    }
    tile.ondragleave=ev=>{if(!tile.contains(ev.relatedTarget))clearPreview()}
    tile.ondrop=ev=>{
      ev.preventDefault()
      clearPreview()
      if(dragged)place(dragged,n,true)
      dragged=null
    }
    floor.append(tile)
  }
  for(const g of data.rows){
    const saved=data.seats[g.id]
    const entry=draft[g.id]={places:[...(saved?.places||[])],people:saved?.people??null}
    entry.split=saved?.split??divided(g)
    const card=node('div','ed-card')
    cards.set(g,card)
    const button=node('button','ed-grab')
    button.append(node('span','ed-grip','⠿'),node('time','',g.time||'未定'),node('b','',g.name),node('span','',cups(g)))
    source(button,()=>g)
    button.onclick=()=>{selected=g;paint(g.name+' の席を選んでください。')}
    card.append(button)
    {
      const field=node('input','ed-field')
      Object.assign(field,{type:'number',min:1,max:9999,placeholder:'人数',value:count(g)||'',required:!!g.people})
      field.setAttribute('aria-label',g.name+' の人数')
      field.oninput=()=>{
        entry.people=Number(field.value)===g.people?null:Number(field.value)||null
        if(!entry.split&&field.value&&field.validity.valid&&entry.places.every(n=>n<=8)&&entry.places.length&&entry.places.length===Math.max(...entry.places)-Math.min(...entry.places)+1){
          const range=plan(g,Math.min(...entry.places))
          entry.places=range
          if(!range.length)return paint('連席が足りないため、配置を外しました。新しい席を選んでください。')
        }
        paint()
      }
      const wrap=node('label','ed-count')
      wrap.append(field,' 名')
      card.append(wrap)
    }
    const mode=node('label','ed-mode')
    const split=node('input','ed-split')
    split.type='checkbox'
    split.onchange=()=>{
      entry.split=split.checked
      selected=g
      paint(g.name+(entry.split?' の席を1つずつ選んでください。':' の新しい配置先を選んでください。'))
    }
    mode.append(split,'座席を分ける')
    card.append(mode)
    const clear=node('button','ed-clear','解除')
    clear.onclick=()=>{entry.places=[];selected=null;paint()}
    card.append(node('span','ed-loc'),clear)
    list.append(card)
  }
  finish.onclick=async()=>{
    for(const field of list.querySelectorAll('input'))if(!field.reportValidity())return
    finish.disabled=cancel.disabled=true
    try{
      if(await commit(data.date,draft))return close()
      paint('予約が変更されました。一度閉じてから、再度開いてください。')
    }catch{paint('保存できませんでした。もう一度お試しください。')}
    finish.disabled=cancel.disabled=false
  }
  paint()
}
