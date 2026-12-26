const {app,BrowserWindow,ipcMain,desktopCapturer,session,dialog,shell,globalShortcut}=require('electron');
const fs=require('fs'),path=require('path'),{spawn}=require('child_process'),{pathToFileURL}=require('url');
const ffmpeg=require('ffmpeg-static').replace('app.asar','app.asar.unpacked');
let win,cfg,sourceId,rec=null,converting=0;
const cfgFile=()=>path.join(app.getPath('userData'),'settings.json');
function load(){cfg={folder:path.join(app.getPath('videos'),'M Capture'),res:'1080',fps:30,mic:true,sys:true,micId:''};
 try{Object.assign(cfg,JSON.parse(fs.readFileSync(cfgFile())))}catch{}}
const save=()=>fs.writeFileSync(cfgFile(),JSON.stringify(cfg));
function file(name){if(path.basename(name)!==name||!/\.(mp4|webm)$/i.test(name))throw Error('Invalid file');return path.join(cfg.folder,name)}
function handle(n,f){ipcMain.handle(n,(e,...a)=>f(...a))}
app.whenReady().then(()=>{load();
 win=new BrowserWindow({width:1100,height:740,minWidth:860,minHeight:600,backgroundColor:'#0b1224',icon:path.join(__dirname,'assets/icon.png'),autoHideMenuBar:true,
  webPreferences:{preload:path.join(__dirname,'preload.js'),contextIsolation:true,nodeIntegration:false,backgroundThrottling:false}});
 win.loadFile('index.html');
 session.defaultSession.setDisplayMediaRequestHandler(async(req,cb)=>{
  const s=(await desktopCapturer.getSources({types:['screen','window']})).find(x=>x.id===sourceId);
  if(!s)return cb({});cb({video:s,...(req.audioRequested&&{audio:'loopback'})})});
 globalShortcut.register('Control+Shift+R',()=>win.webContents.send('key','toggle'));
 globalShortcut.register('Control+Shift+P',()=>win.webContents.send('key','pause'));
 win.on('close',e=>{if((rec||converting)&&dialog.showMessageBoxSync(win,{type:'warning',buttons:['Keep open','Quit'],cancelId:0,message:'A recording or conversion is in progress. Quit anyway? The WebM original is kept.'})===0)e.preventDefault()});
});
app.on('window-all-closed',()=>app.quit());
handle('settings',p=>{if(p){for(const k of ['res','fps','mic','sys','micId'])if(k in p)cfg[k]=p[k];save()}return cfg});
handle('folder',async()=>{const r=await dialog.showOpenDialog(win,{properties:['openDirectory','createDirectory']});if(!r.canceled){cfg.folder=r.filePaths[0];save()}return cfg});
handle('openFolder',()=>{fs.mkdirSync(cfg.folder,{recursive:true});return shell.openPath(cfg.folder)});
handle('sources',async()=>(await desktopCapturer.getSources({types:['screen','window'],thumbnailSize:{width:240,height:135}})).map(s=>({id:s.id,name:s.name,thumb:s.thumbnail.toDataURL()})));
handle('select',id=>{sourceId=String(id)});
handle('begin',()=>{fs.mkdirSync(cfg.folder,{recursive:true});const d=fs.statfsSync(cfg.folder);
 if(d.bavail*d.bsize<1e9)throw Error('Less than 1 GB free. Free up space or change the folder.');
 const name='Recording '+new Date().toISOString().slice(0,19).replace(/:/g,'-')+'.webm';
 fs.writeFileSync(file(name),'');rec=name;win.setContentProtection(true);return name});
handle('chunk',buf=>fs.promises.appendFile(file(rec),Buffer.from(buf)));
handle('end',discard=>{const n=rec;rec=null;win.setContentProtection(false);if(discard)fs.rmSync(file(n),{force:true});return n});
handle('convert',(name,secs)=>new Promise((res,rej)=>{
 const src=file(name),out=src.replace(/\.webm$/i,'.mp4'),tmp=src+'.part.mp4';let log='';converting++;
 const p=spawn(ffmpeg,['-y','-i',src,'-c:v','libx264','-preset','veryfast','-crf','22','-pix_fmt','yuv420p','-vf','scale=trunc(iw/2)*2:trunc(ih/2)*2','-r',String(cfg.fps),'-c:a','aac','-b:a','160k','-movflags','+faststart',tmp],{windowsHide:true});
 p.stderr.on('data',d=>{log=(log+d).slice(-2000);const m=/time=(\d+):(\d+):([\d.]+)/.exec(d);if(m&&secs)win.webContents.send('progress',Math.min(99,Math.round((m[1]*3600+m[2]*60+ +m[3])/secs*100)))});
 p.on('error',e=>{converting--;rej(e)});
 p.on('close',c=>{converting--;if(c===0){fs.renameSync(tmp,out);fs.rmSync(src);res()}else{fs.rmSync(tmp,{force:true});rej(Error('MP4 conversion failed. The WebM original is kept. '+log.slice(-200)))}})}));
handle('list',()=>{try{return fs.readdirSync(cfg.folder).filter(n=>/\.(mp4|webm)$/i.test(n)&&!n.endsWith('.part.mp4')&&n!==rec).map(n=>{const s=fs.statSync(file(n));return{name:n,size:s.size,date:s.mtimeMs,url:pathToFileURL(file(n)).href}}).sort((a,b)=>b.date-a.date)}catch{return[]}});
handle('play',n=>shell.openPath(file(n)));
handle('show',n=>shell.showItemInFolder(file(n)));
handle('remove',async n=>{const r=await dialog.showMessageBox(win,{type:'warning',buttons:['Cancel','Delete'],cancelId:0,message:`Permanently delete "${n}"?`});if(r.response===1)fs.rmSync(file(n))});
