'use strict';
const $ = id => document.getElementById(id);
let csrf='',library={media:[],trash:[],devices:[],jobs:[]},selected=null,view='playback',accountKey='';
let refreshing=false,uploading=false,uploadId=null,pairDeviceCount=null,listSignature='';
let queueOrder=[],queueChecked=new Set(),queueInitialized=false,queueSignature='',queueCustomized=false;
let quickPlayVisible=false,sizeSwitching=false,controlling=false;
const BOTTLE_ASSET={url:'/bottle-voyage/amber-passage-800x1280-26s.mp4',fileName:'amber-passage-800x1280-26s.mp4',title:'琥珀航线 · 瓶中帆船（26秒竖版）',bytes:12745799,width:800,height:1280,sha256:'08a0172f54d6dd40a599a25683fa75ec641de86d9d58ddd8c5bd7c4211dd5a38'};
let bottleImport=null,bottleSend=null,bottleMessage='',bottleProgress=null,bottleJobId='';
let bottleLiveOperation=null,bottleLiveAttempted=false;
const liveInfo={bottle:{},threegs:{}};
const outputSizes=['800x1280','1280x800'];
const viewTitles={playback:'屏幕播放管理',all:'全部素材',video:'视频素材',image:'图片素材',manage:'删除与恢复内容',bottle:'琥珀航线 · 瓶中世界',threegs:'ThreeGS 体验'};
const marked=new Set();
const labels={ready:'可用',error:'处理失败',processing:'等待或正在制作',queued:'等待处理',waiting_assistant:'等待处理端上线',receiving:'接收中',deleted:'已删除',deleting:'正在删除设备文件',delete_error:'设备删除未完成',restoring:'正在恢复设备文件',restore_error:'设备恢复未完成'};
async function api(path,body){
  const r=await fetch(path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json','X-CSRF-Token':csrf}:{},body:body?JSON.stringify(body):undefined});
  const value=await r.json();
  if(!r.ok){if(r.status===401&&csrf)expireSession();throw Error(value.error||'请求失败');}return value;
}
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>{$('toast').hidden=true;},5500);}
function ask(message){return new Promise(resolve=>{const previous=document.activeElement;$('confirmation-message').textContent=message;$('confirmation').hidden=false;$('confirmation-cancel').focus();function finish(answer){$('confirmation').hidden=true;$('confirmation').onkeydown=null;previous?.focus();resolve(answer);}$('confirmation-ok').onclick=()=>finish(true);$('confirmation-cancel').onclick=()=>finish(false);$('confirmation').onkeydown=e=>{if(e.key==='Escape')finish(false);if(e.key==='Tab'){e.preventDefault();(document.activeElement===$('confirmation-cancel')?$('confirmation-ok'):$('confirmation-cancel')).focus();}};});}
function device(){return library.devices.find(d=>d.id===$('devices').value);}
function deviceReady(){return device()?.online===true&&device()?.status?.connected===true;}
// Older USB assistants did not report transport; retain their existing behavior.
function deviceTransport(){return device()?.status?.transport==='wifi'?'wifi':device()?'usb':'wifi';}
function processingMessage(){return deviceTransport()==='wifi'?'原文件已保留，等待屏幕接收或处理。屏幕联网后会自动继续。':'原文件已保留，等待连接助手接收或处理。助手在线后会自动继续。';}
function busy(){return controlling||library.jobs.some(j=>j.device===device()?.id&&['queued','running'].includes(j.state));}
function size(bytes){return (Number(bytes||0)/1024/1024).toFixed(1)+' MB';}
function itemInfo(item){return (item.kind==='image'?'图片':'视频')+(Number(item.width)>0&&Number(item.height)>0?' · '+item.width+' × '+item.height:'')+(item.kind==='video'&&Number(item.duration)>0?' · '+Number(item.duration).toFixed(1)+' 秒':'')+' · '+size(item.bytes);}
function fromPath(path){return library.media.find(m=>m.id===path?.split('/').pop()?.replace(/^cloud-/,'').replace(/\.(mp4|png)$/,'')||(m.legacy_remote&&m.legacy_remote===path));}
function currentItem(){return library.media.find(m=>m.id===device()?.status?.mediaId)||fromPath(device()?.status?.path);}
function currentIds(){return [currentItem()?.id,device()?.status?.paused,device()?.status?.loopWaiting];}
function element(tag,text,className){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;}
function clearPreview(){selected=null;quickPlayVisible=false;renderQuickPlay();$('preview').pause();$('preview').removeAttribute('src');$('preview').load();$('preview').hidden=true;$('preview-image').hidden=true;$('preview-image').removeAttribute('src');$('preview-empty').hidden=false;$('selected-title').textContent='预览下一段画面';$('selected-detail').textContent='';$('selected-meta').textContent='';}
function choose(item,userInitiated=true){
  if(item.state!=='ready')return;clearPreview();selected=item.id;if(accountKey)localStorage.setItem(accountKey+':selected',selected);$('selected-title').textContent=item.title;$('selected-detail').textContent=item.detail||'';$('selected-meta').textContent=itemInfo(item);$('preview-empty').hidden=true;
  const image=item.kind==='image';$('preview-image').hidden=!image;$('preview').hidden=image;
  $('preview').closest('.preview').classList.toggle('landscape',Number(item.width)>Number(item.height));
  if(image)$('preview-image').src='/api/media/'+item.id+'/image';else $('preview').src='/api/media/'+item.id+'/video';if(userInitiated)quickPlayVisible=true;renderLists();renderDevice();
}
function setView(next){if(!Object.hasOwn(viewTitles,next))next='playback';if(next!=='bottle'){cancelBottleSend('已退出创作室，自动发送已取消；已导入的视频会保留。');bottleLiveAttempted=false;}if(bottleLiveOperation&&bottleLiveOperation.view!==next)stopBottleLive('已离开场景，实时同步已停止。');view=next;history.replaceState(null,'','#'+next);listSignature='';renderLists();renderDevice();}
function renderThreeGS(){
  const active=view==='threegs'&&Boolean(csrf);
  $('threegs-studio').hidden=!active;
  const frame=$('threegs-scene');
  if(active&&!frame.dataset.loaded){frame.src='/threegs-viewer/index.html?v=catalog-2';frame.dataset.loaded='true';}
  if(!active&&frame.dataset.loaded){frame.removeAttribute('src');delete frame.dataset.loaded;}
  if(active){renderSceneDevicePicker('threegs-device');renderThreeGSLive();}
}
function renderLists(){
  for(const type of ['all','video','image'])$('count-'+type).textContent=library.media.filter(m=>type==='all'||m.kind===type).length;
  $('count-trash').textContent=library.trash.length;
  document.querySelectorAll('[data-view]').forEach(node=>{const active=node.dataset.view===view;node.classList.toggle('active',active);node.setAttribute('aria-current',active?'page':'false');});
  $('workspace').dataset.view=view;
  $('page-title').textContent=viewTitles[view];
  $('page-description').textContent=view==='threegs'?'旋转、缩放，观察昆虫的三维标本。':view==='bottle'?'自由操控瓶中世界，让相框实时跟随你的视角。':view==='playback'?'播放、轮播与循环设置，集中管理。':view==='manage'?'设备文件与素材库管理，备份可恢复。':'选择素材，预览后发送到屏幕。';
  const stageView=view==='bottle'||view==='threegs';
  $('browse').hidden=stageView||['manage','playback'].includes(view);$('management').hidden=view!=='manage';$('playback').hidden=view!=='playback';$('current-content').hidden=view!=='playback';document.querySelector('.upload-box').hidden=stageView||view==='playback';
  const layout=document.querySelector('.layout');if(layout)layout.hidden=stageView;
  renderBottleStudio();
  renderThreeGS();
  const signature=JSON.stringify([library.media,library.trash,selected,view,currentIds()]);if(signature===listSignature)return;listSignature=signature;
  if(view==='manage'){renderManagement();return;}
  if(view==='playback'){renderQueue();return;}
  if(stageView)return;
  $('view-title').textContent={all:'全部素材',video:'视频',image:'图片'}[view];const items=library.media.filter(m=>view==='all'||m.kind===view);
  $('count').textContent=items.length+' 项素材';$('empty').hidden=items.length>0;const grid=$('media-grid');grid.replaceChildren();
  for(const item of items){
    const card=element('article',undefined,'media-card'+(selected===item.id?' selected':'')+(currentItem()?.id===item.id?' current':''));const button=element('button',undefined,'media-choice');button.disabled=item.state!=='ready';button.setAttribute('aria-label','预览 '+item.title+(item.detail?'，'+item.detail:''));button.setAttribute('aria-pressed',String(selected===item.id));
    if(item.state==='ready'){const img=element('img');img.src='/api/media/'+item.id+'/thumb';img.alt=item.title;img.loading='lazy';img.classList.toggle('landscape',Number(item.width)>Number(item.height));button.append(img);}else button.append(element('div',labels[item.state]||item.state,'card-placeholder'));
    const meta=element('div',undefined,'media-meta');if(currentItem()?.id===item.id)meta.append(element('span',device()?.status?.paused?'设备已暂停':device()?.status?.kind==='image'?'设备正在展示':'设备正在播放','on-screen'));meta.append(element('strong',item.title),element('small',item.state==='ready'?itemInfo(item):item.error||labels[item.state]));if(item.detail)meta.append(element('small',item.detail));button.append(meta);button.onclick=()=>{choose(item);if(window.matchMedia('(max-width:760px)').matches)setView('playback');};button.dataset.mediaId=item.id;card.append(button);
    if(!item.protected&&['ready','error'].includes(item.state)){const remove=element('button','管理 / 删除','delete');remove.onclick=()=>{if(!marked.has(item.id)&&marked.size>=100){toast('每批最多选择 100 项内容，请先处理当前批次。');setView('manage');return;}marked.add(item.id);setView('manage');};card.append(remove);}grid.append(card);
  }
}
function updateMarked(){
  const eligible=library.media.filter(m=>!m.protected&&['ready','error'].includes(m.state));for(const id of marked)if(!eligible.some(m=>m.id===id))marked.delete(id);
  $('select-all').checked=eligible.length>0&&eligible.every(m=>marked.has(m.id));$('select-all').indeterminate=marked.size>0&&!$('select-all').checked;
  $('delete-selected').textContent='删除选中内容'+(marked.size?'（'+marked.size+'）':'');$('delete-selected').disabled=marked.size===0||marked.size>100||busy()||($('delete-on-device').checked&&!deviceReady());
  document.querySelectorAll('[data-restore-id]').forEach(button=>{const item=library.trash.find(m=>m.id===button.dataset.restoreId);button.disabled=!item||!['deleted','delete_error','restore_error'].includes(item.state)||busy()||($('restore-on-device').checked&&!deviceReady());});
}
function renderManagement(){
  const list=$('manage-list');list.replaceChildren();
  for(const item of library.media){
    const row=element('div',undefined,'manage-row'),input=element('input');input.type='checkbox';input.checked=marked.has(item.id);input.disabled=!!item.protected||!['ready','error'].includes(item.state);input.setAttribute('aria-label','选择 '+item.title);
    input.onchange=()=>{if(input.checked){if(marked.size>=100){input.checked=false;toast('每批最多选择 100 项内容，请分批删除。');return;}marked.add(item.id);}else marked.delete(item.id);updateMarked();};const label=element('label');label.append(input);if(item.state==='ready'){const img=element('img');img.src='/api/media/'+item.id+'/thumb';img.alt='';img.loading='lazy';label.append(img);}const info=element('div');info.append(element('strong',item.title),element('small',item.detail||''),element('small',itemInfo(item)+(item.protected?' · 系统图片保留':' · '+labels[item.state])));label.append(info);row.append(label);list.append(row);
  }
  if(!library.media.length)list.append(element('p','没有可管理的素材','muted'));
  const trash=$('trash-list');trash.replaceChildren();$('trash-count').textContent=library.trash.length+' 项';
  for(const item of library.trash){const row=element('div',undefined,'manage-row'),info=element('div');info.append(element('strong',item.title),element('small',item.detail||''),element('small',itemInfo(item)),element('small',labels[item.state]+(item.deleted_at?' · '+new Date(item.deleted_at*1000).toLocaleString('zh-CN'):'')+' · 备份保留'+(item.error?' · '+item.error:'')));row.append(info);const restore=element('button','恢复');restore.dataset.restoreId=item.id;restore.setAttribute('aria-label','恢复 '+item.title+(item.detail?'，'+item.detail:''));restore.disabled=!['deleted','delete_error','restore_error'].includes(item.state)||busy()||($('restore-on-device').checked&&!deviceReady());restore.onclick=()=>manage([item.id],true);row.append(restore);trash.append(row);}
  if(!library.trash.length)trash.append(element('p','回收站为空','muted'));updateMarked();
}
async function manage(ids,restore=false){
  if(ids.length>100){toast('每批最多选择 100 项内容，请分批操作。');return;}
  const withDevice=$(restore?'restore-on-device':'delete-on-device').checked;if(withDevice&&!deviceReady()){toast('设备离线，可连接后操作，或取消设备选项仅管理素材库。');return;}
  const message=restore?'恢复所选素材'+(withDevice?'并传回设备？':'到素材库？'):'删除 '+ids.length+' 项素材'+(withDevice?'，并删除设备上的对应文件？正在播放的所选内容将停止。':'，仅移入素材库回收站？')+'备份将保留，可从回收站恢复。';if(!await ask(message))return;
  try{await api(restore?'/api/restore':'/api/delete',{mediaIds:ids,deviceId:withDevice?device().id:''});ids.forEach(id=>marked.delete(id));await refresh();toast(withDevice?'设备任务已提交，可查看执行状态。':restore?'已恢复到素材库':'已移入回收站');}catch(e){toast(e.message);}
}
function saveQueue(){queueCustomized=true;if(accountKey)localStorage.setItem(accountKey+':queue',JSON.stringify({order:queueOrder,checked:[...queueChecked]}));queueSignature='';renderQueue();}
function reconcileQueue(){const ids=library.media.filter(m=>m.kind==='video'&&m.state==='ready').map(m=>m.id);if(!queueInitialized||!queueCustomized){queueOrder=ids;queueChecked=new Set(ids.length<=100?ids:[]);queueInitialized=true;}else{queueOrder=queueOrder.filter(id=>ids.includes(id));for(const id of ids)if(!queueOrder.includes(id))queueOrder.push(id);queueChecked=new Set([...queueChecked].filter(id=>ids.includes(id)));}}
function renderQueue(){
  const enabled=deviceReady()&&!busy();$('queue-play').disabled=!enabled||queueChecked.size===0||queueChecked.size>100;$('queue-count').textContent=queueChecked.size+' / '+queueOrder.length+' 段视频'+(queueOrder.length>100?' · 每批最多 100 段':'');$('queue-select-all').disabled=busy();$('queue-select-all').checked=queueOrder.length>0&&queueOrder.every(id=>queueChecked.has(id));$('queue-select-all').indeterminate=queueChecked.size>0&&!$('queue-select-all').checked;
  const key=JSON.stringify([queueOrder,[...queueChecked],selected,currentIds(),library.jobs,enabled]);if(key===queueSignature)return;queueSignature=key;
  const list=$('playback-queue');list.replaceChildren();
  queueOrder.forEach((id,index)=>{const item=library.media.find(m=>m.id===id);if(!item)return;const row=element('div',undefined,'queue-row'+(currentItem()?.id===id?' current':''));const check=element('input');check.type='checkbox';check.checked=queueChecked.has(id);check.disabled=busy();check.setAttribute('aria-label','轮播选择 '+item.title+(item.detail?'，'+item.detail:''));check.onchange=()=>{if(check.checked){if(queueChecked.size>=100){check.checked=false;toast('每个轮播列表最多 100 段视频');return;}queueChecked.add(id);}else queueChecked.delete(id);saveQueue();};row.append(check,element('span',String(index+1),'queue-index'));const select=element('button',undefined,'queue-choice');select.setAttribute('aria-label','预览 '+item.title+(item.detail?'，'+item.detail:''));const img=element('img');img.src='/api/media/'+id+'/thumb';img.alt='';img.loading='lazy';select.append(img);const info=element('div');info.append(element('strong',item.title),element('small',item.detail||itemInfo(item)));if(currentItem()?.id===id)info.append(element('small',device()?.status?.paused?'设备已暂停':'设备正在播放','on-screen'));select.append(info);select.onclick=()=>choose(item);row.append(select);const moves=element('div',undefined,'queue-moves');for(const [label,delta] of [['上移',-1],['下移',1]]){const move=element('button',label);move.setAttribute('aria-label',item.title+' '+label);move.disabled=busy()||index+delta<0||index+delta>=queueOrder.length;move.onclick=()=>{[queueOrder[index],queueOrder[index+delta]]=[queueOrder[index+delta],queueOrder[index]];saveQueue();};moves.append(move);}row.append(moves);list.append(row);});
  if(!queueOrder.length)list.append(element('p','上传视频后，可以在这里管理轮播列表。','muted'));
  const history=$('job-history');history.replaceChildren();const actionNames={play:'视频播放',image:'图片展示',playlist:'自动轮播',pause:'暂停',resume:'继续',stop:'停止',volume:'音量',loop:'循环设置',loopGap:'照片停留',delete:'删除内容',restore:'恢复内容',refresh:'刷新连接',displaySize:'屏幕方向'};
  for(const job of library.jobs){const row=element('div',undefined,'manage-row'),info=element('div');info.append(element('strong',actionNames[job.action]||job.action),element('small',library.media.find(m=>m.id===job.media)?.title||job.result?.error||''));row.append(info,element('span',{queued:'等待执行',running:'正在执行',done:'已完成',error:'未完成'}[job.state]||job.state,'pill'+(job.state==='error'?' error':'')));history.append(row);}if(!library.jobs.length)history.append(element('p','暂无操作记录','muted'));
}
function renderDevice(){
  const d=device(),connected=deviceReady(),pending=busy(),status=d?.status||{},wifi=deviceTransport()==='wifi';
  $('connection-badge').textContent=connected?(wifi?'Wi-Fi 云端连接':'USB 连接'):d?.online?(wifi?'屏幕控制台离线':'USB 未连接'):d?(wifi?'屏幕离线':'助手离线'):'未绑定';$('device-status').textContent=d?(connected?(wifi?'屏幕已通过 Wi-Fi 连接公开平台，保持屏幕供电联网即可。':'USB 连接正常。请保持电脑开机联网、连接助手运行。'):d.online?status.error||(wifi?'屏幕已联网，但本地控制台暂不可用，请在 App 中检查屏幕。':'请用 USB 数据线连接屏幕。'):(wifi?'屏幕离线，请检查供电和 Wi-Fi，恢复连接后刷新。':'连接助手离线，请在电脑运行光帆映射连接助手。')):'先用手机 App 蓝牙配网，再生成云端绑定码，在 App 本地控制台“连接公开平台”中完成绑定。';
  $('preparation-note').textContent=wifi?'屏幕联网后自动制作，原文件保留。':'连接助手运行时自动制作，原文件保留。';$('upload-help').textContent=wifi?'屏幕需保持供电和 Wi-Fi 联网。离线时原文件保留，恢复连接后继续处理。':'USB 方式需要电脑保持开机联网，并用 USB 连接屏幕；助手离线时，素材等待处理。';
  $('header-device').textContent=$('connection-badge').textContent;$('header-device').classList.toggle('error',!connected);if($('device-settings').dataset.device!==String(d?.id||'')){$('device-settings').dataset.device=String(d?.id||'');$('device-settings').open=!d;}
  const choice=library.media.find(m=>m.id===selected);$('send').disabled=!connected||!choice||pending;$('send').textContent=choice?.kind==='image'?'显示这张图片':'发送视频到设备';
  for(const id of ['pause','resume','stop','playlist','loop','photo-gap','save-gap','volume','refresh-device'])$(id).disabled=!connected||pending;
  $('playlist').disabled||=!library.media.some(m=>m.kind==='video'&&m.state==='ready');$('pause').disabled||=status.kind!=='video'||status.paused;$('resume').disabled||=status.kind!=='video'||!status.paused;$('stop').disabled||=status.kind!=='video'&&!status.loopWaiting;$('unpair').hidden=!d;$('refresh-device').disabled=pending;
  if(connected&&!pending){if(typeof status.loop==='boolean')$('loop').checked=status.loop;if(typeof status.loopGapSeconds==='number'){$('photo-gap').checked=status.loopGapSeconds>0;if(status.loopGapSeconds>0&&accountKey&&localStorage.getItem(accountKey+':gap')!==String(status.loopGapSeconds))localStorage.setItem(accountKey+':gap',String(status.loopGapSeconds));if(status.loopGapSeconds>0&&document.activeElement!==$('gap-seconds'))$('gap-seconds').value=status.loopGapSeconds;}if(typeof status.volume==='number'&&document.activeElement!==$('volume'))$('volume').value=status.volume;}
  $('gap-setting').hidden=!$('photo-gap').checked;$('volume-value').textContent=$('volume').value;const current=currentItem();
  const badge=!connected?'未连接':status.loopWaiting?'照片停留中':status.paused?'已暂停':status.kind==='video'?'视频播放中':'图片展示中';$('current-badge').textContent=$('playback-badge').textContent=badge;
  $('current-title').textContent=current?.title||(connected?'设备当前内容未在素材库中':d?'等待屏幕连接':'还没有绑定屏幕');$('current-detail').textContent=(current?.detail||'')+(!connected?(current?' · 最近确认的内容':wifi?'屏幕供电联网且控制台就绪后，才能读取和控制播放。':'电脑运行连接助手并通过 USB 连接屏幕后，才能读取和控制播放。'):'');$('select-current').disabled=!current;
  const readyVideos=library.media.filter(m=>m.kind==='video'&&m.state==='ready');const overPlaylistLimit=readyVideos.length>100;$('playlist').disabled||=overPlaylistLimit;$('playlist-limit-note').hidden=!overPlaylistLimit;$('playlist-batch').hidden=!overPlaylistLimit;$('playlist-status').textContent=status.playlistActive?'自动轮播 · '+(Number(status.playlistIndex||0)+1)+' / '+(status.playlistPaths?.length||0)+' 段视频 · '+(status.loop===false?'播完停止':'持续循环'):'单个素材播放 · 素材库共 '+readyVideos.length+' 段视频';
  $('loop-label').textContent=status.playlistActive?'轮播列表循环':'单视频循环播放';$('playlist').textContent=overPlaylistLimit?'全部轮播超过 100 段上限':status.playlistActive?'重新开始全部视频轮播':'全部视频自动轮播';
  const next=fromPath(status.nextPath);$('photo-gap-note').textContent=status.loopWaiting?'照片还将停留约 '+(status.remainingSeconds??0)+' 秒，随后播放'+(next?'「'+next.title+'」':'下一段视频'):status.loopGapSeconds>0?'循环之间显示背景照片。关闭开关后直接继续视频。':status.repeatInPlace&&status.loop?'单视频持续循环，循环之间不展示照片。':'照片停留已关闭。';
  $('now-playing').textContent=connected?(status.playing?'设备正在播放：':status.paused?'设备已暂停：':status.kind==='image'?'设备正在显示：':'设备当前内容：')+(current?.title||'设备已有内容')+(status.playlistActive?' · 视频轮播':''):'';
  const job=library.jobs.find(j=>j.device===d?.id),stateLabels={queued:wifi?'等待屏幕接收':'等待连接助手接收',running:'正在执行设备操作',done:'设备操作成功',error:'设备操作失败'};$('job-status').textContent=job?stateLabels[job.state]+(job.result?.error?'：'+job.result?.error:''):'';if(view==='manage')updateMarked();if(view==='playback')renderQueue();renderSize();renderQuickPlay();renderBottleStudio();if(view==='threegs')renderThreeGS();
}
async function refresh(){
  if(!csrf||refreshing)return;refreshing=true;
  try{library=await api('/api/library');nameBottleMedia();const old=$('devices').value,ids=library.devices.map(d=>d.id).join(',');if($('devices').dataset.ids!==ids){$('devices').dataset.ids=ids;$('devices').replaceChildren();for(const d of library.devices){const option=element('option',d.name);option.value=d.id;$('devices').append(option);}if(!library.devices.length){const option=element('option','尚未绑定设备');option.value='';$('devices').append(option);}else if(library.devices.some(d=>d.id===old))$('devices').value=old;}
    reconcileQueue();if(selected&&!library.media.some(m=>m.id===selected&&m.state==='ready'))clearPreview();if(!selected){const saved=accountKey&&localStorage.getItem(accountKey+':selected');const first=library.media.find(m=>m.id===saved&&m.state==='ready')||currentItem()||library.media.find(m=>m.state==='ready');if(first)choose(first,false);}const upload=library.media.find(m=>m.id===uploadId);if(upload){$('upload-progress').removeAttribute('value');$('upload-progress').hidden=true;$('upload-message').textContent=upload.state==='ready'?'全屏素材处理完成，可预览并发送。':upload.state==='error'?upload.error||'素材处理失败，请重新上传。':['processing','queued','waiting_assistant'].includes(upload.state)?processingMessage():labels[upload.state]||upload.state;}
    if(pairDeviceCount!==null&&library.devices.length>pairDeviceCount){$('pair-info').hidden=true;$('pair-code').textContent='';$('copy-pair-code').disabled=true;pairDeviceCount=null;}renderLists();renderDevice();
  }catch(e){toast(e.message);}finally{refreshing=false;}
}
async function enter(){const me=await api('/api/me');csrf=me.csrf;accountKey='screen-cloud:'+me.owner;const savedGap=Number(localStorage.getItem(accountKey+':gap'));if(Number.isInteger(savedGap)&&savedGap>=1&&savedGap<=120)$('gap-seconds').value=savedGap;try{const saved=JSON.parse(localStorage.getItem(accountKey+':queue')||'null');if(saved&&Array.isArray(saved.order)&&Array.isArray(saved.checked)){queueOrder=saved.order;queueChecked=new Set(saved.checked.length<=100?saved.checked:[]);queueCustomized=true;queueInitialized=true;}}catch{/* Ignore malformed local preferences. */}$('account-name').textContent=me.name;const savedSize=localStorage.getItem(accountKey+':outputSize');if(outputSizes.includes(savedSize))$('upload-size').value=savedSize;$('login').hidden=true;$('app').hidden=false;const initialView=location.hash.slice(1);view=Object.hasOwn(viewTitles,initialView)?initialView:'playback';await refresh();renderBottleStudio();}
async function control(action,extra={}){if(!deviceReady()){toast('屏幕尚未就绪，请检查连接后重试。');renderDevice();return null;}if(controlling)return null;if(!['refresh','liveStart'].includes(action))stopBottleLive('已切换到相框播放控制。');controlling=true;renderDevice();try{const result=await api('/api/control',{deviceId:device()?.id,action,...extra});await refresh();return result;}catch(e){toast(e.message);await refresh();return null;}finally{controlling=false;renderDevice();}}
document.querySelectorAll('[data-view]').forEach(node=>node.onclick=()=>setView(node.dataset.view));$('devices').onchange=()=>{cancelBottleSend('已切换设备，请重新点击发送。');stopBottleLive('已切换相框。');bottleLiveAttempted=false;renderDevice();};
$('pair-device').onclick=async()=>{try{const p=await api('/api/pair',{});pairDeviceCount=library.devices.length;$('pair-code').textContent=p.code;$('copy-pair-code').disabled=false;$('pair-info').hidden=false;}catch(e){toast(e.message);}};
$('copy-pair-code').onclick=async()=>{const code=$('pair-code').textContent;if(!/^[a-f0-9]{32}$/i.test(code))return;try{if(!navigator.clipboard?.writeText)throw Error('无法自动复制');await navigator.clipboard.writeText(code);toast('云端绑定码已复制，请在 App 本地控制台“连接公开平台”中粘贴。');}catch{toast('请长按或选中上方 32 位云端绑定码复制。');}};
$('unpair').onclick=async()=>{if(!await ask('解除这台设备的绑定？解绑后将无法继续接收当前账号的云端任务。'))return;try{await api('/api/unpair',{deviceId:device().id});await refresh();}catch(e){toast(e.message);}};
function playSelected(){const choice=library.media.find(m=>m.id===selected);if(!choice||!deviceReady()||busy())return;return control(choice.kind==='image'?'image':'play',{mediaId:selected,volume:Number($('volume').value),loop:$('loop').checked});}
$('send').onclick=playSelected;for(const action of ['pause','resume','stop'])$(action).onclick=()=>control(action);
$('playlist').onclick=()=>{if(library.media.filter(m=>m.kind==='video'&&m.state==='ready').length>100){toast('单次轮播最多 100 段视频，请在轮播列表中分批选择。');return;}control('playlist',{volume:Number($('volume').value),loop:$('loop').checked});};$('playlist-batch').onclick=()=>{setView('playback');$('queue-select-all').focus();};$('loop').onchange=()=>control('loop',{loop:$('loop').checked});
$('queue-select-all').onchange=()=>{if($('queue-select-all').checked&&queueOrder.length>100){$('queue-select-all').checked=false;toast('共有 '+queueOrder.length+' 段视频，单次最多选择 100 段，请逐项勾选并分批轮播。');renderQueue();return;}queueChecked=$('queue-select-all').checked?new Set(queueOrder):new Set();saveQueue();};$('queue-play').onclick=()=>control('playlist',{mediaIds:queueOrder.filter(id=>queueChecked.has(id)),volume:Number($('volume').value),loop:$('loop').checked});$('select-current').onclick=()=>{const item=currentItem();if(item)choose(item);};$('show-all').onclick=()=>setView('all');
function saveGap(){const seconds=$('photo-gap').checked?Number($('gap-seconds').value):0;if(!Number.isInteger(seconds)||seconds<0||seconds>120||($('photo-gap').checked&&seconds===0)){toast('停留时间为 1–120 秒');return;}control('loopGap',{seconds});}
$('photo-gap').onchange=()=>{$('gap-setting').hidden=!$('photo-gap').checked;saveGap();};$('save-gap').onclick=saveGap;
$('volume').oninput=()=>{$('volume-value').textContent=$('volume').value;};$('volume').onchange=()=>control('volume',{volume:Number($('volume').value)});$('refresh-device').onclick=()=>deviceReady()?control('refresh'):refresh();
$('select-all').onchange=()=>{const check=$('select-all').checked,eligible=library.media.filter(m=>!m.protected&&['ready','error'].includes(m.state));if(check&&eligible.length>100){toast('共有 '+eligible.length+' 项可删除内容，每批最多选择 100 项，请逐项勾选并分批删除。');updateMarked();return;}marked.clear();if(check)eligible.forEach(m=>marked.add(m.id));listSignature='';renderLists();};$('delete-selected').onclick=()=>manage([...marked]);$('delete-on-device').onchange=updateMarked;$('restore-on-device').onchange=updateMarked;

function renderSize(){
  const d=device(),display=d?.status?.display;
  const actual=outputSizes.includes(display?.size)?display.size:outputSizes.includes(d?.status?.displaySize)?d.status.displaySize:null;
  document.querySelectorAll('[data-size]').forEach(button=>{
    button.setAttribute('aria-pressed',String(actual===button.dataset.size));
    button.disabled=!deviceReady()||busy()||sizeSwitching||(!display?.available&&!actual);
  });
  $('sidebar-size').textContent=actual?actual.replace('x',' × ')+(actual==='1280x800'?' 横屏':' 竖屏'):'800 × 1280 / 1280 × 800';
  $('size-status').textContent=sizeSwitching?'屏幕方向任务正在提交…':actual?'当前 '+actual.replace('x',' × ')+(actual==='1280x800'?' 横屏，请将屏幕横放。':' 竖屏，请将屏幕竖放。')+'已有素材保留原尺寸。':deviceReady()?(display?.error||(deviceTransport()==='wifi'?'屏幕暂未提供方向控制，请检查本地控制台。':'助手尚未提供方向控制，请更新连接助手。')):'连接屏幕后可切换方向。已有素材保留原尺寸。';
  $('upload-size').disabled=uploading;
  const mismatch=actual&&actual!==$('upload-size').value;
  $('upload-size-note').textContent=mismatch?'播放前，请将屏幕方向切换为 '+$('upload-size').value.replace('x',' × ')+'。':'视频与图片按所选规格等比铺满，不拉伸。';
}
function renderQuickPlay(){
  const choice=library.media.find(m=>m.id===selected&&m.state==='ready');
  const visible=quickPlayVisible&&Boolean(choice)&&!['manage','bottle','threegs'].includes(view)&&Boolean(csrf);
  $('quick-play').hidden=!visible;document.body.classList.toggle('quick-play-open',visible);
  if(!visible)return;
  $('quick-play-thumb').src='/api/media/'+choice.id+'/thumb';$('quick-play-title').textContent=choice.title;$('quick-play-meta').textContent=itemInfo(choice);
  $('quick-play-button').textContent=busy()?'正在执行…':choice.kind==='image'?'展示到屏幕':'播放到屏幕';
  $('quick-play-button').disabled=!deviceReady()||busy();$('quick-play-status').textContent=deviceReady()?'':deviceTransport()==='wifi'?'屏幕联网且控制台就绪后可播放':'连接 USB 屏幕并运行助手后可播放';
}
function closeQuickPlay(){quickPlayVisible=false;renderQuickPlay();document.querySelector('[data-media-id="'+selected+'"]')?.focus({preventScroll:true});}
$('quick-play-button').onclick=playSelected;$('quick-play-close').onclick=closeQuickPlay;
document.addEventListener('keydown',event=>{if(event.key==='Escape'&&quickPlayVisible)closeQuickPlay();});
document.querySelectorAll('[data-size]').forEach(button=>button.onclick=async()=>{if(button.disabled)return;sizeSwitching=true;renderSize();try{await control('displaySize',{size:button.dataset.size});}finally{sizeSwitching=false;renderSize();}});
$('upload-size').onchange=()=>{if(accountKey)localStorage.setItem(accountKey+':outputSize',$('upload-size').value);renderSize();};
$('site-address').textContent=location.origin;
function inspectFile(file,image){
  return new Promise((resolve,reject)=>{
    const objectUrl=URL.createObjectURL(file),media=document.createElement(image?'img':'video');
    let settled=false;
    const finish=(error)=>{if(settled)return;settled=true;clearTimeout(timeout);URL.revokeObjectURL(objectUrl);if(!image){media.removeAttribute('src');media.load();}if(error)reject(error);else resolve();};
    const timeout=setTimeout(()=>finish(image?Error('无法读取图片信息，请换一个可正常打开的文件后重试。'):null),10000);
    media.onerror=()=>finish(image?Error('无法读取图片，请选择 JPG、PNG 或 WebP 文件。'):null);
    if(image){media.onload=()=>finish(media.naturalWidth*media.naturalHeight>16000000?Error('图片不能超过 1600 万像素'):null);}
    else{media.preload='metadata';media.onloadedmetadata=()=>finish(!Number.isFinite(media.duration)||media.duration<=0?null:media.duration>600?Error('支持 10 分钟以内的视频'):null);}
    media.src=objectUrl;
  });
}
function stopBottleLive(message='实时同步已停止。'){
  const previous=bottleLiveOperation;bottleLiveOperation=null;
  if(previous)previous.cancelled=true;
  window.BottleLive?.stop();
  try{previous?.scene?.setLivePreview?.(false);}catch{/* The iframe may have unloaded. */}
  const mode=previous?.view||view;
  if(Object.hasOwn(liveInfo,mode))liveInfo[mode]={state:'stopped',message};
}
function liveTargetReady(){return deviceReady()&&deviceTransport()==='usb'&&device()?.status?.live?.capable===true;}
function liveTargetMatches(operation){
  return view===operation.view&&csrf===operation.session&&accountKey===operation.account&&device()?.id===operation.deviceId&&liveTargetReady();
}
function renderLiveButtons(mode,canStart){
  const running=bottleLiveOperation?.view===mode;
  $(mode+'-live-start').disabled=!canStart||!window.BottleLive||busy()||Boolean(bottleLiveOperation);
  $(mode+'-live-start').textContent=running?'正在同步…':'开始实时同步';
  $(mode+'-live-stop').hidden=!running;
}
function renderBottleLive(active){
  if(bottleLiveOperation?.view==='bottle'&&!liveTargetMatches(bottleLiveOperation))stopBottleLive('页面或相框已变化，实时同步已停止。');
  const auto=Boolean(accountKey)&&localStorage.getItem(accountKey+':bottle-live-auto')!=='off';
  $('bottle-live-auto').checked=auto;
  renderLiveButtons('bottle',active&&liveTargetReady()&&!bottleSend);
  const fallback=!deviceReady()?'相框连接后，可开启自由探索实时同步。':!liveTargetReady()?'当前连接助手尚不支持实时同步。':'准备就绪，开启后拖动画布即可同步相框视角。';
  $('bottle-live-status').textContent=liveInfo.bottle.message||fallback;
  if(active&&auto&&!bottleLiveAttempted&&!$('bottle-live-start').disabled){bottleLiveAttempted=true;queueMicrotask(()=>startBottleLive());}
}
function renderThreeGSLive(){
  const scene=$('threegs-scene').contentWindow?.ThreeGS;
  const picker=$('threegs-specimen');
  if(scene?.catalog&&!picker.dataset.loaded){
    picker.replaceChildren(...scene.catalog.map(({id,name})=>{
      const option=element('option',name);option.value=id;return option;
    }));
    picker.dataset.loaded='true';
  }
  const selectedSpecimen=scene?.catalog?.find(({id})=>id===scene.specimenId);
  if(selectedSpecimen){
    picker.value=selectedSpecimen.id;
    $('threegs-source').href=selectedSpecimen.source;
  }
  picker.disabled=!scene?.selectSpecimen||scene.state==='loading';
  const rotationMode=$('threegs-rotation-mode');
  rotationMode.disabled=!csrf||scene?.state!=='ready';
  rotationMode.value=scene?.rotationMode||'off';
  if(bottleLiveOperation?.view==='threegs'&&(!liveTargetMatches(bottleLiveOperation)||scene?.state==='error'))stopBottleLive('场景或相框已变化，实时同步已停止。');
  renderLiveButtons('threegs',Boolean(csrf)&&scene?.state==='ready'&&liveTargetReady());
  const fallback=!deviceReady()?'等待相框连接。':!liveTargetReady()?'请通过 USB 连接支持实时同步的相框助手。':scene?.state==='ready'?'准备就绪，可以开始同步。':'正在加载三维标本…';
  const message=scene?.error||liveInfo.threegs.message||fallback;
  if($('threegs-live-status').textContent!==message)$('threegs-live-status').textContent=message;
}
async function startBottleLive(mode='bottle'){
  if(bottleLiveOperation||view!==mode||!csrf||!liveTargetReady()||busy())return;
  if(mode==='bottle')bottleLiveAttempted=true;
  const operation={view:mode,account:accountKey,session:csrf,deviceId:device().id,cancelled:false,scene:null};bottleLiveOperation=operation;
  const current=()=>bottleLiveOperation===operation&&!operation.cancelled&&liveTargetMatches(operation);
  const report=(state,message)=>{
    liveInfo[mode]={state,message};
    if(mode==='bottle')renderBottleLive(view===mode);else if(view===mode)renderThreeGSLive();
  };
  report('connecting','正在连接实时同步…');
  try{
    if(!window.BottleLive)throw Error('实时同步组件未加载，请刷新网页后重试。');
    const deadline=Date.now()+10000;
    while(current()){
      const frame=$(mode+'-scene').contentWindow;
      const scene=mode==='bottle'?frame?.__bottle:frame?.ThreeGS;
      if(scene?.state==='error')throw Error(scene.error||'3D 场景加载失败。');
      if(scene?.canvas&&(mode==='bottle'||scene.state==='ready')){operation.scene=scene;break;}
      if(Date.now()>deadline)throw Error('3D 场景尚未加载，请稍后重试。');
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    if(!current())return;
    operation.scene.setLivePreview?.(true);
    const session=await api('/api/control',{deviceId:operation.deviceId,action:'liveStart'});
    if(!current())return;
    const connectDeadline=Date.now()+70000;
    report('connecting','正在等待相框助手建立实时连接…');
    while(current()){
      const snapshot=await api('/api/library');
      if(!current())return;
      const task=snapshot.jobs.find(job=>job.id===session.id);
      if(task?.state==='done')break;
      if(task?.state==='error')throw Error(task.result?.error||'相框助手未能启动实时连接，请重试。');
      if(Date.now()>connectDeadline)throw Error('相框助手连接超时，请检查助手后重试。');
      await new Promise(resolve=>setTimeout(resolve,1200));
    }
    if(!current())return;
    await window.BottleLive.start({canvas:operation.scene.canvas,deviceId:operation.deviceId,session:session.live,onStatus:status=>{
      if(!current())return;
      if(['error','stopped'].includes(status.state)){bottleLiveOperation=null;operation.scene?.setLivePreview?.(false);}
      report(status.state,status.message);
    }});
  }catch(error){
    if(bottleLiveOperation!==operation)return;
    const message=error.message||'实时同步连接未完成，请重试。';
    stopBottleLive(message);
    report('error',message);
  }
}
$('bottle-live-start').onclick=()=>startBottleLive();
$('bottle-live-stop').onclick=()=>{stopBottleLive();bottleLiveAttempted=true;renderBottleLive(true);};
$('threegs-live-start').onclick=()=>startBottleLive('threegs');
$('threegs-live-stop').onclick=()=>{stopBottleLive();renderThreeGSLive();};
$('threegs-specimen').onchange=event=>{
  $('threegs-scene').contentWindow?.ThreeGS?.selectSpecimen?.(event.currentTarget.value);
  renderThreeGSLive();
};
$('threegs-rotation-mode').onchange=event=>{
  const scene=$('threegs-scene').contentWindow?.ThreeGS;
  if(scene?.state==='ready')scene.rotationMode=event.currentTarget.value;
};
$('bottle-live-auto').onchange=()=>{if(accountKey)localStorage.setItem(accountKey+':bottle-live-auto',$('bottle-live-auto').checked?'on':'off');if($('bottle-live-auto').checked){bottleLiveAttempted=false;renderBottleLive(view==='bottle');}};
window.addEventListener?.('pagehide',()=>stopBottleLive('页面已关闭，实时同步已停止。'));
window.addEventListener?.('hashchange',()=>{
  if(csrf&&view!==location.hash.slice(1))setView(location.hash.slice(1));
});
function expireSession(){
  cancelBottleSend('登录已过期，请重新登录后发送。');
  stopBottleLive('登录已过期，实时同步已停止。');
  csrf='';clearPreview();renderBottleStudio();renderThreeGS();$('app').hidden=true;$('login').hidden=false;
}
function isBottleMedia(item){
  return item?.kind==='video'&&item.original===BOTTLE_ASSET.fileName&&Number(item.bytes)===BOTTLE_ASSET.bytes&&Number(item.width)===800&&Number(item.height)===1280;
}
function nameBottleMedia(){
  for(const item of [...library.media,...library.trash])if(isBottleMedia(item))item.title=BOTTLE_ASSET.title;
}
function bottleMedia(items=library.media){
  const cached=accountKey&&localStorage.getItem(accountKey+':bottle-media');
  const matches=items.filter(isBottleMedia);
  return matches.find(item=>item.id===cached&&item.state!=='error')||matches.find(item=>item.state==='ready')||matches.find(item=>item.state!=='error')||matches.find(item=>item.id===cached)||matches[0];
}
function cancelBottleSend(message){
  if(!bottleSend||bottleSend.controller.signal.aborted)return;
  bottleMessage=message;bottleSend.controller.abort();
}
function bottleCancellation(message){const error=new Error(message);error.name='AbortError';return error;}
function assertBottleSession(account,session){
  if(!csrf||accountKey!==account||csrf!==session)throw bottleCancellation('登录状态已变化，请重新登录后操作。');
}
function renderSceneDevicePicker(id){
  const picker=$(id),signature=JSON.stringify(library.devices.map(item=>[item.id,item.name,item.online,item.status?.connected]));
  if(picker.dataset.devices!==signature){
    picker.dataset.devices=signature;picker.replaceChildren();
    for(const item of library.devices){const option=element('option',item.name+(item.online&&item.status?.connected?' · 已连接':' · 未就绪'));option.value=item.id;picker.append(option);}
    if(!library.devices.length){const option=element('option','尚未绑定相框');option.value='';picker.append(option);}
  }
  picker.value=$('devices').value;picker.disabled=!csrf||!library.devices.length;
}
function renderBottleStudio(){
  const studio=$('bottle-studio');if(!studio)return;
  const active=view==='bottle'&&Boolean(csrf),frame=$('bottle-scene');studio.hidden=!active;
  if(active&&!frame.dataset.bottleLoaded){frame.src=frame.dataset.src||'/bottle-voyage/index.html';frame.dataset.bottleLoaded='true';}
  if(!active&&frame.dataset.bottleLoaded){frame.src='about:blank';frame.removeAttribute('src');delete frame.dataset.bottleLoaded;}
  if(bottleSend&&(view!=='bottle'||accountKey!==bottleSend.account||csrf!==bottleSend.session||$('devices').value!==bottleSend.deviceId))cancelBottleSend('页面或设备已变化，自动发送已取消；视频会保留在素材库。');
  renderSceneDevicePicker('bottle-device');
  const target=device(),ready=deviceReady(),item=bottleMedia(),pending=Boolean(bottleImport||bottleSend);
  $('bottle-connection').textContent=!target?'先在“播放管理”中绑定相框。':ready?target.name+'已连接。':target.name+'尚未就绪。请检查相框连接。';
  renderBottleLive(active);
  const current=currentItem();
  $('bottle-media-status').textContent=!item?'26 秒视频尚未加入我的素材库。':item.state==='ready'?(current?.id===item.id&&target?.status?.playing?'相框正在播放琥珀航线。':'26 秒竖版视频已就绪，可发送到相框。'):item.state==='error'?(item.error||'视频制作未完成，请在素材库查看详情。'):'原视频已加入素材库，等待屏幕或连接助手制作。';
  $('bottle-save').disabled=!csrf||pending||uploading||Boolean(item&&item.state!=='error');
  $('bottle-save').textContent=item?.state==='error'?'重新制作并加入素材库':item?'已加入我的素材库':'加入我的素材库';
  $('bottle-send').disabled=!csrf||!ready||busy()||pending||uploading||item?.state==='error';
  $('bottle-send').textContent=bottleSend?'正在准备发送…':'发送到相框';
  const progress=$('bottle-import-progress');progress.hidden=bottleProgress===null;
  if(bottleProgress!==null){if(bottleProgress<0)progress.removeAttribute('value');else progress.value=bottleProgress;}
  const job=library.jobs.find(item=>item.id===bottleJobId);
  let message=bottleMessage;
  if(!pending&&job?.state==='done')message='相框已确认播放任务。';
  if(!pending&&job?.state==='error')message=job.result?.error||'相框未完成播放，请检查连接后重试。';
  $('bottle-import-state').textContent=message;
}
async function readBottleLibrary(account,session){
  const next=await api('/api/library');assertBottleSession(account,session);
  library=next;nameBottleMedia();reconcileQueue();listSignature='';renderLists();renderDevice();
  return bottleMedia();
}
function uploadOriginal(file,outputSize,callbacks){
  const xhr=new XMLHttpRequest();
  xhr.open('POST','/api/upload');xhr.setRequestHeader('Content-Type','application/octet-stream');xhr.setRequestHeader('X-CSRF-Token',csrf);xhr.setRequestHeader('X-File-Name',encodeURIComponent(file.name));xhr.setRequestHeader('X-Output-Size',outputSize);
  xhr.upload.onprogress=event=>callbacks.progress?.(event);
  xhr.onload=async()=>{
    try{const result=JSON.parse(xhr.responseText);if(xhr.status===401)expireSession();if(xhr.status>=400)throw Error(result.error||'上传失败');await callbacks.complete(result);}
    catch(error){callbacks.error(error);}
  };
  xhr.onerror=()=>callbacks.error(Error('上传中断，请检查网络后重新尝试。'));
  xhr.onabort=()=>callbacks.error(bottleCancellation('上传已中止，视频尚未加入素材库。'));
  if(callbacks.timeout){xhr.timeout=callbacks.timeout;xhr.ontimeout=()=>callbacks.error(Error('上传超时，请刷新素材库检查后再尝试。'));}
  xhr.onloadend=()=>callbacks.finished?.();xhr.send(file);return xhr;
}
async function saveBottle(){
  if(!csrf||!accountKey)throw Error('请先登录后加入素材库。');
  if(bottleImport){if(bottleImport.account===accountKey)return bottleImport.promise;throw Error('上一项导入尚未结束，请稍后重试。');}
  if(uploading)throw Error('正在上传其他素材，请稍后再加入。');
  const operation={account:accountKey,session:csrf,promise:null};bottleImport=operation;uploading=true;
  const run=async()=>{
    let item=await readBottleLibrary(operation.account,operation.session);
    if(!item){
      const deleted=bottleMedia(library.trash);
      if(deleted){
        await api('/api/restore',{mediaIds:[deleted.id],deviceId:''});
        item=await readBottleLibrary(operation.account,operation.session);
      }
    }
    if(item&&item.state!=='error'){
      localStorage.setItem(operation.account+':bottle-media',item.id);
      bottleMessage=item.state==='ready'?'视频已在我的素材库，可直接发送。':'原视频已在素材库，正在等待制作完成。';
      return item;
    }
    bottleMessage='正在读取 26 秒竖版视频…';bottleProgress=-1;renderBottleStudio();
    const timeoutController=new AbortController(),timeout=setTimeout(()=>timeoutController.abort(),45000);
    let blob;
    try{const response=await fetch(BOTTLE_ASSET.url,{credentials:'same-origin',cache:'force-cache',signal:timeoutController.signal});if(!response.ok)throw Error('暂时无法读取内置视频，请稍后重试。');blob=await response.blob();}
    catch(error){if(timeoutController.signal.aborted)throw Error('读取视频超时，请稍后重试。');throw error;}
    finally{clearTimeout(timeout);}
    assertBottleSession(operation.account,operation.session);
    if(blob.size!==BOTTLE_ASSET.bytes)throw Error('内置视频读取不完整，请重新尝试。');
    if(globalThis.crypto?.subtle){
      const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
      const actual=[...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,'0')).join('');
      if(actual!==BOTTLE_ASSET.sha256)throw Error('内置视频校验失败，请刷新页面后重试。');
    }
    assertBottleSession(operation.account,operation.session);
    const file=new File([blob],BOTTLE_ASSET.fileName,{type:'video/mp4'});
    bottleMessage='正在加入我的素材库…';bottleProgress=0;renderBottleStudio();
    const result=await new Promise((resolve,reject)=>uploadOriginal(file,'800x1280',{
      progress:event=>{if(event.lengthComputable){bottleProgress=event.loaded/event.total*100;renderBottleStudio();}},
      complete:resolve,error:reject,timeout:300000
    }));
    assertBottleSession(operation.account,operation.session);
    uploadId=result.id;localStorage.setItem(operation.account+':bottle-media',result.id);
    bottleProgress=null;bottleMessage='原视频已加入我的素材库，屏幕或连接助手联网后会自动制作。';
    await readBottleLibrary(operation.account,operation.session);
    return bottleMedia()||{id:result.id,state:'processing'};
  };
  operation.promise=(async()=>{
    try{return await (navigator.locks?.request?navigator.locks.request(operation.account+':bottle-import',run):run());}
    finally{if(bottleImport===operation){bottleImport=null;uploading=false;bottleProgress=null;renderSize();renderBottleStudio();}}
  })();
  renderSize();renderBottleStudio();return operation.promise;
}
function assertBottleSend(operation){
  assertBottleSession(operation.account,operation.session);
  if(operation.controller.signal.aborted||view!=='bottle'||$('devices').value!==operation.deviceId)throw bottleCancellation('自动发送已取消；视频会保留在我的素材库。');
  if(!deviceReady())throw Error('相框已离线，视频会保留；连接后请重新发送。');
}
function bottleDelay(signal){
  return new Promise((resolve,reject)=>{
    if(signal.aborted){reject(bottleCancellation('自动发送已取消。'));return;}
    const aborted=()=>{clearTimeout(timer);reject(bottleCancellation('自动发送已取消。'));};
    const timer=setTimeout(()=>{signal.removeEventListener('abort',aborted);resolve();},2000);
    signal.addEventListener('abort',aborted,{once:true});
  });
}
async function sendBottle(){
  if(view!=='bottle'||bottleSend||!csrf||!deviceReady()||busy()||uploading)return;
  const operation={account:accountKey,session:csrf,deviceId:device().id,controller:new AbortController()};bottleSend=operation;bottleJobId='';renderBottleStudio();
  try{
    const imported=await new Promise((resolve,reject)=>{
      const signal=operation.controller.signal,aborted=()=>reject(bottleCancellation('自动发送已取消；已开始的素材导入会继续保留。'));
      if(signal.aborted){aborted();return;}
      signal.addEventListener('abort',aborted,{once:true});
      saveBottle().then(resolve,reject).finally(()=>signal.removeEventListener('abort',aborted));
    }),deadline=Date.now()+5*60*1000;
    while(true){
      assertBottleSend(operation);
      const item=await readBottleLibrary(operation.account,operation.session);assertBottleSend(operation);
      if(!item||item.id!==imported.id)throw Error('素材已变化，请重新加入后发送。');
      if(item.state==='error')throw Error(item.error||'视频制作失败，请在素材库查看详情。');
      if(item.state==='ready'&&!busy()){
        const result=await control('play',{mediaId:item.id,volume:Number($('volume').value),loop:$('loop').checked});
        if(!result?.id)throw Error('发送未完成，请检查相框连接后重试。');
        bottleJobId=result.id;bottleMessage='发送任务已提交，正在等待相框确认。';break;
      }
      if(Date.now()>=deadline)throw Error('视频仍在制作，已保存在我的素材库；完成后可再次发送。');
      bottleMessage='视频已加入素材库，正在制作；完成后将发送到所选相框。';renderBottleStudio();
      await bottleDelay(operation.controller.signal);
    }
  }catch(error){bottleMessage=error.message;if(error.name!=='AbortError')toast(error.message);}
  finally{if(bottleSend===operation)bottleSend=null;renderBottleStudio();}
}
for(const id of ['bottle-device','threegs-device'])$(id).onchange=()=>{$('devices').value=$(id).value;$('devices').onchange();};
$('bottle-save').onclick=()=>saveBottle().catch(error=>{bottleMessage=error.message;renderBottleStudio();toast(error.message);});
$('bottle-send').onclick=sendBottle;
$('upload-file').onchange=async()=>{
  const file=$('upload-file').files[0];if(!file||uploading)return;
  const image=/\.(png|jpe?g|webp)$/i.test(file.name),video=/\.(mp4|mov|webm)$/i.test(file.name);
  if(!image&&!video){toast('请选择 MP4、MOV、WebM 视频或 JPG、PNG、WebP 图片');$('upload-file').value='';return;}
  const limit=(image?30:90)*1024*1024;
  if(!file.size||file.size>limit){toast('文件过大：图片上限 30 MB，视频上限 90 MB');$('upload-file').value='';return;}
  uploadId=null;uploading=true;$('upload-file').disabled=true;$('choose-file').classList.add('disabled');renderSize();
  $('upload-state').hidden=false;$('upload-progress').hidden=true;$('upload-message').textContent='正在检查素材信息…';
  try{await inspectFile(file,image);}catch(error){$('upload-message').textContent=error.message;toast(error.message);finishUpload();return;}
  $('upload-progress').hidden=false;$('upload-progress').value=0;$('upload-message').textContent='正在上传原文件到网站…';
  uploadOriginal(file,$('upload-size').value,{
    progress:event=>{if(event.lengthComputable){$('upload-progress').value=event.loaded/event.total*100;$('upload-message').textContent='正在上传原文件 '+Math.round(event.loaded/event.total*100)+'%';}},
    complete:async result=>{uploadId=result.id;$('upload-progress').hidden=true;$('upload-message').textContent=processingMessage();await refresh();},
    error:error=>{$('upload-message').textContent=error.message;toast(error.message);},finished:finishUpload
  });
};
function finishUpload(){uploading=false;$('upload-file').disabled=false;$('choose-file').classList.remove('disabled');$('upload-file').value='';renderSize();}
(async()=>{
  if(location.hash==='#bottle')$('signin').href='/signin-with-chatgpt?return_to=%2F%23bottle';
  if($('cloud-root').dataset.authenticated!=='true')return;
  $('mode').textContent='客户试用';
  try{await enter();}catch(error){$('app').hidden=true;$('login').hidden=false;$('login-error').textContent=error.message||'请重新登录后进入工作台。';}
})().catch(error=>toast(error.message));
setInterval(refresh,3000);
