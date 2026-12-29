const counter=document.querySelector('#expand span')
function update({rows,served,stale}){
  const pending=rows.filter(r=>!served[r.id]).length
  counter.textContent=stale?'更新待ち':!rows.length?'予約なし':pending?'未提供 '+pending+'組':'全組提供済み'
  counter.classList.toggle('done',!pending&&!stale)
}
document.querySelector('#expand').onclick=()=>window.cafe.board()
document.querySelector('#hide').onclick=()=>window.cafe.hideToolbar()
window.cafe.onChange(update)
window.cafe.refresh().then(update).catch(()=>{counter.textContent='更新待ち'})
