const counter=document.querySelector('#expand span')
function update({rows,served,stale}){
  const pending=rows.filter(r=>!served[r.id]).length
  counter.textContent=stale?'更新待ち':!rows.length?'予約なし':pending?'未提供 '+pending+'組':'全組提供済み'
  counter.classList.toggle('done',!pending&&!stale)
}
const expand=document.querySelector('#expand')
const holdMs=350
let press
function stop(){
  if(!press)return
  clearTimeout(press.timer)
  const {id}=press
  press=null
  expand.classList.remove('moving')
  if(expand.hasPointerCapture(id))expand.releasePointerCapture(id)
}
expand.onpointerdown=e=>{
  if(press||!e.isPrimary||e.button!==0)return
  expand.setPointerCapture(e.pointerId)
  press={id:e.pointerId,x:e.clientX,y:e.clientY,start:e.timeStamp,moving:false}
  press.timer=setTimeout(()=>{
    press.moving=true
    expand.classList.add('moving')
  },holdMs)
}
expand.onpointermove=e=>{
  if(!press?.moving||e.pointerId!==press.id)return
  if(!(e.buttons&1))return stop()
  // Absolute screen coordinates avoid accumulating offsets as the window moves.
  window.cafe.moveToolbar(e.screenX-press.x,e.screenY-press.y)
}
expand.onpointerup=e=>{
  if(!press||e.pointerId!==press.id)return
  const open=!press.moving&&e.timeStamp-press.start<holdMs&&Math.hypot(e.clientX-press.x,e.clientY-press.y)<9
  stop()
  if(open)window.cafe.board()
}
expand.onpointercancel=expand.onlostpointercapture=window.onblur=stop
expand.oncontextmenu=e=>e.preventDefault()
// Keyboard and assistive activation have no pointer sequence.
expand.onclick=e=>{if(e.detail===0)window.cafe.board()}
document.querySelector('#hide').onclick=()=>window.cafe.hideToolbar()
window.cafe.onChange(update)
window.cafe.refresh().then(update).catch(()=>{counter.textContent='更新待ち'})
