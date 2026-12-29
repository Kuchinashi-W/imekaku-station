const {contextBridge,ipcRenderer}=require('electron')
const api={}
for(const channel of ['paths','choose','reset','launch','templates','storeTemplate','removeTemplate','copyDM'])
  api[channel]=(...args)=>ipcRenderer.invoke(channel,...args)
contextBridge.exposeInMainWorld('cafe',api)
