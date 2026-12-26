const {contextBridge,ipcRenderer:r}=require('electron');
const api={};
for(const n of ['settings','folder','openFolder','sources','select','begin','chunk','end','convert','list','play','show','remove'])api[n]=(...a)=>r.invoke(n,...a);
api.on=(c,f)=>{if(['key','progress'].includes(c))r.on(c,(e,v)=>f(v))};
contextBridge.exposeInMainWorld('api',api);
