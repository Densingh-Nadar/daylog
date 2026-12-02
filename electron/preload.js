const {contextBridge,ipcRenderer}=require('electron');
const names=['day','range','tasks','saveTask','deleteTask','toggle','carryList','carry','dismissCarry','getNote','saveNote','getSettings','setSetting','exportCsv','backup','restore'];
contextBridge.exposeInMainWorld('daylog',Object.fromEntries(names.map(n=>[n,(a)=>ipcRenderer.invoke('db:'+n,a)])));
