const $=id=>document.getElementById(id),say=t=>$('msg').textContent=t;
let cfg,selected,rec,streams=[],ctx,writes,discard,ms=0,since=0,busy=false;
const elapsed=()=>ms+(since?Date.now()-since:0);
const clock=s=>[s/3600,s/60%60,s%60].map(n=>String(Math.floor(n)).padStart(2,'0')).join(':');
function el(tag,props,...kids){const e=Object.assign(document.createElement(tag),props);e.append(...kids);return e}
const run=f=>async(...a)=>{try{await f(...a)}catch(e){say(e.message)}};
function page(p){document.querySelectorAll('section').forEach(s=>s.classList.toggle('on',s.id===p));
 document.querySelectorAll('nav button').forEach(b=>b.classList.toggle('on',b.dataset.p===p));
 if(p==='home'||p==='library')library();if(p==='record')sources()}
document.querySelectorAll('[data-p]').forEach(b=>b.onclick=()=>page(b.dataset.p));
const sources=run(async()=>{if(rec)return;const list=await api.sources();if(!list.some(s=>s.id===selected))selected=list[0]?.id;
 $('sources').replaceChildren(...list.map(s=>el('div',{className:'card'+(s.id===selected?' on':''),tabIndex:0,onclick(){if(rec)return;selected=s.id;[...$('sources').children].forEach(c=>c.classList.remove('on'));this.classList.add('on')}},el('img',{src:s.thumb,alt:''}),s.name)))});
const library=run(async()=>{const list=await api.list();
 const card=f=>{const info=el('small',{},`${new Date(f.date).toLocaleString()}, ${(f.size/1048576).toFixed(1)} MB, ${f.name.split('.').pop().toUpperCase()}`);
  const v=el('video',{src:f.url,preload:'metadata',controls:true});v.onloadedmetadata=()=>{if(isFinite(v.duration))info.append(', '+clock(v.duration))};
  const b=(t,fn)=>el('button',{textContent:t,onclick:run(fn)});
  return el('div',{className:'card'},v,el('div',{},f.name),info,el('div',{},b('Play',()=>api.play(f.name)),b('Show file',()=>api.show(f.name)),b('Delete',async()=>{v.removeAttribute('src');v.load();await api.remove(f.name);library()}),...(f.name.endsWith('.webm')?[b('Convert to MP4',()=>convert(f.name))]:[])))};
 for(const [id,items] of [['all',list],['recent',list.slice(0,3)]])$(id).replaceChildren(...(items.length?items.map(card):[el('p',{},'No recordings yet. Your saved videos will appear here.')]))});
async function convert(name,secs){say('Converting to MP4…');await api.convert(name,secs);say('Saved as MP4.');library()}
api.on('progress',p=>say(`Converting to MP4: ${p}%`));
const micStream=()=>navigator.mediaDevices.getUserMedia({audio:cfg.micId?{deviceId:{exact:cfg.micId}}:true});
function cleanup(){streams.forEach(s=>s.getTracks().forEach(t=>t.stop()));streams=[];ctx?.close();ctx=null}
function ui(){const on=!!rec,paused=rec?.state==='paused';$('start').disabled=on||busy;for(const i of ['pause','stop','discard'])$(i).disabled=!on;
 $('pause').textContent=paused?'Resume':'Pause';$('state').textContent=on?(paused?'Paused':'● Recording'):busy?'Working…':'Ready';document.body.classList.toggle('live',on&&!paused)}
async function start(){if(rec||busy)return;if(!selected)await sources();busy=true;ui();say('');
 try{await api.select(selected);const h=cfg.res==='native'?undefined:+cfg.res;
  const video={frameRate:{ideal:+cfg.fps,max:+cfg.fps},...(h&&{height:{max:h},width:{max:h*16/9}})};
  const screen=await navigator.mediaDevices.getDisplayMedia({video,audio:cfg.sys});streams=[screen];
  const audio=[];if(cfg.sys){if(screen.getAudioTracks().length)audio.push(screen);else say('System audio is unavailable. Recording without it.')}
  if(cfg.mic)try{const m=await micStream();streams.push(m);audio.push(m)}catch{say('Microphone unavailable. Recording without it.')}
  const tracks=[...screen.getVideoTracks()];
  if(audio.length){ctx=new AudioContext();const d=ctx.createMediaStreamDestination();audio.forEach(a=>ctx.createMediaStreamSource(a).connect(d));tracks.push(...d.stream.getAudioTracks())}
  await api.begin();writes=Promise.resolve();discard=false;ms=0;
  rec=new MediaRecorder(new MediaStream(tracks),{mimeType:'video/webm;codecs=vp8,opus',videoBitsPerSecond:cfg.res==='720'?5e6:1e7});
  rec.ondataavailable=e=>{if(e.data.size)writes=writes.then(async()=>api.chunk(await e.data.arrayBuffer())).catch(x=>{say('Could not write to disk: '+x.message);stop()})};
  rec.onstop=finish;screen.getVideoTracks()[0].onended=()=>stop();rec.start(1000);since=Date.now()}
 catch(e){cleanup();rec=null;await api.end(true).catch(()=>{});say('Could not start recording: '+e.message)}
 busy=false;ui()}
async function finish(){const secs=elapsed()/1000;since=0;ms=secs*1000;busy=true;rec=null;ui();cleanup();
 try{await writes;const name=await api.end(discard);if(!discard)await convert(name,secs);else say('Recording discarded.')}catch(e){say(e.message)}
 busy=false;ui();library()}
function stop(){if(rec&&rec.state!=='inactive')rec.stop()}
function pause(){if(!rec)return;if(rec.state==='recording'){rec.pause();ms=elapsed();since=0}else{rec.resume();since=Date.now()}ui()}
$('start').onclick=start;$('stop').onclick=stop;$('pause').onclick=pause;$('refresh').onclick=sources;
$('discard').onclick=()=>{if(confirm('Discard this unfinished recording?')){discard=true;stop()}};
api.on('key',k=>k==='pause'?pause():rec?stop():start());
setInterval(()=>$('time').textContent=clock(elapsed()/1000),250);
function show(){for(const k of ['res','fps','micId'])$(k).value=cfg[k];$('mic').checked=cfg.mic;$('sys').checked=cfg.sys;$('dir').textContent=cfg.folder;
 $('status').textContent=`Microphone ${cfg.mic?'on':'off'}. System audio ${cfg.sys?'on':'off'}. ${cfg.res==='native'?'Native resolution':cfg.res+'p'} at ${cfg.fps} FPS.`}
async function mics(){const d=(await navigator.mediaDevices.enumerateDevices()).filter(x=>x.kind==='audioinput');
 $('micId').replaceChildren(el('option',{value:''},d.length?'Windows default':'No microphone found'),...d.filter(x=>x.deviceId!=='default').map((x,i)=>el('option',{value:x.deviceId},x.label||'Microphone '+(i+1))));show()}
for(const k of ['res','fps','mic','sys','micId'])$(k).onchange=async e=>{cfg=await api.settings({[k]:e.target.type==='checkbox'?e.target.checked:e.target.value});show()};
$('change').onclick=async()=>{cfg=await api.folder();show()};$('open').onclick=()=>api.openFolder();
$('test').onclick=run(async()=>{const s=await micStream(),c=new AudioContext(),a=c.createAnalyser(),d=new Uint8Array(a.fftSize);c.createMediaStreamSource(s).connect(a);
 const t=setInterval(()=>{a.getByteTimeDomainData(d);$('level').value=Math.max(...d)-128},50);setTimeout(()=>{clearInterval(t);s.getTracks().forEach(x=>x.stop());c.close();$('level').value=0},5000)});
(async()=>{cfg=await api.settings();await mics();navigator.mediaDevices.ondevicechange=mics;page('home')})();
