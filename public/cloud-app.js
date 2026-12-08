'use strict';
const $ = id => document.getElementById(id);
const consoleEnglish=document.documentElement?.lang==='en';
const tr=(chinese,english)=>consoleEnglish?english:chinese;
// The cloud service and existing connection helpers send text messages.
const externalMessages=new Map([
  ["每批请选择 1–100 项不同的素材", "Select 1–100 different media items per batch."],
  ["循环设置无效", "Invalid loop setting."],
  ["文件为空或超过上传限制", "The file is empty or exceeds the upload limit."],
  ["请求格式无效", "Invalid request format."],
  ["请求数据过大", "The request is too large."],
  ["请使用 ChatGPT 账号登录", "Sign in with your ChatGPT account."],
  ["账号服务暂时不可用", "The account service is temporarily unavailable."],
  ["请求来源无效，请刷新页面", "Invalid request origin. Refresh the page."],
  ["页面验证已过期，请刷新页面", "The page session expired. Refresh the page."],
  ["连接助手尚未配对，或已解除绑定", "The connection helper is unpaired."],
  ["连接助手尚未配对、绑定已失效，或已解除绑定", "The connection helper's pairing is missing or has expired."],
  ["操作过于频繁，请稍后再试", "Too many requests. Try again shortly."],
  ["请先绑定并连接设备", "Pair and connect the frame first."],
  ["连接助手或 USB 设备离线，请先连接", "The connection helper or USB frame is offline. Reconnect and try again."],
  ["上一项任务尚未完成，请稍等", "Another task is still in progress. Try again shortly."],
  ["文件名称无效", "Invalid filename."],
  ["支持 MP4、MOV、WebM 视频和 JPG、PNG、WebP 图片", "Choose an MP4, MOV, or WebM video, or a JPG, PNG, or WebP image."],
  ["请选择 30 MB 以内的图片", "Choose an image of up to 30 MB."],
  ["输出尺寸仅支持 800×1280 或 1280×800", "Choose an output size of 800 × 1280 or 1280 × 800."],
  ["账号原文件容量已达 2 GB，或处理队列已满（最多 20 项）", "Your 2 GB storage limit or the 20-item processing queue is full."],
  ["上传中断或文件长度不匹配，请重新上传", "The upload was interrupted or the file size did not match. Upload it again."],
  ["上传状态已过期，请重新上传", "The upload expired. Upload the file again."],
  ["上传中断，请重新上传", "The upload was interrupted. Upload the file again."],
  ["配对码无效或已过期", "The pairing code is invalid or has expired."],
  ["素材不存在", "Media item not found."],
  ["处理文件校验失败，请重新上传", "The processed file failed verification. Upload it again."],
  ["视频最长支持 10 分钟", "Choose a video up to 10 minutes long."],
  ["不支持该操作", "This action is unavailable."],
  ["请选择有效素材", "Select a valid media item."],
  ["请选择已处理完成的有效素材", "Select media that has finished processing."],
  ["播放列表包含不可用的视频", "The playlist includes videos that are unavailable."],
  ["轮播列表请选择 1–100 段视频", "Choose 1–100 videos for the playlist."],
  ["屏幕尺寸仅支持 800×1280 或 1280×800", "Choose a frame size of 800 × 1280 or 1280 × 800."],
  ["当前连接助手尚不支持实时同步，请运行新版 02 号相框连接助手。", "Update the connection helper to use live sync."],
  ["设备状态或素材已变更，请刷新后重试", "The frame or media changed. Refresh and try again."],
  ["素材不存在或正在处理，请刷新后重试", "The media is missing or still processing. Refresh and try again."],
  ["系统默认图片需要保留", "The default system photo is protected."],
  ["设备或素材状态已变更，请刷新后重试", "The frame or media changed. Refresh and try again."],
  ["所选内容有任务正在执行，或状态已变更", "The selected items changed or have a task in progress. Refresh and try again."],
  ["设备编号无效", "Invalid frame ID."],
  ["设备不存在", "Frame not found."],
  ["素材尚未处理完成", "The media is still processing."],
  ["素材类型不匹配", "Media type does not match."],
  ["文件不存在", "File not found."],
  ["云端存储尚未就绪，请稍后重试", "Cloud storage is temporarily unavailable. Try again shortly."],
  ["服务处理失败，请稍后重试", "The server couldn't complete the request. Try again shortly."],
  ["音量范围为 0–100", "Set the volume to 0–100."],
  ["照片停留时间范围为 0–120 秒", "Set the photo interval to 0–120 seconds."],
  ["未能连接本机助手。请确认助手已启动，并在浏览器提示中允许本地网络访问后重试。", "Couldn't reach the connection helper. Start it and allow local network access in the browser, then try again."],
  ["实时投屏已取消。", "Live sync canceled."],
  ["请先选择相框并打开三维场景。", "Select a frame and open a 3D scene first."],
  ["实时投屏会话无效，请重新连接。", "The live sync session is invalid. Connect again."],
  ["本机助手地址无效。", "The connection helper address is invalid."],
  ["请通过 HTTPS 网站打开实时投屏。", "Open the console over HTTPS to use live sync."],
  ["此浏览器暂不支持实时画面编码，请使用最新版 Chrome 后重试。", "This browser doesn't support live encoding. Update Chrome and try again."],
  ["此浏览器未提供可用的 H.264 实时编码器，请使用最新版 Chrome 后重试。", "This browser doesn't have a live H.264 encoder. Update Chrome and try again."],
  ["无法建立实时画面，请刷新页面后重试。", "Couldn't start the live stream. Refresh the page and try again."],
  ["实时投屏已停止。", "Live sync stopped."],
  ["页面已切到后台，实时投屏已停止。", "Live sync stopped because the page went into the background."],
  ["已离开页面，实时投屏已停止。", "Live sync stopped because you left the page."],
  ["本机连接已断开，请检查助手和 USB 后重新连接。", "The local connection dropped. Check the connection helper and USB, then reconnect."],
  ["连接暂时拥堵，正在同步最新画面。", "The connection is busy. Syncing the latest view."],
  ["实时画面通道正在同步。", "The live view is syncing."],
  ["已连接，正在等待相框接收画面。", "Connected. Waiting for the frame to receive the live view."],
  ["画面发送中断，请检查助手和 USB 后重新连接。", "The stream was interrupted. Check the connection helper and USB, then reconnect."],
  ["画面已关闭，实时投屏已停止。", "Live sync stopped because the scene was closed."],
  ["无法读取或编码瓶中画面，请重新打开创作室后重试。", "Couldn't read or encode the scene. Reopen the studio and try again."],
  ["本机助手返回了无效响应，请重新连接。", "The connection helper returned an invalid response. Connect again."],
  ["实时画面编码中断，请重新连接。", "Live encoding was interrupted. Connect again."],
  ["本机助手已连接，正在同步画面。", "The connection helper is connected. Syncing the view."],
  ["无法启动实时 H.264 编码，请重新连接。", "Couldn't start live H.264 encoding. Connect again."],
  ["相框通道已接收画面，正在同步。", "The frame is receiving the live view."],
  ["相框正在等待关键画面，正在重新同步。", "The frame is waiting for a keyframe. Resyncing."],
  ["相框实时画面未能启动，请检查本机助手、USB 和相框连接后重试。", "The frame couldn't start the live view. Check the connection helper, USB cable, and frame, then try again."],
  ["正在连接本机助手，请允许浏览器访问本机连接。", "Connecting to the helper. Allow local network access if the browser asks."],
  ["请将页面切回前台后再启动实时投屏。", "Bring the page to the foreground before starting live sync."],
  ["浏览器未允许本机访问。请在网站权限中允许本地网络访问后重试。", "Allow local network access in this site's browser permissions and try again."],
]);
function serviceMessage(message,fallback){
  if(!consoleEnglish)return message||fallback;
  return externalMessages.get(message)||fallback;
}
function runtimeMessage(message,fallback){
  if(!consoleEnglish)return message||fallback;
  if(typeof message!=='string'||!message)return fallback;
  return externalMessages.get(message)||(/[\p{Script=Han}]/u.test(message)?fallback:message);
}
function updateLanguageLinks(){
  document.querySelectorAll('[data-console-language]').forEach(link=>{
    const href=link.getAttribute('href');
    if(href)link.setAttribute('href',href.split('#')[0]+location.hash);
  });
}
updateLanguageLinks();
let csrf='',library={media:[],trash:[],devices:[],jobs:[]},selected=null,view='playback',accountKey='';
let refreshing=false,uploading=false,uploadId=null,pairDeviceCount=null,listSignature='';
let queueOrder=[],queueChecked=new Set(),queueInitialized=false,queueSignature='',queueCustomized=false;
let quickPlayVisible=false,sizeSwitching=false,controlling=false;
const BOTTLE_ASSET={url:'/bottle-voyage/amber-passage-800x1280-26s.mp4',fileName:'amber-passage-800x1280-26s.mp4',title:tr('琥珀航线 · 瓶中帆船（26秒竖版）',"Amber Passage · Ship in a Bottle (26s portrait)"),bytes:12745799,width:800,height:1280,sha256:'08a0172f54d6dd40a599a25683fa75ec641de86d9d58ddd8c5bd7c4211dd5a38'};
let bottleImport=null,bottleSend=null,bottleMessage='',bottleProgress=null,bottleJobId='';
let bottleLiveOperation=null,bottleLiveAttempted=false;
const liveInfo={bottle:{},threegs:{}};
const outputSizes=['800x1280','1280x800'];
const viewTitles={playback:tr('屏幕播放管理',"Playback"),all:tr('全部素材',"All media"),video:tr('视频素材',"Videos"),image:tr('图片素材',"Photos"),manage:tr('删除与恢复内容',"Delete and Restore"),bottle:tr('琥珀航线 · 瓶中世界',"Amber Passage · Ship in a Bottle"),threegs:tr('ThreeGS 体验',"ThreeGS Viewer")};
const marked=new Set();
const labels={ready:tr('可用',"Ready"),error:tr('处理失败',"Processing failed"),processing:tr('等待或正在制作',"Waiting or processing"),queued:tr('等待处理',"Queued"),waiting_assistant:tr('等待处理端上线',"Waiting for a device or helper"),receiving:tr('接收中',"Receiving"),deleted:tr('已删除',"Deleted"),deleting:tr('正在删除设备文件',"Deleting files from the frame"),delete_error:tr('设备删除未完成',"Frame deletion incomplete"),restoring:tr('正在恢复设备文件',"Restoring files to the frame"),restore_error:tr('设备恢复未完成',"Frame restore incomplete")};
async function api(path,body){
  const r=await fetch(path,{method:body?'POST':'GET',headers:body?{'Content-Type':'application/json','X-CSRF-Token':csrf}:{},body:body?JSON.stringify(body):undefined});
  const value=await r.json().catch(error=>{
    if(r.ok||!consoleEnglish)throw error;
    return null;
  });
  if(!r.ok){
    if(r.status===401&&csrf)expireSession();
    throw Error(serviceMessage(value?.error,tr('请求失败','The request failed. Please try again.')));
  }
  return value;
}
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>{$('toast').hidden=true;},5500);}
function ask(message){return new Promise(resolve=>{const previous=document.activeElement;$('confirmation-message').textContent=message;$('confirmation').hidden=false;$('confirmation-cancel').focus();function finish(answer){$('confirmation').hidden=true;$('confirmation').onkeydown=null;previous?.focus();resolve(answer);}$('confirmation-ok').onclick=()=>finish(true);$('confirmation-cancel').onclick=()=>finish(false);$('confirmation').onkeydown=e=>{if(e.key==='Escape')finish(false);if(e.key==='Tab'){e.preventDefault();(document.activeElement===$('confirmation-cancel')?$('confirmation-ok'):$('confirmation-cancel')).focus();}};});}
function device(){return library.devices.find(d=>d.id===$('devices').value);}
function deviceReady(){return device()?.online===true&&device()?.status?.connected===true;}
// Older USB assistants did not report transport; retain their existing behavior.
function deviceTransport(){return device()?.status?.transport==='wifi'?'wifi':device()?'usb':'wifi';}
function processingMessage(){return deviceTransport()==='wifi'?tr('原文件已保留，等待屏幕接收或处理。屏幕联网后会自动继续。',"The original is saved. Processing will resume when the frame reconnects."):tr('原文件已保留，等待连接助手接收或处理。助手在线后会自动继续。',"The original is saved. Processing will resume when the connection helper reconnects.");}
function busy(){return controlling||library.jobs.some(j=>j.device===device()?.id&&['queued','running'].includes(j.state));}
function size(bytes){return (Number(bytes||0)/1024/1024).toFixed(1)+' MB';}
function itemInfo(item){return (item.kind==='image'?tr('图片',"Photo"):tr('视频',"Video"))+(Number(item.width)>0&&Number(item.height)>0?' · '+item.width+' × '+item.height:'')+(item.kind==='video'&&Number(item.duration)>0?' · '+Number(item.duration).toFixed(1)+tr(' 秒'," s"):'')+' · '+size(item.bytes);}
function fromPath(path){return library.media.find(m=>m.id===path?.split('/').pop()?.replace(/^cloud-/,'').replace(/\.(mp4|png)$/,'')||(m.legacy_remote&&m.legacy_remote===path));}
function currentItem(){return library.media.find(m=>m.id===device()?.status?.mediaId)||fromPath(device()?.status?.path);}
function currentIds(){return [currentItem()?.id,device()?.status?.paused,device()?.status?.loopWaiting];}
function element(tag,text,className){const node=document.createElement(tag);if(text!==undefined)node.textContent=text;if(className)node.className=className;return node;}
function clearPreview(){selected=null;quickPlayVisible=false;renderQuickPlay();$('preview').pause();$('preview').removeAttribute('src');$('preview').load();$('preview').hidden=true;$('preview-image').hidden=true;$('preview-image').removeAttribute('src');$('preview-empty').hidden=false;$('selected-title').textContent=tr('预览下一段画面',"Preview your next item");$('selected-detail').textContent='';$('selected-meta').textContent='';}
function choose(item,userInitiated=true){
  if(item.state!=='ready')return;clearPreview();selected=item.id;if(accountKey)localStorage.setItem(accountKey+':selected',selected);$('selected-title').textContent=item.title;$('selected-detail').textContent=item.detail||'';$('selected-meta').textContent=itemInfo(item);$('preview-empty').hidden=true;
  const image=item.kind==='image';$('preview-image').hidden=!image;$('preview').hidden=image;
  $('preview').closest('.preview').classList.toggle('landscape',Number(item.width)>Number(item.height));
  if(image)$('preview-image').src='/api/media/'+item.id+'/image';else $('preview').src='/api/media/'+item.id+'/video';if(userInitiated)quickPlayVisible=true;renderLists();renderDevice();
}
function setView(next){if(!Object.hasOwn(viewTitles,next))next='playback';if(next!=='bottle'){cancelBottleSend(tr('已退出创作室，自动发送已取消；已导入的视频会保留。',"Automatic sending was canceled when you left the studio. Imported videos are saved."));bottleLiveAttempted=false;}if(bottleLiveOperation&&bottleLiveOperation.view!==next)stopBottleLive(tr('已离开场景，实时同步已停止。',"Live sync stopped because you left the scene."));view=next;history.replaceState(null,'','#'+next);updateLanguageLinks();listSignature='';renderLists();renderDevice();}
function renderThreeGS(){
  const active=view==='threegs'&&Boolean(csrf);
  $('threegs-studio').hidden=!active;
  const frame=$('threegs-scene');
  if(active&&!frame.dataset.loaded){frame.src='/threegs-viewer/index.html?v=catalog-2'+(consoleEnglish?'&lang=en':'');frame.dataset.loaded='true';}
  if(!active&&frame.dataset.loaded){frame.removeAttribute('src');delete frame.dataset.loaded;}
  if(active){renderSceneDevicePicker('threegs-device');renderThreeGSLive();}
}
function renderLists(){
  for(const type of ['all','video','image'])$('count-'+type).textContent=library.media.filter(m=>type==='all'||m.kind===type).length;
  $('count-trash').textContent=library.trash.length;
  document.querySelectorAll('[data-view]').forEach(node=>{const active=node.dataset.view===view;node.classList.toggle('active',active);node.setAttribute('aria-current',active?'page':'false');});
  $('workspace').dataset.view=view;
  $('page-title').textContent=viewTitles[view];
  $('page-description').textContent=view==='threegs'?tr('旋转、缩放，观察昆虫的三维标本。',"Rotate and zoom to explore 3D insect specimens."):view==='bottle'?tr('自由操控瓶中世界，让相框实时跟随你的视角。',"Explore the ship in a bottle and mirror your view to the frame in real time."):view==='playback'?tr('播放、轮播与循环设置，集中管理。',"Manage playback, playlists, and looping."):view==='manage'?tr('设备文件与素材库管理，备份可恢复。',"Manage your library and frame files. You can restore deleted items."):tr('选择素材，预览后发送到屏幕。',"Choose something to preview and send to your frame.");
  const stageView=view==='bottle'||view==='threegs';
  $('browse').hidden=stageView||['manage','playback'].includes(view);$('management').hidden=view!=='manage';$('playback').hidden=view!=='playback';$('current-content').hidden=view!=='playback';document.querySelector('.upload-box').hidden=stageView||view==='playback';
  const layout=document.querySelector('.layout');if(layout)layout.hidden=stageView;
  renderBottleStudio();
  renderThreeGS();
  const signature=JSON.stringify([library.media,library.trash,selected,view,currentIds()]);if(signature===listSignature)return;listSignature=signature;
  if(view==='manage'){renderManagement();return;}
  if(view==='playback'){renderQueue();return;}
  if(stageView)return;
  $('view-title').textContent={all:tr('全部素材',"All media"),video:tr('视频',"Video"),image:tr('图片',"Photo")}[view];const items=library.media.filter(m=>view==='all'||m.kind===view);
  $('count').textContent=items.length+tr(' 项素材'," media items");$('empty').hidden=items.length>0;const grid=$('media-grid');grid.replaceChildren();
  for(const item of items){
    const card=element('article',undefined,'media-card'+(selected===item.id?' selected':'')+(currentItem()?.id===item.id?' current':''));const button=element('button',undefined,'media-choice');button.disabled=item.state!=='ready';button.setAttribute('aria-label',tr('预览 ',"Preview ")+item.title+(item.detail?tr('，',', ')+item.detail:''));button.setAttribute('aria-pressed',String(selected===item.id));
    if(item.state==='ready'){const img=element('img');img.src='/api/media/'+item.id+'/thumb';img.alt=item.title;img.loading='lazy';img.classList.toggle('landscape',Number(item.width)>Number(item.height));button.append(img);}else button.append(element('div',labels[item.state]||item.state,'card-placeholder'));
    const meta=element('div',undefined,'media-meta');if(currentItem()?.id===item.id)meta.append(element('span',device()?.status?.paused?tr('设备已暂停',"Paused on the frame"):device()?.status?.kind==='image'?tr('设备正在展示',"Showing on the frame"):tr('设备正在播放',"Playing on the frame"),'on-screen'));meta.append(element('strong',item.title),element('small',item.state==='ready'?itemInfo(item):runtimeMessage(item.error,labels[item.state])));if(item.detail)meta.append(element('small',item.detail));button.append(meta);button.onclick=()=>{choose(item);if(window.matchMedia('(max-width:760px)').matches)setView('playback');};button.dataset.mediaId=item.id;card.append(button);
    if(!item.protected&&['ready','error'].includes(item.state)){const remove=element('button',tr('管理 / 删除',"Manage / Delete"),'delete');remove.onclick=()=>{if(!marked.has(item.id)&&marked.size>=100){toast(tr('每批最多选择 100 项内容，请先处理当前批次。',"Select up to 100 items per batch. Finish the current batch first."));setView('manage');return;}marked.add(item.id);setView('manage');};card.append(remove);}grid.append(card);
  }
}
function updateMarked(){
  const eligible=library.media.filter(m=>!m.protected&&['ready','error'].includes(m.state));for(const id of marked)if(!eligible.some(m=>m.id===id))marked.delete(id);
  $('select-all').checked=eligible.length>0&&eligible.every(m=>marked.has(m.id));$('select-all').indeterminate=marked.size>0&&!$('select-all').checked;
  $('delete-selected').textContent=tr('删除选中内容',"Delete selected")+(marked.size?tr('（',' (')+marked.size+tr('）',')'):'');$('delete-selected').disabled=marked.size===0||marked.size>100||busy()||($('delete-on-device').checked&&!deviceReady());
  document.querySelectorAll('[data-restore-id]').forEach(button=>{const item=library.trash.find(m=>m.id===button.dataset.restoreId);button.disabled=!item||!['deleted','delete_error','restore_error'].includes(item.state)||busy()||($('restore-on-device').checked&&!deviceReady());});
}
function renderManagement(){
  const list=$('manage-list');list.replaceChildren();
  for(const item of library.media){
    const row=element('div',undefined,'manage-row'),input=element('input');input.type='checkbox';input.checked=marked.has(item.id);input.disabled=!!item.protected||!['ready','error'].includes(item.state);input.setAttribute('aria-label',tr('选择 ',"Select ")+item.title);
    input.onchange=()=>{if(input.checked){if(marked.size>=100){input.checked=false;toast(tr('每批最多选择 100 项内容，请分批删除。',"Delete up to 100 items per batch."));return;}marked.add(item.id);}else marked.delete(item.id);updateMarked();};const label=element('label');label.append(input);if(item.state==='ready'){const img=element('img');img.src='/api/media/'+item.id+'/thumb';img.alt='';img.loading='lazy';label.append(img);}const info=element('div');info.append(element('strong',item.title),element('small',item.detail||''),element('small',itemInfo(item)+(item.protected?tr(' · 系统图片保留'," · Protected system photo"):' · '+labels[item.state])));label.append(info);row.append(label);list.append(row);
  }
  if(!library.media.length)list.append(element('p',tr('没有可管理的素材',"No media to manage"),'muted'));
  const trash=$('trash-list');trash.replaceChildren();$('trash-count').textContent=library.trash.length+tr(' 项'," items");
  for(const item of library.trash){const row=element('div',undefined,'manage-row'),info=element('div');info.append(element('strong',item.title),element('small',item.detail||''),element('small',itemInfo(item)),element('small',labels[item.state]+(item.deleted_at?' · '+new Date(item.deleted_at*1000).toLocaleString(tr('zh-CN','en')):'')+tr(' · 备份保留'," · Backup saved")+(item.error?' · '+runtimeMessage(item.error,tr('处理失败','Processing failed')):'')));row.append(info);const restore=element('button',tr('恢复',"Restore"));restore.dataset.restoreId=item.id;restore.setAttribute('aria-label',tr('恢复 ',"Restore ")+item.title+(item.detail?tr('，',', ')+item.detail:''));restore.disabled=!['deleted','delete_error','restore_error'].includes(item.state)||busy()||($('restore-on-device').checked&&!deviceReady());restore.onclick=()=>manage([item.id],true);row.append(restore);trash.append(row);}
  if(!library.trash.length)trash.append(element('p',tr('回收站为空',"Trash is empty"),'muted'));updateMarked();
}
async function manage(ids,restore=false){
  if(ids.length>100){toast(tr('每批最多选择 100 项内容，请分批操作。',"Select up to 100 items per batch."));return;}
  const withDevice=$(restore?'restore-on-device':'delete-on-device').checked;if(withDevice&&!deviceReady()){toast(tr('设备离线，可连接后操作，或取消设备选项仅管理素材库。',"The frame is offline. Reconnect it or clear the frame option to update the library only."));return;}
  const message=restore?tr('恢复所选素材',"Restore the selected media")+(withDevice?tr('并传回设备？'," and send it back to the frame?"):tr('到素材库？'," to the library?")):tr('删除 ',"Delete ")+ids.length+tr(' 项素材'," media items")+(withDevice?tr('，并删除设备上的对应文件？正在播放的所选内容将停止。'," and remove the files from the frame? Playback of the selected media will stop."):tr('，仅移入素材库回收站？'," from the library?"))+tr('备份将保留，可从回收站恢复。'," A backup will be saved in the trash for recovery.");if(!await ask(message))return;
  try{await api(restore?'/api/restore':'/api/delete',{mediaIds:ids,deviceId:withDevice?device().id:''});ids.forEach(id=>marked.delete(id));await refresh();toast(withDevice?tr('设备任务已提交，可查看执行状态。',"The frame task was submitted. Check its status in the console."):restore?tr('已恢复到素材库',"Restored to the library"):tr('已移入回收站',"Moved to the trash"));}catch(e){toast(e.message);}
}
function saveQueue(){queueCustomized=true;if(accountKey)localStorage.setItem(accountKey+':queue',JSON.stringify({order:queueOrder,checked:[...queueChecked]}));queueSignature='';renderQueue();}
function reconcileQueue(){const ids=library.media.filter(m=>m.kind==='video'&&m.state==='ready').map(m=>m.id);if(!queueInitialized||!queueCustomized){queueOrder=ids;queueChecked=new Set(ids.length<=100?ids:[]);queueInitialized=true;}else{queueOrder=queueOrder.filter(id=>ids.includes(id));for(const id of ids)if(!queueOrder.includes(id))queueOrder.push(id);queueChecked=new Set([...queueChecked].filter(id=>ids.includes(id)));}}
function renderQueue(){
  const enabled=deviceReady()&&!busy();$('queue-play').disabled=!enabled||queueChecked.size===0||queueChecked.size>100;$('queue-count').textContent=queueChecked.size+' / '+queueOrder.length+tr(' 段视频'," videos")+(queueOrder.length>100?tr(' · 每批最多 100 段'," · Up to 100 at a time"):'');$('queue-select-all').disabled=busy();$('queue-select-all').checked=queueOrder.length>0&&queueOrder.every(id=>queueChecked.has(id));$('queue-select-all').indeterminate=queueChecked.size>0&&!$('queue-select-all').checked;
  const key=JSON.stringify([queueOrder,[...queueChecked],selected,currentIds(),library.jobs,enabled]);if(key===queueSignature)return;queueSignature=key;
  const list=$('playback-queue');list.replaceChildren();
  queueOrder.forEach((id,index)=>{const item=library.media.find(m=>m.id===id);if(!item)return;const row=element('div',undefined,'queue-row'+(currentItem()?.id===id?' current':''));const check=element('input');check.type='checkbox';check.checked=queueChecked.has(id);check.disabled=busy();check.setAttribute('aria-label',tr('轮播选择 ',"Include in playlist: ")+item.title+(item.detail?tr('，',', ')+item.detail:''));check.onchange=()=>{if(check.checked){if(queueChecked.size>=100){check.checked=false;toast(tr('每个轮播列表最多 100 段视频',"A playlist can contain up to 100 videos."));return;}queueChecked.add(id);}else queueChecked.delete(id);saveQueue();};row.append(check,element('span',String(index+1),'queue-index'));const select=element('button',undefined,'queue-choice');select.setAttribute('aria-label',tr('预览 ',"Preview ")+item.title+(item.detail?tr('，',', ')+item.detail:''));const img=element('img');img.src='/api/media/'+id+'/thumb';img.alt='';img.loading='lazy';select.append(img);const info=element('div');info.append(element('strong',item.title),element('small',item.detail||itemInfo(item)));if(currentItem()?.id===id)info.append(element('small',device()?.status?.paused?tr('设备已暂停',"Paused on the frame"):tr('设备正在播放',"Playing on the frame"),'on-screen'));select.append(info);select.onclick=()=>choose(item);row.append(select);const moves=element('div',undefined,'queue-moves');for(const [label,delta] of [[tr('上移',"Move up"),-1],[tr('下移',"Move down"),1]]){const move=element('button',label);move.setAttribute('aria-label',item.title+' '+label);move.disabled=busy()||index+delta<0||index+delta>=queueOrder.length;move.onclick=()=>{[queueOrder[index],queueOrder[index+delta]]=[queueOrder[index+delta],queueOrder[index]];saveQueue();};moves.append(move);}row.append(moves);list.append(row);});
  if(!queueOrder.length)list.append(element('p',tr('上传视频后，可以在这里管理轮播列表。',"Upload videos to manage your playlist here."),'muted'));
  const history=$('job-history');history.replaceChildren();const actionNames={play:tr('视频播放',"Play video"),image:tr('图片展示',"Show photo"),playlist:tr('自动轮播',"Autoplay"),pause:tr('暂停',"Pause"),resume:tr('继续',"Resume"),stop:tr('停止',"Stop"),volume:tr('音量',"Volume"),loop:tr('循环设置',"Loop settings"),loopGap:tr('照片停留',"Photo interval"),delete:tr('删除内容',"Delete media"),restore:tr('恢复内容',"Restore media"),refresh:tr('刷新连接',"Refresh connection"),displaySize:tr('屏幕方向',"Frame orientation"),liveStart:tr('启动实时同步','Start live sync')};
  for(const job of library.jobs){const row=element('div',undefined,'manage-row'),info=element('div');info.append(element('strong',actionNames[job.action]||job.action),element('small',library.media.find(m=>m.id===job.media)?.title||runtimeMessage(job.result?.error,job.result?.error?tr('设备操作失败','Frame task failed'):'')));row.append(info,element('span',{queued:tr('等待执行',"Queued"),running:tr('正在执行',"In progress"),done:tr('已完成',"Completed"),error:tr('未完成',"Incomplete")}[job.state]||job.state,'pill'+(job.state==='error'?' error':'')));history.append(row);}if(!library.jobs.length)history.append(element('p',tr('暂无操作记录',"No recent activity"),'muted'));
}
function renderDevice(){
  const d=device(),connected=deviceReady(),pending=busy(),status=d?.status||{},wifi=deviceTransport()==='wifi';
  $('connection-badge').textContent=connected?(wifi?tr('Wi-Fi 云端连接',"Wi-Fi cloud connection"):tr('USB 连接',"USB connected")):d?.online?(wifi?tr('屏幕控制台离线',"Frame console offline"):tr('USB 未连接',"USB disconnected")):d?(wifi?tr('屏幕离线',"Frame offline"):tr('助手离线',"Helper offline")):tr('未绑定',"Unpaired");$('device-status').textContent=d?(connected?(wifi?tr('屏幕已通过 Wi-Fi 连接公开平台，保持屏幕供电联网即可。',"The frame is connected to the cloud over Wi-Fi. Keep it powered and online."):tr('USB 连接正常。请保持电脑开机联网、连接助手运行。',"The frame is connected over USB. Keep the computer online and the connection helper running.")):d.online?runtimeMessage(status.error,wifi?tr('屏幕已联网，但本地控制台暂不可用，请在 App 中检查屏幕。',"The frame is online, but its local console is unavailable. Check the frame in the app."):tr('请用 USB 数据线连接屏幕。',"Connect the frame with a USB data cable.")):(wifi?tr('屏幕离线，请检查供电和 Wi-Fi，恢复连接后刷新。',"The frame is offline. Check power and Wi-Fi, then refresh when it reconnects."):tr('连接助手离线，请在电脑运行光帆映射连接助手。',"The connection helper is offline. Start the Guangfan Connection Helper on your computer."))):tr('先用手机 App 蓝牙配网，再生成云端绑定码，在 App 本地控制台“连接公开平台”中完成绑定。',"Set up Wi-Fi over Bluetooth in the mobile app. Generate a cloud pairing code, then open Connect to Cloud Platform in the app's local console to pair the frame.");
  $('preparation-note').textContent=wifi?tr('屏幕联网后自动制作，原文件保留。',"Media processes automatically when the frame is online. Your original is saved."):tr('连接助手运行时自动制作，原文件保留。',"Media processes automatically while the connection helper is running. Your original is saved.");$('upload-help').textContent=wifi?tr('屏幕需保持供电和 Wi-Fi 联网。离线时原文件保留，恢复连接后继续处理。',"Keep the frame powered and connected to Wi-Fi. Originals are saved and processing resumes when the frame reconnects."):tr('USB 方式需要电脑保持开机联网，并用 USB 连接屏幕；助手离线时，素材等待处理。',"Keep the computer online and the frame connected over USB. Media stays queued while the helper is offline.");
  $('header-device').textContent=$('connection-badge').textContent;$('header-device').classList.toggle('error',!connected);if($('device-settings').dataset.device!==String(d?.id||'')){$('device-settings').dataset.device=String(d?.id||'');$('device-settings').open=!d;}
  const choice=library.media.find(m=>m.id===selected);$('send').disabled=!connected||!choice||pending;$('send').textContent=choice?.kind==='image'?tr('显示这张图片',"Show this photo"):tr('发送视频到设备',"Send video to frame");
  for(const id of ['pause','resume','stop','playlist','loop','photo-gap','save-gap','volume','refresh-device'])$(id).disabled=!connected||pending;
  $('playlist').disabled||=!library.media.some(m=>m.kind==='video'&&m.state==='ready');$('pause').disabled||=status.kind!=='video'||status.paused;$('resume').disabled||=status.kind!=='video'||!status.paused;$('stop').disabled||=status.kind!=='video'&&!status.loopWaiting;$('unpair').hidden=!d;$('refresh-device').disabled=pending;
  if(connected&&!pending){if(typeof status.loop==='boolean')$('loop').checked=status.loop;if(typeof status.loopGapSeconds==='number'){$('photo-gap').checked=status.loopGapSeconds>0;if(status.loopGapSeconds>0&&accountKey&&localStorage.getItem(accountKey+':gap')!==String(status.loopGapSeconds))localStorage.setItem(accountKey+':gap',String(status.loopGapSeconds));if(status.loopGapSeconds>0&&document.activeElement!==$('gap-seconds'))$('gap-seconds').value=status.loopGapSeconds;}if(typeof status.volume==='number'&&document.activeElement!==$('volume'))$('volume').value=status.volume;}
  $('gap-setting').hidden=!$('photo-gap').checked;$('volume-value').textContent=$('volume').value;const current=currentItem();
  const badge=!connected?tr('未连接',"Disconnected"):status.loopWaiting?tr('照片停留中',"Showing interval photo"):status.paused?tr('已暂停',"Paused"):status.kind==='video'?tr('视频播放中',"Playing video"):tr('图片展示中',"Showing photo");$('current-badge').textContent=$('playback-badge').textContent=badge;
  $('current-title').textContent=current?.title||(connected?tr('设备当前内容未在素材库中',"What's on the frame isn't in your library"):d?tr('等待屏幕连接',"Waiting for the frame"):tr('还没有绑定屏幕',"No frame paired"));$('current-detail').textContent=(current?.detail||'')+(!connected?(current?tr(' · 最近确认的内容'," · Last confirmed media"):wifi?tr('屏幕供电联网且控制台就绪后，才能读取和控制播放。',"Power on the frame and connect it to Wi-Fi to view and control playback."):tr('电脑运行连接助手并通过 USB 连接屏幕后，才能读取和控制播放。',"Run the connection helper and plug in the frame using USB to view and control playback.")):'');$('select-current').disabled=!current;
  const readyVideos=library.media.filter(m=>m.kind==='video'&&m.state==='ready');const overPlaylistLimit=readyVideos.length>100;$('playlist').disabled||=overPlaylistLimit;$('playlist-limit-note').hidden=!overPlaylistLimit;$('playlist-batch').hidden=!overPlaylistLimit;$('playlist-status').textContent=status.playlistActive?tr('自动轮播 · ',"Autoplay · ")+(Number(status.playlistIndex||0)+1)+' / '+(status.playlistPaths?.length||0)+tr(' 段视频 · '," videos · ")+(status.loop===false?tr('播完停止',"Stop at end"):tr('持续循环',"Loop continuously")):tr('单个素材播放 · 素材库共 ',"Single item playback · ")+readyVideos.length+tr(' 段视频'," videos");
  $('loop-label').textContent=status.playlistActive?tr('轮播列表循环',"Loop the playlist"):tr('单视频循环播放',"Loop this video");$('playlist').textContent=overPlaylistLimit?tr('全部轮播超过 100 段上限',"Play all unavailable: over 100 videos"):status.playlistActive?tr('重新开始全部视频轮播',"Restart playlist"):tr('全部视频自动轮播',"Play all videos");
  const next=fromPath(status.nextPath);$('photo-gap-note').textContent=status.loopWaiting?tr('照片还将停留约 ',"Photo stays for about ")+(status.remainingSeconds??0)+tr(' 秒，随后播放'," s, then plays ")+(next?tr('「','“')+next.title+tr('」','”'):tr('下一段视频',"the next video")):status.loopGapSeconds>0?tr('循环之间显示背景照片。关闭开关后直接继续视频。',"Show the background photo between loops. Turn this off to play the next video immediately."):status.repeatInPlace&&status.loop?tr('单视频持续循环，循环之间不展示照片。',"The video repeats continuously."):tr('照片停留已关闭。',"The photo interval is off.");
  $('now-playing').textContent=connected?(status.playing?tr('设备正在播放：',"Playing on frame: "):status.paused?tr('设备已暂停：',"Paused on frame: "):status.kind==='image'?tr('设备正在显示：',"Showing on frame: "):tr('设备当前内容：',"On your frame: "))+(current?.title||tr('设备已有内容',"Existing frame media"))+(status.playlistActive?tr(' · 视频轮播'," · Video playlist"):''):'';
  const job=library.jobs.find(j=>j.device===d?.id),stateLabels={queued:wifi?tr('等待屏幕接收',"Waiting for the frame"):tr('等待连接助手接收',"Waiting for the connection helper"),running:tr('正在执行设备操作',"Frame task in progress"),done:tr('设备操作成功',"Frame task completed"),error:tr('设备操作失败',"Frame task failed")};const jobError=runtimeMessage(job?.result?.error,'');$('job-status').textContent=job?stateLabels[job.state]+(jobError?tr('：',': ')+jobError:''):'';if(view==='manage')updateMarked();if(view==='playback')renderQueue();renderSize();renderQuickPlay();renderBottleStudio();if(view==='threegs')renderThreeGS();
}
async function refresh(){
  if(!csrf||refreshing)return;refreshing=true;
  try{library=await api('/api/library');nameBottleMedia();const old=$('devices').value,ids=library.devices.map(d=>d.id).join(',');if($('devices').dataset.ids!==ids){$('devices').dataset.ids=ids;$('devices').replaceChildren();for(const d of library.devices){const option=element('option',d.name);option.value=d.id;$('devices').append(option);}if(!library.devices.length){const option=element('option',tr('尚未绑定设备',"No frame paired"));option.value='';$('devices').append(option);}else if(library.devices.some(d=>d.id===old))$('devices').value=old;}
    reconcileQueue();if(selected&&!library.media.some(m=>m.id===selected&&m.state==='ready'))clearPreview();if(!selected){const saved=accountKey&&localStorage.getItem(accountKey+':selected');const first=library.media.find(m=>m.id===saved&&m.state==='ready')||currentItem()||library.media.find(m=>m.state==='ready');if(first)choose(first,false);}const upload=library.media.find(m=>m.id===uploadId);if(upload){$('upload-progress').removeAttribute('value');$('upload-progress').hidden=true;$('upload-message').textContent=upload.state==='ready'?tr('全屏素材处理完成，可预览并发送。',"Media is ready to preview and send to the frame."):upload.state==='error'?runtimeMessage(upload.error,tr('素材处理失败，请重新上传。',"Processing failed. Upload the file again.")):['processing','queued','waiting_assistant'].includes(upload.state)?processingMessage():labels[upload.state]||upload.state;}
    if(pairDeviceCount!==null&&library.devices.length>pairDeviceCount){$('pair-info').hidden=true;$('pair-code').textContent='';$('copy-pair-code').disabled=true;pairDeviceCount=null;}renderLists();renderDevice();
  }catch(e){toast(e.message);}finally{refreshing=false;}
}
async function enter(){const me=await api('/api/me');csrf=me.csrf;accountKey='screen-cloud:'+me.owner;const savedGap=Number(localStorage.getItem(accountKey+':gap'));if(Number.isInteger(savedGap)&&savedGap>=1&&savedGap<=120)$('gap-seconds').value=savedGap;try{const saved=JSON.parse(localStorage.getItem(accountKey+':queue')||'null');if(saved&&Array.isArray(saved.order)&&Array.isArray(saved.checked)){queueOrder=saved.order;queueChecked=new Set(saved.checked.length<=100?saved.checked:[]);queueCustomized=true;queueInitialized=true;}}catch{/* Ignore malformed local preferences. */}$('account-name').textContent=me.name;const savedSize=localStorage.getItem(accountKey+':outputSize');if(outputSizes.includes(savedSize))$('upload-size').value=savedSize;$('login').hidden=true;$('app').hidden=false;const initialView=location.hash.slice(1);view=Object.hasOwn(viewTitles,initialView)?initialView:'playback';await refresh();renderBottleStudio();}
async function control(action,extra={}){if(!deviceReady()){toast(tr('屏幕尚未就绪，请检查连接后重试。',"The frame is unavailable. Check the connection and try again."));renderDevice();return null;}if(controlling)return null;if(!['refresh','liveStart'].includes(action))stopBottleLive(tr('已切换到相框播放控制。',"Switched to frame playback controls."));controlling=true;renderDevice();try{const result=await api('/api/control',{deviceId:device()?.id,action,...extra});await refresh();return result;}catch(e){toast(e.message);await refresh();return null;}finally{controlling=false;renderDevice();}}
document.querySelectorAll('[data-view]').forEach(node=>node.onclick=()=>setView(node.dataset.view));$('devices').onchange=()=>{cancelBottleSend(tr('已切换设备，请重新点击发送。',"The frame has changed. Click Send again."));stopBottleLive(tr('已切换相框。',"Switched to another frame."));bottleLiveAttempted=false;renderDevice();};
$('pair-device').onclick=async()=>{try{const p=await api('/api/pair',{});pairDeviceCount=library.devices.length;$('pair-code').textContent=p.code;$('copy-pair-code').disabled=false;$('pair-info').hidden=false;}catch(e){toast(e.message);}};
$('copy-pair-code').onclick=async()=>{const code=$('pair-code').textContent;if(!/^[a-f0-9]{32}$/i.test(code))return;try{if(!navigator.clipboard?.writeText)throw Error(tr('无法自动复制',"Couldn't copy automatically."));await navigator.clipboard.writeText(code);toast(tr('云端绑定码已复制，请在 App 本地控制台“连接公开平台”中粘贴。',"Cloud pairing code copied. Paste it in Connect to Cloud Platform in the app's local console."));}catch{toast(tr('请长按或选中上方 32 位云端绑定码复制。',"Select or press and hold the 32-character pairing code above to copy it."));}};
$('unpair').onclick=async()=>{if(!await ask(tr('解除这台设备的绑定？解绑后将无法继续接收当前账号的云端任务。',"Unpair this frame? It will stop receiving cloud tasks from this account.")))return;try{await api('/api/unpair',{deviceId:device().id});await refresh();}catch(e){toast(e.message);}};
function playSelected(){const choice=library.media.find(m=>m.id===selected);if(!choice||!deviceReady()||busy())return;return control(choice.kind==='image'?'image':'play',{mediaId:selected,volume:Number($('volume').value),loop:$('loop').checked});}
$('send').onclick=playSelected;for(const action of ['pause','resume','stop'])$(action).onclick=()=>control(action);
$('playlist').onclick=()=>{if(library.media.filter(m=>m.kind==='video'&&m.state==='ready').length>100){toast(tr('单次轮播最多 100 段视频，请在轮播列表中分批选择。',"A playlist can contain up to 100 videos. Choose videos in smaller batches."));return;}control('playlist',{volume:Number($('volume').value),loop:$('loop').checked});};$('playlist-batch').onclick=()=>{setView('playback');$('queue-select-all').focus();};$('loop').onchange=()=>control('loop',{loop:$('loop').checked});
$('queue-select-all').onchange=()=>{if($('queue-select-all').checked&&queueOrder.length>100){$('queue-select-all').checked=false;toast(tr('共有 ',"There are ")+queueOrder.length+tr(' 段视频，单次最多选择 100 段，请逐项勾选并分批轮播。'," videos. Select up to 100 at a time to play automatically."));renderQueue();return;}queueChecked=$('queue-select-all').checked?new Set(queueOrder):new Set();saveQueue();};$('queue-play').onclick=()=>control('playlist',{mediaIds:queueOrder.filter(id=>queueChecked.has(id)),volume:Number($('volume').value),loop:$('loop').checked});$('select-current').onclick=()=>{const item=currentItem();if(item)choose(item);};$('show-all').onclick=()=>setView('all');
function saveGap(){const seconds=$('photo-gap').checked?Number($('gap-seconds').value):0;if(!Number.isInteger(seconds)||seconds<0||seconds>120||($('photo-gap').checked&&seconds===0)){toast(tr('停留时间为 1–120 秒',"Set the photo interval to 1–120 seconds."));return;}control('loopGap',{seconds});}
$('photo-gap').onchange=()=>{$('gap-setting').hidden=!$('photo-gap').checked;saveGap();};$('save-gap').onclick=saveGap;
$('volume').oninput=()=>{$('volume-value').textContent=$('volume').value;};$('volume').onchange=()=>control('volume',{volume:Number($('volume').value)});$('refresh-device').onclick=()=>deviceReady()?control('refresh'):refresh();
$('select-all').onchange=()=>{const check=$('select-all').checked,eligible=library.media.filter(m=>!m.protected&&['ready','error'].includes(m.state));if(check&&eligible.length>100){toast(tr('共有 ',"There are ")+eligible.length+tr(' 项可删除内容，每批最多选择 100 项，请逐项勾选并分批删除。'," items you can delete. Select up to 100 at a time."));updateMarked();return;}marked.clear();if(check)eligible.forEach(m=>marked.add(m.id));listSignature='';renderLists();};$('delete-selected').onclick=()=>manage([...marked]);$('delete-on-device').onchange=updateMarked;$('restore-on-device').onchange=updateMarked;

function renderSize(){
  const d=device(),display=d?.status?.display;
  const actual=outputSizes.includes(display?.size)?display.size:outputSizes.includes(d?.status?.displaySize)?d.status.displaySize:null;
  document.querySelectorAll('[data-size]').forEach(button=>{
    button.setAttribute('aria-pressed',String(actual===button.dataset.size));
    button.disabled=!deviceReady()||busy()||sizeSwitching||(!display?.available&&!actual);
  });
  $('sidebar-size').textContent=actual?actual.replace('x',' × ')+(actual==='1280x800'?tr(' 横屏'," landscape"):tr(' 竖屏'," portrait")):'800 × 1280 / 1280 × 800';
  $('size-status').textContent=sizeSwitching?tr('屏幕方向任务正在提交…',"Updating frame orientation…"):actual?tr('当前 ',"Current: ")+actual.replace('x',' × ')+(actual==='1280x800'?tr(' 横屏，请将屏幕横放。'," landscape. Position the frame horizontally. "):tr(' 竖屏，请将屏幕竖放。'," portrait. Position the frame vertically. "))+tr('已有素材保留原尺寸。',"Existing media keeps its original dimensions."):deviceReady()?runtimeMessage(display?.error,deviceTransport()==='wifi'?tr('屏幕暂未提供方向控制，请检查本地控制台。',"Frame orientation controls are unavailable. Check the local console."):tr('助手尚未提供方向控制，请更新连接助手。',"Update the connection helper to use the orientation controls.")):tr('连接屏幕后可切换方向。已有素材保留原尺寸。',"Connect the frame to change its orientation. Existing media keeps its original dimensions.");
  $('upload-size').disabled=uploading;
  const mismatch=actual&&actual!==$('upload-size').value;
  $('upload-size-note').textContent=mismatch?tr('播放前，请将屏幕方向切换为 ',"Before playback, set the frame orientation to ")+$('upload-size').value.replace('x',' × ')+tr('。','.'):tr('视频与图片按所选规格等比铺满，不拉伸。',"Videos and photos fill the selected size while keeping their proportions.");
}
function renderQuickPlay(){
  const choice=library.media.find(m=>m.id===selected&&m.state==='ready');
  const visible=quickPlayVisible&&Boolean(choice)&&!['manage','bottle','threegs'].includes(view)&&Boolean(csrf);
  $('quick-play').hidden=!visible;document.body.classList.toggle('quick-play-open',visible);
  if(!visible)return;
  $('quick-play-thumb').src='/api/media/'+choice.id+'/thumb';$('quick-play-title').textContent=choice.title;$('quick-play-meta').textContent=itemInfo(choice);
  $('quick-play-button').textContent=busy()?tr('正在执行…',"In progress…"):choice.kind==='image'?tr('展示到屏幕',"Show on frame"):tr('播放到屏幕',"Play on frame");
  $('quick-play-button').disabled=!deviceReady()||busy();$('quick-play-status').textContent=deviceReady()?'':deviceTransport()==='wifi'?tr('屏幕联网且控制台就绪后可播放',"Connect the frame over Wi-Fi to start playback."):tr('连接 USB 屏幕并运行助手后可播放',"Connect the frame over USB and run the connection helper to start playback.");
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
    const timeout=setTimeout(()=>finish(image?Error(tr('无法读取图片信息，请换一个可正常打开的文件后重试。',"Couldn't read the image. Try a file you can open.")):null),10000);
    media.onerror=()=>finish(image?Error(tr('无法读取图片，请选择 JPG、PNG 或 WebP 文件。',"Couldn't open the image. Choose a JPG, PNG, or WebP file.")):null);
    if(image){media.onload=()=>finish(media.naturalWidth*media.naturalHeight>16000000?Error(tr('图片不能超过 1600 万像素',"Choose a photo of up to 16 megapixels.")):null);}
    else{media.preload='metadata';media.onloadedmetadata=()=>finish(!Number.isFinite(media.duration)||media.duration<=0?null:media.duration>600?Error(tr('支持 10 分钟以内的视频',"Choose a video up to 10 minutes long.")):null);}
    media.src=objectUrl;
  });
}
function stopBottleLive(message=tr('实时同步已停止。',"Live sync stopped.")){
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
  $(mode+'-live-start').textContent=running?tr('正在同步…',"Syncing…"):tr('开始实时同步',"Start live sync");
  $(mode+'-live-stop').hidden=!running;
}
function renderBottleLive(active){
  if(bottleLiveOperation?.view==='bottle'&&!liveTargetMatches(bottleLiveOperation))stopBottleLive(tr('页面或相框已变化，实时同步已停止。',"Live sync stopped because the page or frame changed."));
  const auto=Boolean(accountKey)&&localStorage.getItem(accountKey+':bottle-live-auto')!=='off';
  $('bottle-live-auto').checked=auto;
  renderLiveButtons('bottle',active&&liveTargetReady()&&!bottleSend);
  const fallback=!deviceReady()?tr('相框连接后，可开启自由探索实时同步。',"Connect a frame to sync the scene live."):!liveTargetReady()?tr('当前连接助手尚不支持实时同步。',"The current connection helper does not support live sync."):tr('准备就绪，开启后拖动画布即可同步相框视角。',"Ready. Start live sync and drag the scene to update the frame's view.");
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
  if(bottleLiveOperation?.view==='threegs'&&(!liveTargetMatches(bottleLiveOperation)||scene?.state==='error'))stopBottleLive(tr('场景或相框已变化，实时同步已停止。',"Live sync stopped because the scene or frame changed."));
  renderLiveButtons('threegs',Boolean(csrf)&&scene?.state==='ready'&&liveTargetReady());
  const fallback=!deviceReady()?tr('等待相框连接。',"Waiting for the frame to connect."):!liveTargetReady()?tr('请通过 USB 连接支持实时同步的相框助手。',"Connect the frame over USB and use a helper that supports live sync."):scene?.state==='ready'?tr('准备就绪，可以开始同步。',"Ready to start live sync."):tr('正在加载三维标本…',"Loading the 3D specimen…");
  const message=scene?.error?runtimeMessage(scene.error,tr('3D 场景加载失败。','The 3D scene could not load.')):liveInfo.threegs.message||fallback;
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
  report('connecting',tr('正在连接实时同步…',"Connecting live sync…"));
  try{
    if(!window.BottleLive)throw Error(tr('实时同步组件未加载，请刷新网页后重试。',"Live sync did not load. Refresh the page and try again."));
    const deadline=Date.now()+10000;
    while(current()){
      const frame=$(mode+'-scene').contentWindow;
      const scene=mode==='bottle'?frame?.__bottle:frame?.ThreeGS;
      if(scene?.state==='error')throw Error(runtimeMessage(scene.error,tr('3D 场景加载失败。',"The 3D scene could not load.")));
      if(scene?.canvas&&(mode==='bottle'||scene.state==='ready')){operation.scene=scene;break;}
      if(Date.now()>deadline)throw Error(tr('3D 场景尚未加载，请稍后重试。',"The 3D scene is still loading. Try again shortly."));
      await new Promise(resolve=>setTimeout(resolve,100));
    }
    if(!current())return;
    operation.scene.setLivePreview?.(true);
    const session=await api('/api/control',{deviceId:operation.deviceId,action:'liveStart'});
    if(!current())return;
    const connectDeadline=Date.now()+70000;
    report('connecting',tr('正在等待相框助手建立实时连接…',"Waiting for the connection helper to start live sync…"));
    while(current()){
      const snapshot=await api('/api/library');
      if(!current())return;
      const task=snapshot.jobs.find(job=>job.id===session.id);
      if(task?.state==='done')break;
      if(task?.state==='error')throw Error(runtimeMessage(task.result?.error,tr('相框助手未能启动实时连接，请重试。',"The connection helper could not start live sync. Please try again.")));
      if(Date.now()>connectDeadline)throw Error(tr('相框助手连接超时，请检查助手后重试。',"The connection helper timed out. Check that it's running and try again."));
      await new Promise(resolve=>setTimeout(resolve,1200));
    }
    if(!current())return;
    await window.BottleLive.start({canvas:operation.scene.canvas,deviceId:operation.deviceId,session:session.live,onStatus:status=>{
      if(!current())return;
      if(['error','stopped'].includes(status.state)){bottleLiveOperation=null;operation.scene?.setLivePreview?.(false);}
      const fallback=status.state==='error'?tr('实时同步连接未完成，请重试。',"Live sync didn't connect. Please try again."):tr('正在连接实时同步…','Connecting live sync…');
      report(status.state,runtimeMessage(status.message,fallback));
    }});
  }catch(error){
    if(bottleLiveOperation!==operation)return;
    const message=runtimeMessage(error.message,tr('实时同步连接未完成，请重试。',"Live sync didn't connect. Please try again."));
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
window.addEventListener?.('pagehide',()=>stopBottleLive(tr('页面已关闭，实时同步已停止。',"Live sync stopped because the page was closed.")));
window.addEventListener?.('hashchange',()=>{
  updateLanguageLinks();
  if(csrf&&view!==location.hash.slice(1))setView(location.hash.slice(1));
});
function expireSession(){
  cancelBottleSend(tr('登录已过期，请重新登录后发送。',"Your session expired. Sign in again before sending."));
  stopBottleLive(tr('登录已过期，实时同步已停止。',"Live sync stopped because your session expired."));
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
  if(!csrf||accountKey!==account||csrf!==session)throw bottleCancellation(tr('登录状态已变化，请重新登录后操作。',"Your sign-in changed. Sign in again to continue."));
}
function renderSceneDevicePicker(id){
  const picker=$(id),signature=JSON.stringify(library.devices.map(item=>[item.id,item.name,item.online,item.status?.connected]));
  if(picker.dataset.devices!==signature){
    picker.dataset.devices=signature;picker.replaceChildren();
    for(const item of library.devices){const option=element('option',item.name+(item.online&&item.status?.connected?tr(' · 已连接'," · Connected"):tr(' · 未就绪'," · Unavailable")));option.value=item.id;picker.append(option);}
    if(!library.devices.length){const option=element('option',tr('尚未绑定相框',"No frame paired"));option.value='';picker.append(option);}
  }
  picker.value=$('devices').value;picker.disabled=!csrf||!library.devices.length;
}
function renderBottleStudio(){
  const studio=$('bottle-studio');if(!studio)return;
  const active=view==='bottle'&&Boolean(csrf),frame=$('bottle-scene');studio.hidden=!active;
  if(active&&!frame.dataset.bottleLoaded){frame.src=(frame.dataset.src||'/bottle-voyage/index.html')+(consoleEnglish?'?lang=en':'');frame.dataset.bottleLoaded='true';}
  if(!active&&frame.dataset.bottleLoaded){frame.src='about:blank';frame.removeAttribute('src');delete frame.dataset.bottleLoaded;}
  if(bottleSend&&(view!=='bottle'||accountKey!==bottleSend.account||csrf!==bottleSend.session||$('devices').value!==bottleSend.deviceId))cancelBottleSend(tr('页面或设备已变化，自动发送已取消；视频会保留在素材库。',"Automatic sending was canceled because the page or frame changed. The video is saved in your library."));
  renderSceneDevicePicker('bottle-device');
  const target=device(),ready=deviceReady(),item=bottleMedia(),pending=Boolean(bottleImport||bottleSend);
  $('bottle-connection').textContent=!target?tr('先在“播放管理”中绑定相框。',"Pair your frame in Playback first."):ready?target.name+tr('已连接。'," is connected."):target.name+tr('尚未就绪。请检查相框连接。'," is unavailable. Check the frame connection.");
  renderBottleLive(active);
  const current=currentItem();
  $('bottle-media-status').textContent=!item?tr('26 秒视频尚未加入我的素材库。',"The 26-second video is ready to add to your library."):item.state==='ready'?(current?.id===item.id&&target?.status?.playing?tr('相框正在播放琥珀航线。',"The frame is playing Amber Passage."):tr('26 秒竖版视频已就绪，可发送到相框。',"The 26-second portrait video is ready to send to the frame.")):item.state==='error'?runtimeMessage(item.error,tr('视频制作未完成，请在素材库查看详情。',"Video processing didn't finish. Check your library for details.")):tr('原视频已加入素材库，等待屏幕或连接助手制作。',"The original is saved in your library. Waiting for the frame or connection helper to process it.");
  $('bottle-save').disabled=!csrf||pending||uploading||Boolean(item&&item.state!=='error');
  $('bottle-save').textContent=item?.state==='error'?tr('重新制作并加入素材库',"Retry processing and add to library"):item?tr('已加入我的素材库',"Added to my library"):tr('加入我的素材库',"Add to my library");
  $('bottle-send').disabled=!csrf||!ready||busy()||pending||uploading||item?.state==='error';
  $('bottle-send').textContent=bottleSend?tr('正在准备发送…',"Preparing to send…"):tr('发送到相框',"Send to frame");
  const progress=$('bottle-import-progress');progress.hidden=bottleProgress===null;
  if(bottleProgress!==null){if(bottleProgress<0)progress.removeAttribute('value');else progress.value=bottleProgress;}
  const job=library.jobs.find(item=>item.id===bottleJobId);
  let message=bottleMessage;
  if(!pending&&job?.state==='done')message=tr('相框已确认播放任务。',"The frame confirmed the playback task.");
  if(!pending&&job?.state==='error')message=runtimeMessage(job.result?.error,tr('相框未完成播放，请检查连接后重试。',"The frame could not play the video. Check the connection and try again."));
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
    if(xhr.status===401)expireSession();
    const fallback=tr('上传失败','Upload failed. Please try again.');
    try{
      const result=JSON.parse(xhr.responseText);
      if(xhr.status>=400)throw Error(serviceMessage(result?.error,fallback));
      await callbacks.complete(result);
    }catch(error){
      callbacks.error(consoleEnglish&&xhr.status>=400&&error instanceof SyntaxError?Error(fallback):error);
    }
  };
  xhr.onerror=()=>callbacks.error(Error(tr('上传中断，请检查网络后重新尝试。',"Upload interrupted. Check your internet connection and try again.")));
  xhr.onabort=()=>callbacks.error(bottleCancellation(tr('上传已中止，视频尚未加入素材库。',"The upload was canceled before the video was added to your library.")));
  if(callbacks.timeout){xhr.timeout=callbacks.timeout;xhr.ontimeout=()=>callbacks.error(Error(tr('上传超时，请刷新素材库检查后再尝试。',"The upload timed out. Refresh your library before trying again.")));}
  xhr.onloadend=()=>callbacks.finished?.();xhr.send(file);return xhr;
}
async function saveBottle(){
  if(!csrf||!accountKey)throw Error(tr('请先登录后加入素材库。',"Sign in before adding media to your library."));
  if(bottleImport){if(bottleImport.account===accountKey)return bottleImport.promise;throw Error(tr('上一项导入尚未结束，请稍后重试。',"Another import is still running. Try again shortly."));}
  if(uploading)throw Error(tr('正在上传其他素材，请稍后再加入。',"Another upload is in progress. Try again shortly."));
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
      bottleMessage=item.state==='ready'?tr('视频已在我的素材库，可直接发送。',"The video is already in your library and ready to send."):tr('原视频已在素材库，正在等待制作完成。',"The original is in your library and is waiting to be processed.");
      return item;
    }
    bottleMessage=tr('正在读取 26 秒竖版视频…',"Reading the 26-second portrait video…");bottleProgress=-1;renderBottleStudio();
    const timeoutController=new AbortController(),timeout=setTimeout(()=>timeoutController.abort(),45000);
    let blob;
    try{const response=await fetch(BOTTLE_ASSET.url,{credentials:'same-origin',cache:'force-cache',signal:timeoutController.signal});if(!response.ok)throw Error(tr('暂时无法读取内置视频，请稍后重试。',"Couldn't read the built-in video. Try again shortly."));blob=await response.blob();}
    catch(error){if(timeoutController.signal.aborted)throw Error(tr('读取视频超时，请稍后重试。',"Reading the video timed out. Try again shortly."));throw error;}
    finally{clearTimeout(timeout);}
    assertBottleSession(operation.account,operation.session);
    if(blob.size!==BOTTLE_ASSET.bytes)throw Error(tr('内置视频读取不完整，请重新尝试。',"The built-in video loaded partially. Please try again."));
    if(globalThis.crypto?.subtle){
      const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
      const actual=[...new Uint8Array(digest)].map(value=>value.toString(16).padStart(2,'0')).join('');
      if(actual!==BOTTLE_ASSET.sha256)throw Error(tr('内置视频校验失败，请刷新页面后重试。',"The built-in video failed verification. Refresh the page and try again."));
    }
    assertBottleSession(operation.account,operation.session);
    const file=new File([blob],BOTTLE_ASSET.fileName,{type:'video/mp4'});
    bottleMessage=tr('正在加入我的素材库…',"Adding to your library…");bottleProgress=0;renderBottleStudio();
    const result=await new Promise((resolve,reject)=>uploadOriginal(file,'800x1280',{
      progress:event=>{if(event.lengthComputable){bottleProgress=event.loaded/event.total*100;renderBottleStudio();}},
      complete:resolve,error:reject,timeout:300000
    }));
    assertBottleSession(operation.account,operation.session);
    uploadId=result.id;localStorage.setItem(operation.account+':bottle-media',result.id);
    bottleProgress=null;bottleMessage=tr('原视频已加入我的素材库，屏幕或连接助手联网后会自动制作。',"The original is saved in your library. Processing will resume when the frame or helper comes online.");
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
  if(operation.controller.signal.aborted||view!=='bottle'||$('devices').value!==operation.deviceId)throw bottleCancellation(tr('自动发送已取消；视频会保留在我的素材库。',"Automatic sending was canceled. The video is saved in your library."));
  if(!deviceReady())throw Error(tr('相框已离线，视频会保留；连接后请重新发送。',"The frame went offline. The video is saved, and you can send it again after reconnecting."));
}
function bottleDelay(signal){
  return new Promise((resolve,reject)=>{
    if(signal.aborted){reject(bottleCancellation(tr('自动发送已取消。',"Automatic sending was canceled.")));return;}
    const aborted=()=>{clearTimeout(timer);reject(bottleCancellation(tr('自动发送已取消。',"Automatic sending was canceled.")));};
    const timer=setTimeout(()=>{signal.removeEventListener('abort',aborted);resolve();},2000);
    signal.addEventListener('abort',aborted,{once:true});
  });
}
async function sendBottle(){
  if(view!=='bottle'||bottleSend||!csrf||!deviceReady()||busy()||uploading)return;
  const operation={account:accountKey,session:csrf,deviceId:device().id,controller:new AbortController()};bottleSend=operation;bottleJobId='';renderBottleStudio();
  try{
    const imported=await new Promise((resolve,reject)=>{
      const signal=operation.controller.signal,aborted=()=>reject(bottleCancellation(tr('自动发送已取消；已开始的素材导入会继续保留。',"Automatic sending was canceled. The import will continue.")));
      if(signal.aborted){aborted();return;}
      signal.addEventListener('abort',aborted,{once:true});
      saveBottle().then(resolve,reject).finally(()=>signal.removeEventListener('abort',aborted));
    }),deadline=Date.now()+5*60*1000;
    while(true){
      assertBottleSend(operation);
      const item=await readBottleLibrary(operation.account,operation.session);assertBottleSend(operation);
      if(!item||item.id!==imported.id)throw Error(tr('素材已变化，请重新加入后发送。',"The media item changed. Add it again before sending."));
      if(item.state==='error')throw Error(runtimeMessage(item.error,tr('视频制作失败，请在素材库查看详情。',"Video processing failed. Check your library for details.")));
      if(item.state==='ready'&&!busy()){
        const result=await control('play',{mediaId:item.id,volume:Number($('volume').value),loop:$('loop').checked});
        if(!result?.id)throw Error(tr('发送未完成，请检查相框连接后重试。',"Sending failed. Check the frame connection and try again."));
        bottleJobId=result.id;bottleMessage=tr('发送任务已提交，正在等待相框确认。',"The task was submitted. Waiting for the frame to confirm.");break;
      }
      if(Date.now()>=deadline)throw Error(tr('视频仍在制作，已保存在我的素材库；完成后可再次发送。',"The video is saved in your library and is still processing. Send it again when it is ready."));
      bottleMessage=tr('视频已加入素材库，正在制作；完成后将发送到所选相框。',"The video is in your library and will be sent to the selected frame when processing finishes.");renderBottleStudio();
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
  if(!image&&!video){toast(tr('请选择 MP4、MOV、WebM 视频或 JPG、PNG、WebP 图片',"Choose an MP4, MOV, or WebM video, or a JPG, PNG, or WebP image."));$('upload-file').value='';return;}
  const limit=(image?30:90)*1024*1024;
  if(!file.size||file.size>limit){toast(tr('文件过大：图片上限 30 MB，视频上限 90 MB',"Choose an image of up to 30 MB or a video of up to 90 MB."));$('upload-file').value='';return;}
  uploadId=null;uploading=true;$('upload-file').disabled=true;$('choose-file').classList.add('disabled');renderSize();
  $('upload-state').hidden=false;$('upload-progress').hidden=true;$('upload-message').textContent=tr('正在检查素材信息…',"Checking media…");
  try{await inspectFile(file,image);}catch(error){$('upload-message').textContent=error.message;toast(error.message);finishUpload();return;}
  $('upload-progress').hidden=false;$('upload-progress').value=0;$('upload-message').textContent=tr('正在上传原文件到网站…',"Uploading the original file…");
  uploadOriginal(file,$('upload-size').value,{
    progress:event=>{if(event.lengthComputable){$('upload-progress').value=event.loaded/event.total*100;$('upload-message').textContent=tr('正在上传原文件 ',"Uploading the original: ")+Math.round(event.loaded/event.total*100)+'%';}},
    complete:async result=>{uploadId=result.id;$('upload-progress').hidden=true;$('upload-message').textContent=processingMessage();await refresh();},
    error:error=>{$('upload-message').textContent=error.message;toast(error.message);},finished:finishUpload
  });
};
function finishUpload(){uploading=false;$('upload-file').disabled=false;$('choose-file').classList.remove('disabled');$('upload-file').value='';renderSize();}
(async()=>{
  if(consoleEnglish&&Object.hasOwn(viewTitles,location.hash.slice(1))){
    $('signin').href='/signin-with-chatgpt?return_to='+encodeURIComponent('/?lang=en'+location.hash);
  }else if(location.hash==='#bottle')$('signin').href='/signin-with-chatgpt?return_to=%2F%23bottle';
  if($('cloud-root').dataset.authenticated!=='true')return;
  $('mode').textContent=tr('客户试用',"Customer trial");
  try{await enter();}catch(error){$('app').hidden=true;$('login').hidden=false;$('login-error').textContent=error.message||tr('请重新登录后进入工作台。',"Sign in again to open the console.");}
})().catch(error=>toast(error.message));
setInterval(refresh,3000);
