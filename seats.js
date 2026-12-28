let selectedId,autoOpened
const seatName=n=>n===9?'テーブル前':n===10?'テーブル奥':'C'+n
const placesOf=g=>state.seats[g.id]?.places||[]
const peopleOf=g=>state.seats[g.id]?.people??g.people??null
const cupText=g=>g.cups?g.cups+'杯':'杯数不明'
const headText=g=>peopleOf(g)?peopleOf(g)+'名':'人数未入力'
const placeText=places=>places.map(seatName).join('・')||'未設定'
function action(text,fn,cls){
  const button=el('button',text,cls)
  button.onclick=fn
  return button
}
function highlight(id){
  selectedId=id
  for(const a of document.querySelectorAll('#groups article'))a.classList.toggle('current',a.dataset.id===id)
  drawFloor()
}
function drawFloor(){
  const box=$('#floor')
  box.hidden=!state.rows.length
  const g=state.rows.find(r=>r.id===selectedId)

  const map=Array(11)
  for(const r of state.rows){
    for(const n of placesOf(r))map[n]=r
  }
  const grid=el('div',undefined,'floor-grid')
  const info=el('div',undefined,'floor-info')
  grid.append(info)
  info.append(el('b','座席表'),action('座席を変更する',()=>api.openSeats(),'assign'))
  function seat(n,end=n){
    const r=map[n],table=n>8
    const title=seatName(n)+(end===n?'':' – '+seatName(end))
    const tile=action('',()=>{
      if(r){
        if(autoOpened&&autoOpened!==r.id){
          expanded.delete(autoOpened)
          autoOpened=null
        }
        if(!expanded.has(r.id))autoOpened=r.id
        expanded.add(r.id)
        selectedId=r.id
        content=null
        render(state)
        $('#cups-'+r.id).closest('article').scrollIntoView({block:'nearest'})
      }
    },'place '+(r?(r===g?'active':'taken'):'free')+(table?' table':''))
    tile.dataset.seat=n
    if(!r)tile.disabled=true
    tile.append(el('span',title),el('b',r?r.name:'空席'))
    if(r){
      const multiple=placesOf(r).length>n-end+1
      tile.append(el('strong',(multiple?'計':'')+(table?headText(r)+'・':'')+cupText(r)))
    }
    if(r&&state.served[r.id]){
      tile.classList.add('seat-done')
      tile.append(el('small','提供済み','done-tag'))
    }
    if(!table&&end!==n)tile.style.gridColumn='span '+(n-end+1)
    grid.append(tile)
  }
  seat(9);seat(10)
  grid.append(el('div',undefined,'rail'))
  for(let n=8;n>=1;){
    let end=n
    while(end>1&&map[n]&&map[n]===map[end-1])end--
    seat(n,end)
    n=end-1
  }
  box.replaceChildren(grid)
}
