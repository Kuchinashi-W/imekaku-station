const {contextBridge,ipcRenderer}=require('electron')
const api={onChange:fn=>ipcRenderer.on('state',(_,state)=>fn(state))}
for(const channel of ['paths','choose','reset','launch','openSeats','saveSeats','served','board','hideToolbar','keepOpen','pin','refresh','templates','storeTemplate','removeTemplate','copyDM'])
  api[channel]=(...args)=>ipcRenderer.invoke(channel,...args)
contextBridge.exposeInMainWorld('cafe',api)
