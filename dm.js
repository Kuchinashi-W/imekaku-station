if(small){
  const quick=$('#dm-open')
  quick.id='dm-quick'
  quick.querySelector('small').remove()
  quick.lastElementChild.remove()
  $('#pin').before(quick)
}
{
  const modal=$('#dm'),list=$('#dm-list'),nameField=$('#dm-name'),body=$('#dm-body')
  let templates=[],current,editing=false,original=null,baseline='',busy=false
  function status(text,error=false){
    $('#dm-status').textContent=text
    $('#dm-status').classList.toggle('error',error)
  }
  function snapshot(){
    return JSON.stringify([editing?nameField.value:'',body.value])
  }
  function canLeave(){
    return !busy&&(snapshot()===baseline||confirm('保存していない変更を破棄しますか？'))
  }
  function mode(edit,item){
    editing=edit
    original=item
    $('#dm-use').hidden=$('#dm-copy-actions').hidden=edit
    $('#dm-register').hidden=$('#dm-save-actions').hidden=!edit
    $('#dm-heading').textContent=edit?item?'テンプレート原文を編集':'DMテンプレートを登録':'DMテンプレート'
    $('#dm-label').textContent=edit?'登録する原文':'コピーする文面'
    $('#dm-save').textContent=item?'原文を保存':'登録する'
    $('#dm-delete').hidden=!item
    nameField.value=item?.name||''
    body.value=item?.body||''
    baseline=snapshot()
    status('')
    modal.scrollTop=0
    if(edit)nameField.focus()
    else body.focus()
  }
  function selectTemplate(id){
    current=templates.find(t=>t.id===id)||templates[0]
    list.replaceChildren(...templates.map(t=>new Option(t.name,t.id)))
    if(current)list.value=current.id
    mode(!current,current)
  }
  function closeDM(){
    if(!canLeave())return
    modal.close()
    body.value=''
    nameField.value=''
  }
  $('#dm-open, #dm-quick').onclick=async()=>{
    templates=await api.templates()
    modal.showModal()
    selectTemplate(current?.id)
  }
  modal.oncancel=e=>{e.preventDefault();closeDM()}
  $('#dm-close').onclick=closeDM
  window.addEventListener('beforeunload',event=>{
    if(modal.open&&!canLeave()){event.preventDefault();event.returnValue=false}
  })
  list.onchange=()=>{
    if(canLeave())selectTemplate(list.value)
    else list.value=current.id
  }
  $('#dm-new').onclick=()=>{if(canLeave())mode(true,null)}
  $('#dm-edit').onclick=()=>{if(canLeave())mode(true,current)}
  $('#dm-back').onclick=()=>{
    if(!templates.length)return closeDM()
    if(canLeave())selectTemplate(current?.id)
  }
  $('#dm-reset').onclick=()=>{if(canLeave())selectTemplate(current.id)}
  nameField.oninput=body.oninput=()=>status('')
  async function action(fn){
    if(busy)return
    busy=true
    body.readOnly=nameField.readOnly=true
    try{await fn()}
    catch(error){
      status(error.message.includes('Template changed')
        ?'別の画面で登録内容が変わりました。文面を控えてから、開き直してください。'
        :'処理に失敗しました。もう一度お試しください。',true)
    }
    finally{busy=false;body.readOnly=nameField.readOnly=false}
  }
  $('#dm-save').onclick=()=>action(async()=>{
    const name=nameField.value.trim()
    if(!name||!body.value.trim())return status('テンプレート名と本文を入力してください。',true)
    if(templates.some(t=>t.name===name&&t.id!==original?.id))return status('同じ名前が登録済みです。別の名前にしてください。',true)
    const item=await api.storeTemplate({original,name,body:body.value})
    templates=await api.templates()
    selectTemplate(item.id)
    status('原文を保存しました。宛名などを書き換えてコピーできます。')
  })
  $('#dm-delete').onclick=()=>action(async()=>{
    if(!confirm('「'+original.name+'」を削除しますか？'))return
    await api.removeTemplate(original)
    templates=await api.templates()
    selectTemplate()
    status('テンプレートを削除しました。')
  })
  $('#dm-copy').onclick=()=>action(async()=>{
    if(!body.value.trim())return status('コピーする文章を入力してください。',true)
    await api.copyDM(body.value)
    baseline=snapshot()
    status('コピーしました。XのDMに貼り付けてください。')
  })
}
