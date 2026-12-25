/*   Stage 1B Re-engagement queue*/
(()=>{
const API='https://x58r-xped-p4y6.n7e.xano.io/api:0Ddhs4dT';
const modal=document.getElementById('reengagementModal');
if(!modal)return;
/*   Explicit inline visibility prevents a hidden queue from painting on reload*/
modal.hidden=true;modal.style.display='none';
const visibilityObserver=new MutationObserver(()=>{modal.style.display=modal.hidden?'none':'flex';});
visibilityObserver.observe(modal,{attributes:true,attributeFilter:['hidden']});
const body=document.getElementById('reengagementRecords'),daily=document.getElementById('reDaily'),queue=document.getElementById('reengagementQueueView'),detail=document.getElementById('reengagementDetailView');
let records=[],lockMap=new Map(),request=0,lockId=0,lockOwned=false,lockTimer=null,lockSeq=0;
const justSent=new Set();
const sendConfirm=document.createElement('div');sendConfirm.className='journey-change-overlay';sendConfirm.hidden=true;
sendConfirm.innerHTML='<div class="journey-change-dialog" role="dialog" aria-modal="true" aria-labelledby="reFollowupConfirmTitle" aria-describedby="reFollowupConfirmDescription"><span class="journey-change-kicker">THE LITTLE NEST · ADS JOURNEY</span><h3 id="reFollowupConfirmTitle">Confirm Follow-up Sent</h3><p id="reFollowupConfirmDescription"></p><div class="journey-change-buttons"><button type="button" class="journey-change-cancel">Cancel</button><button type="button" class="journey-change-confirm">Confirm Sent</button></div></div>';
document.body.appendChild(sendConfirm);
let sendConfirmResolver=null,sendConfirmReturnFocus=null;
function finishSendConfirmation(approved){if(!sendConfirmResolver)return;const resolve=sendConfirmResolver;sendConfirmResolver=null;sendConfirm.hidden=true;sendConfirm.querySelector('.journey-change-cancel').hidden=false;sendConfirmReturnFocus?.focus?.();sendConfirmReturnFocus=null;resolve(approved);}
function confirmFollowupSent(parentName){
if(sendConfirmResolver)return Promise.resolve(false);
sendConfirmReturnFocus=document.activeElement;
sendConfirm.querySelector('#reFollowupConfirmTitle').textContent='Confirm Follow-up Sent';sendConfirm.querySelector('.journey-change-confirm').textContent='Confirm Sent';
sendConfirm.querySelector('#reFollowupConfirmDescription').textContent='Confirm that the follow-up message was actually sent to '+parentName+'? This will remove the parent from the action queue while the system waits for a reply.';
sendConfirm.hidden=false;sendConfirm.querySelector('.journey-change-confirm').focus();
return new Promise(resolve=>{sendConfirmResolver=resolve;});
}
function showServiceResolveDialog(title,description,confirmText='Mark Resolved',dismissOnly=false){
if(sendConfirmResolver)return Promise.resolve(false);
sendConfirmReturnFocus=document.activeElement;
sendConfirm.querySelector('#reFollowupConfirmTitle').textContent=title;
sendConfirm.querySelector('#reFollowupConfirmDescription').textContent=description;
sendConfirm.querySelector('.journey-change-confirm').textContent=confirmText;
sendConfirm.querySelector('.journey-change-cancel').hidden=dismissOnly;
sendConfirm.hidden=false;sendConfirm.querySelector('.journey-change-confirm').focus();
return new Promise(resolve=>{sendConfirmResolver=resolve;});
}
function confirmAiPost(){
if(sendConfirmResolver)return Promise.resolve(false);
sendConfirmReturnFocus=document.activeElement;
sendConfirm.querySelector('#reFollowupConfirmTitle').textContent='Send to Messenger';
sendConfirm.querySelector('#reFollowupConfirmDescription').textContent='Send this reply directly to the parent on Facebook Messenger?';
sendConfirm.querySelector('.journey-change-confirm').textContent='Send Message';
sendConfirm.hidden=false;sendConfirm.querySelector('.journey-change-confirm').focus();
return new Promise(resolve=>{sendConfirmResolver=resolve;});
}
sendConfirm.querySelector('.journey-change-cancel').addEventListener('click',()=>finishSendConfirmation(false));
sendConfirm.querySelector('.journey-change-confirm').addEventListener('click',()=>finishSendConfirmation(true));
sendConfirm.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();finishSendConfirmation(false);}});
const queueNotice=document.createElement('p');queueNotice.className='re-queue-notice';queueNotice.setAttribute('role','status');queueNotice.hidden=true;queue.querySelector('.reengagement-queue-head')?.after(queueNotice);
function showQueueNotice(message){queueNotice.textContent=message;queueNotice.hidden=!message;}
async function closeStage1BToBoard(){await releaseLock();if(typeof closeDashboardModals==='function')closeDashboardModals();else{modal.hidden=true;document.getElementById('dashboardModalBackdrop').hidden=true;}modal.classList.remove('re-detail-mode');queue.hidden=false;detail.hidden=true;}
const LOCK_RENEW_MS=60000;
const nameCache=new Map(),nameAttempted=new Set(),nameQueued=new Set(),nameQueue=[];let nameObserver=null,nameLoading=0;
function recordName(r){
const inquiry=r._ad_inquiry||r.inquiry||{};
const board=typeof boardJourneys!=='undefined'?boardJourneys.find(j=>Number(j.id)===Number(r.id)):null;
const linked=board?._ad_inquiry||{};
return String(r.resolved_name||r.parent_name||r.facebook_name||r.inquiry_name||inquiry.parent_name||inquiry.facebook_name||linked.parent_name||linked.facebook_name||nameCache.get(Number(r.id))||'').trim();
}
/*   Resolve missing names only as queue cards come into view; cache results for repeat visits*/
function resolveQueuedNames(){
while(nameLoading<3&&nameQueue.length){
const id=nameQueue.shift();nameQueued.delete(id);if(nameAttempted.has(id))continue;
nameAttempted.add(id);nameLoading++;
(async()=>{try{
const response=await fetch(API+'/ad_journey_detail?journey_id='+id,{cache:'no-store',headers:{Authorization:'Bearer '+localStorage.getItem('ads_journey_token')}});
if(!response.ok)return;
const data=await response.json().catch(()=>({})),inquiry=data.inquiry||{};
const name=String(inquiry.parent_name||inquiry.facebook_name||'').trim();
if(!name)return;
nameCache.set(id,name);
const record=records.find(r=>Number(r.id)===id);if(record)record.resolved_name=name;
const card=[...body.querySelectorAll('.reengagement-card')].find(x=>Number(x.dataset.reId)===id);
const label=card?.querySelector('.card-top > strong');if(label)label.textContent=name;
}catch(_error){}finally{nameLoading--;resolveQueuedNames();}})();
}
}
function hydrateQueueNames(){
if(nameObserver){nameObserver.disconnect();nameObserver=null;}
const unresolved=[...body.querySelectorAll('.reengagement-card')].filter(card=>{
const record=records.find(r=>Number(r.id)===Number(card.dataset.reId));
return record&&!recordName(record)&&!nameAttempted.has(Number(record.id));
});
if(!unresolved.length)return;
if(typeof IntersectionObserver==='undefined'){unresolved.slice(0,8).forEach(card=>{const id=Number(card.dataset.reId);if(!nameQueued.has(id)){nameQueued.add(id);nameQueue.push(id);}});resolveQueuedNames();return;}
nameObserver=new IntersectionObserver(entries=>{entries.forEach(entry=>{if(!entry.isIntersecting)return;nameObserver?.unobserve(entry.target);const id=Number(entry.target.dataset.reId);if(!nameAttempted.has(id)&&!nameQueued.has(id)){nameQueued.add(id);nameQueue.push(id);}});resolveQueuedNames();},{root:null,rootMargin:'160px 0px'});
unresolved.forEach(card=>nameObserver.observe(card));
}
async function lockCall(endpoint,id){const res=await fetch(API+'/'+endpoint,{method:'POST',headers:{Authorization:'Bearer '+localStorage.getItem('ads_journey_token'),'Content-Type':'application/json'},body:JSON.stringify({ad_journey_id:id})});const data=await res.json().catch(()=>({}));if(!res.ok||data.success!==true)throw Error(data.message||data.error||'Record lock unavailable');return data;}
function stopRenewal(){if(lockTimer!==null){clearInterval(lockTimer);lockTimer=null;}}
async function releaseLock(){const id=lockOwned?lockId:0;++lockSeq;stopRenewal();lockId=0;lockOwned=false;if(id)try{await lockCall('ad_journey_lock_release',id);}catch(_error){}}
function lockUI(message){const status=detail.querySelector('#reLockStatus'),send=detail.querySelector('#reSendForm button[type=submit]'),dock=detail.querySelector('[data-re-send-shortcut]'),reactivate=detail.querySelector('[data-re-reactivate]'),enroll=detail.querySelector('[data-re-enroll]');if(status)status.textContent=message;if(send)send.disabled=!lockOwned;if(dock)dock.disabled=!lockOwned;if(reactivate)reactivate.disabled=!lockOwned;if(enroll)enroll.disabled=!lockOwned;const resolve=detail.querySelector('[data-re-resolve]');if(resolve)resolve.disabled=!lockOwned||resolve.dataset.busy==='true';}
async function takeLock(id){const seq=++lockSeq;stopRenewal();lockOwned=false;lockId=0;lockUI('Checking record control…');try{await lockCall('ad_journey_lock_acquire',id);if(seq!==lockSeq||modal.hidden||!modal.classList.contains('re-detail-mode')){try{await lockCall('ad_journey_lock_release',id)}catch(_error){}return;}lockId=id;lockOwned=true;lockUI('You have control');lockTimer=setInterval(async()=>{if(document.hidden||!lockOwned)return;try{await lockCall('ad_journey_lock_acquire',id)}catch(error){if(lockId===id){lockOwned=false;stopRenewal();lockUI('Control lost — view only');}}},LOCK_RENEW_MS);}catch(error){if(seq===lockSeq)lockUI('View only — '+error.message);}}

const reEnrollStyle=document.createElement('style');reEnrollStyle.textContent='.re-stage1b-enroll-form{padding:12px 14px;background:#fffaf2;border-top:1px solid #e5d9c3;display:grid;gap:8px}.re-stage1b-enroll-form[hidden]{display:none!important}.re-stage1b-enroll-form label{font-size:9px;font-weight:800;color:#657786}.re-stage1b-enroll-form textarea{width:100%;box-sizing:border-box;border:1px solid #bacbd2;border-radius:7px;padding:9px;font:inherit;font-size:12px;resize:vertical}.re-stage1b-enroll-actions{display:flex;gap:8px;justify-content:flex-end}.re-stage1b-enroll-actions button{border:1px solid #abc4d1;background:#deebf2;color:#263747;border-radius:6px;font-size:10px;font-weight:800;padding:9px 12px;cursor:pointer}.re-stage1b-enroll-actions button[type=submit]{background:#dceee2;border-color:#9abca5}.re-stage1b-enroll-form p{margin:0;font-size:11px;color:#8c412c}.re-action-dock [data-re-enroll]{background:#dceee2;border-color:#a2c5ad;color:#26523e}';document.head.appendChild(reEnrollStyle);
const e=value=>String(value??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
const selected=()=>typeof selectedFranchiseIds!=='undefined'?[...selectedFranchiseIds]:[];
const viewerId=()=>{try{return Number(JSON.parse(localStorage.getItem('ads_journey_user')||'{}').id)||0;}catch(_){return 0;}};
const lockLabel=r=>{const lock=lockMap.get(Number(r.id));if(!lock)return '';const holder=Number(lock.locked_by_ad_user_id)||0,expires=Number(lock.lock_expires_at)||0;if(!holder||expires<=Date.now()||holder===viewerId())return '';const admin=lock._locked_by_ad_user||{};return 'In use · '+(admin.name||admin.full_name||(admin.first_name?[admin.first_name,admin.last_name].filter(Boolean).join(' '):'')||('Admin #'+holder));};
const date=stamp=>stamp?new Date(Number(stamp)).toLocaleString('en-PH',{timeZone:'Asia/Manila',month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}):'—';
const classify=r=>r.current_status==='follow_up_sent'?'awaiting':Number(r.next_action_at)<=Date.now()?'due':'scheduled';
const dormancyDeadline=r=>{const sent=Math.max(Number(r.stage1b_followup1_sent_at)||0,Number(r.stage1b_followup2_sent_at)||0);return sent?sent+86400000:Number(r.next_action_at)||0;};
const keyDate=offset=>{const d=new Date(Date.now()+28800000);d.setUTCDate(d.getUTCDate()-offset);return d.toLocaleDateString('en-US',{timeZone:'UTC',month:'short',day:'numeric'});};
function positionQueue(){if(modal.classList.contains('re-detail-mode'))return;const col=document.querySelector('.journey-column[data-stage="awaiting_outcome"]')||document.querySelector('.journey-column[data-stage="awaiting-outcome"]')||[...document.querySelectorAll('.journey-column')][3];if(!col)return;const rect=col.getBoundingClientRect();modal.style.setProperty('--re-left',Math.max(6,rect.left)+'px');modal.style.setProperty('--re-top',Math.max(6,rect.top)+'px');modal.style.setProperty('--re-width',rect.width+'px');modal.style.setProperty('--re-height',Math.min(rect.height,innerHeight-rect.top-6)+'px');}
window.addEventListener('resize',positionQueue);
async function refresh(){
const id=++request,ids=selected();
if(!ids.length){records=[];draw({due_count:0,scheduled_count:0,awaiting_reply_count:0,daily_moved_counts:{}});return;}
try{
const params=new URLSearchParams();ids.forEach(x=>params.append('franchise_ids[]',String(x)));
const response=await fetch(API+'/ad_journey_stage1b?'+params,{cache:'no-store',headers:{Authorization:'Bearer '+localStorage.getItem('ads_journey_token')}});
if(!response.ok)throw Error('Unable to load Stage 1B ('+response.status+')');
const data=await response.json();if(id!==request)return;
records=Array.isArray(data.stage1b_records)?data.stage1b_records:[];
for(const sentId of justSent){const current=records.find(item=>Number(item.id)===sentId);if(!current||classify(current)==='awaiting')justSent.delete(sentId);}
try{const lockRes=await fetch(API+'/ad_journey_lock_status?'+params,{cache:'no-store',headers:{Authorization:'Bearer '+localStorage.getItem('ads_journey_token')}});if(!lockRes.ok)throw Error('Lock status unavailable');const lockData=await lockRes.json();if(id!==request)return;lockMap=new Map((Array.isArray(lockData.journey_locks)?lockData.journey_locks:[]).map(item=>[Number(item.id),item]));}catch(_error){if(id!==request)return;lockMap=new Map();}
draw(data);
}catch(err){if(id!==request)return;if(!modal.hidden)body.innerHTML='<div class="reengagement-empty">'+e(err.message)+'</div>';}
}
function draw(data){
const due=Number(data.due_count)||0;
document.getElementById('reDue').textContent=due;
document.getElementById('reScheduled').textContent=Number(data.scheduled_count)||0;
document.getElementById('reAwaiting').textContent=Number(data.awaiting_reply_count)||0;
const counts=data.daily_moved_counts||{};
daily.innerHTML=Array.from({length:6},(_,i)=>'<div><small>'+keyDate(5-i)+'</small><strong>'+e(counts[String(i)]??0)+'</strong></div>').join('');
renderList();
}
const hasParentReply=r=>{const item=window.adsReplyAttentionByJourney?.get(Number(r.id));return Number(item?.unanswered_count)>0&&!(classify(r)==='awaiting'&&Number(item.ai_trigger_event_id)>0);};
const hasReadyFollowup=r=>{const item=window.adsReplyAttentionByJourney?.get(Number(r.id));return classify(r)!=='awaiting'&&Number(item?.unanswered_count)>0&&Number(item?.ai_trigger_event_id)>0&&String(item?.ai_processing_status)==='completed'&&!item?.ai_discarded&&Boolean(String(item?.suggested_reply||'').trim());};
function renderList(){
const priority={due:0,scheduled:1,awaiting:2};
const locationOf=r=>{const f=typeof franchises!=='undefined'?franchises.find(f=>Number(f.id)===Number(r.franchise_id)):null;return String(f?(f.location||f.name||f.branch_name):'Franchise #'+r.franchise_id).trim();};
const rows=records.filter(r=>(classify(r)!=='awaiting'&&!justSent.has(Number(r.id)))||hasParentReply(r)).sort((a,b)=>locationOf(a).localeCompare(locationOf(b),undefined,{sensitivity:'base',numeric:true})||priority[classify(a)]-priority[classify(b)]||(Number(a.next_action_at)||0)-(Number(b.next_action_at)||0));
const total=document.getElementById('reQueueTotal');if(total)total.textContent=rows.length+' '+(rows.length===1?'record':'records');
if(!rows.length){body.innerHTML='<div class="reengagement-empty">No follow-ups requiring action. Sent follow-ups remain tracked while awaiting a parent reply.</div>';return;}
let lastLocation='';
body.innerHTML=rows.map(r=>{
const franchise=typeof franchises!=='undefined'?franchises.find(f=>Number(f.id)===Number(r.franchise_id)):null;
const location=locationOf(r);
const divider=location.toLocaleLowerCase()===lastLocation.toLocaleLowerCase()?'':'<div class="location-divider">'+e(location)+'</div>';
lastLocation=location;
const lockedLabel=lockLabel(r);
const status=classify(r),needsReply=hasParentReply(r),followupReady=hasReadyFollowup(r),label=followupReady?'Follow-up Ready':needsReply?'Parent Reply Needed':status==='due'?'Due now':status==='scheduled'?'Scheduled':'Awaiting Reply';
const nextLabel=followupReady?'Review Follow-up':needsReply?'Reply to Parent':status==='awaiting'?'Dormancy deadline':'Follow Up With Parent';
return divider+'<div class="reengagement-item journey-card reengagement-card '+(status==='due'?'urgent':'')+'" data-re-id="'+e(r.id)+'" role="button" tabindex="0"><div class="card-top"><strong>'+e(recordName(r)||'Journey #'+r.id)+'</strong>'+(lockedLabel?'<span class="re-card-lock">🔒 '+e(lockedLabel)+'</span>':'')+'<span class="priority '+(status==='due'?'overdue':status==='scheduled'?'upcoming':'waiting-parent')+'">'+label+'</span></div><p>'+e(location)+' · Re-engagement</p><div class="card-next"><span>'+nextLabel+'</span><time>'+e(date(status==='awaiting'?dormancyDeadline(r):r.next_action_at))+'</time></div></div>';
}).join('');hydrateQueueNames();
}
/*   Allow global Journey Search to open an active Stage 1B record directly*/
window.openStage1BJourney=async (journeyId,options={})=>{
const id=Number(journeyId)||0;if(!id)return false;
await refresh();
const record=records.find(r=>Number(r.id)===id);
if(!record)return false;
await releaseLock();
modal.style.display='flex';modal.classList.remove('re-detail-mode');queue.hidden=false;detail.hidden=true;positionQueue();
if(typeof openDashboardModal==='function')openDashboardModal('reengagementModal');else{modal.hidden=false;document.getElementById('dashboardModalBackdrop').hidden=false;}
await showRecord(record);
if(options.fromAttention){const note=detail.querySelector('#reSendStatus');if(note)note.textContent='A parent is waiting for a reply. Review the Luna–Terra suggestion in Conversation; you can reply without reactivating the journey.';}
return true;
};
body.addEventListener('click',event=>{const btn=event.target.closest('[data-re-id]');if(!btn)return;const record=records.find(r=>String(r.id)===btn.dataset.reId);if(!record)return;showRecord(record);});
body.addEventListener('keydown',event=>{if((event.key==='Enter'||event.key===' ')&&event.target.matches('.reengagement-card')){event.preventDefault();event.target.click();}});
function historyMarkup(events){return events.slice().sort((a,b)=>Number(b.event_at||b.created_at)-Number(a.event_at||a.created_at)).map(ev=>'<div class="re-timeline-entry"><strong>'+e(ev.event_type?.replaceAll('_',' ')||'Journey update')+'</strong><p>'+e(ev.note||'')+'</p><small>'+e(typeof window.adsJourneyEventActorName==='function'?window.adsJourneyEventActorName(ev):(ev._ad_user?.name||(Number(ev.ad_user_id)>0?'Admin #'+ev.ad_user_id:'System')))+' · '+e(date(ev.event_at||ev.created_at))+'</small></div>').join('');}
async function refreshHistoryAfterSend(id,auth,oldEventCount){
const res=await fetch(API+'/ad_journey_detail?journey_id='+id,{headers:auth,cache:'no-store'});
if(!res.ok)throw Error('Unable to reload history');
const data=await res.json().catch(()=>({})),events=Array.isArray(data.ad_journey_events)?data.ad_journey_events:null;
if(!events)throw Error('Journey events missing from history response');
if(Number(detail.dataset.journeyId)!==id)return false;
const target=detail.querySelector('#reHistory');
if(target)target.innerHTML=historyMarkup(events)||'<div class="reengagement-empty">No journey history.</div>';
const journey=data.journey||{};
if(journey.current_status==='follow_up_sent'){
const strips=detail.querySelectorAll('.re-status-strip span');
if(strips[1])strips[1].innerHTML='<small>CURRENT STATUS</small>Awaiting Parent Reply';
if(strips[2])strips[2].innerHTML='<small>NEXT STEP</small>Wait for Parent · Dormancy';
const title=detail.querySelector('.re-action-card h3'),description=detail.querySelector('.re-action-card > p');
if(title)title.textContent='Waiting for Parent Reply';
if(description)description.textContent='Follow-up sent. Dormancy deadline '+date(dormancyDeadline(journey));
const dock=detail.querySelector('[data-re-send-shortcut]');
if(dock){dock.disabled=true;dock.hidden=true;}
}
return events.length>oldEventCount;
}
/*   Shared reply attention stays visible while Stage 1B manages follow-ups. */
let updateOpenStage1BAi=null,updateOpenStage1BPost=null;
setInterval(()=>{if(!modal.hidden&&!detail.hidden)updateOpenStage1BPost?.();},1000);
window.addEventListener('ads-reply-attention-changed',()=>{if(!modal.hidden&&!detail.hidden)updateOpenStage1BAi?.();});
const reAiStyle=document.createElement('style');
reAiStyle.textContent='.re-ai-draft{max-width:92%;margin:12px 10px 16px auto;padding:14px 15px;background:#ecf5ef;border:2px solid #82b59c;border-radius:13px;color:#254d3d;box-sizing:border-box;font-size:12px;line-height:1.6}.re-ai-draft strong{display:block;font-size:11px;padding-bottom:8px;margin-bottom:9px;border-bottom:1px solid #c7dcd0}.re-ai-draft p{margin:0 0 9px;white-space:pre-wrap}.re-ai-draft textarea{box-sizing:border-box;width:100%;min-height:110px;padding:9px;border:1px solid #91b6a1;border-radius:7px;font:inherit;resize:vertical}.re-ai-actions{display:flex;justify-content:flex-end;gap:7px;margin-top:9px}.re-ai-actions button{background:#fff;border:1px solid #a7c8b5;border-radius:7px;padding:7px 12px;font-weight:700;color:#275443;cursor:pointer}.re-ai-actions button[data-re-ai-action=post],.re-ai-actions button[data-re-ai-action=confirm]{background:#168354;border-color:#168354;color:white}.re-ai-actions button[data-re-ai-action=delete]{border-color:#d9a1a1;color:#a34545}.re-ai-actions button:disabled{opacity:.5;cursor:default}.re-ai-notice{font-size:11px;color:#476757;margin-top:6px}';
reAiStyle.textContent+='.re-ai-draft .re-ai-bird{width:82px;height:89px;margin:0 auto 6px}.re-ai-draft .re-ai-bird .journey-ai-bird{width:76px;height:76px}.re-ai-draft .re-ai-bird .journey-ai-bird-shadow{left:20px;bottom:4px;width:42px;height:8px}';
reAiStyle.textContent+='.reengagement-modal.re-detail-mode .re-journey-content{grid-template-columns:minmax(320px,.96fr) minmax(450px,1.46fr)!important}.re-parent-form-bar{display:flex;align-items:center;gap:8px;padding:9px 10px;background:#fcfaf6;border:1px solid #d8e2d9;border-radius:8px}.re-parent-form-bar strong{font-size:10px;margin-right:auto;color:#35604e}.re-parent-form-bar select{padding:6px;border:1px solid #b9ccbf;border-radius:6px;font-size:11px}.re-parent-form-bar button{padding:7px 10px;border:1px solid #9cbda5;background:#e2f1e7;border-radius:7px;color:#2b5b45;font-size:10px;font-weight:800;cursor:pointer}.re-parent-form-bar button:disabled{opacity:.55}';
reAiStyle.textContent+='.re-parent-form-bar #reParentFormTypeLabel{padding:6px 9px;border:1px solid #bfd0c5;border-radius:7px;background:#edf5ef;color:#315846;font-size:11px;font-weight:800}';
document.head.appendChild(reAiStyle);
async function showRecord(record){
await releaseLock();
const id=Number(record.id),token=localStorage.getItem('ads_journey_token'),auth={Authorization:'Bearer '+token};
queue.hidden=true;detail.hidden=false;modal.classList.add('re-detail-mode');
detail.innerHTML='<div class="reengagement-empty">Loading Parent Journey…</div>';
try{
const response=await fetch(API+'/ad_journey_detail?journey_id='+id,{headers:auth});
const data=await response.json().catch(()=>({}));
if(!response.ok)throw Error(data.message||'Unable to load journey');
const inquiry=data.inquiry||{},journey=data.journey||record;record=journey;
let messageRoute='sales';if(String(inquiry.facebook_sender_id||'').trim()){messageRoute='unknown';try{const routeResponse=await fetch(API+'/ad_messenger_route_get?ad_inquiry_id='+encodeURIComponent(inquiry.id||journey.ad_inquiry_id),{headers:auth,cache:'no-store'});const routeData=await routeResponse.json();if(routeResponse.ok&&!routeData.needs_classification)messageRoute=String(routeData.message_route||'unknown');}catch(_error){}}
const isService=messageRoute==='service';
const name=inquiry.facebook_name||inquiry.parent_name||'Journey #'+id,location=typeof franchises!=='undefined'?(franchises.find(f=>Number(f.id)===Number(record.franchise_id))||{}):{};
const branch=location.location||location.name||location.branch_name||'Franchise #'+record.franchise_id;
const events=Array.isArray(data.ad_journey_events)?data.ad_journey_events:[];
const history=historyMarkup(events);
detail.innerHTML='<div class="re-journey-header"><div><small>PARENT JOURNEY</small><h2>'+e(name)+'</h2><p>'+e(branch)+' · Facebook: '+e(name)+'</p></div><div class="re-header-controls"><span id="reLockStatus" class="re-header-lock" role="status">Checking control…</span><button class="secondary-button" type="button" data-re-resolve hidden disabled>Mark Resolved</button><button class="secondary-button" type="button" data-re-back>← Back</button></div></div><div class="re-journey-content"><section class="re-journey-actions"><div class="re-status-strip"><span><small>JOURNEY STAGE</small>Re-engagement</span><span><small>CURRENT STATUS</small>'+e(classify(record)==='due'?'Follow-up Due':classify(record)==='awaiting'?'Awaiting Parent Reply':'Scheduled')+'</span><span><small>NEXT STEP</small>'+e(classify(record)==='awaiting'?'Wait for Parent · Dormancy':'Message Parent')+'</span></div><div class="re-action-card"><small>NEXT STEP</small><h3>Follow-up with Parent</h3><p>'+e(classify(record)==='scheduled'?'Follow-up scheduled for '+date(record.next_action_at):classify(record)==='awaiting'?'Follow-up sent. Dormancy deadline '+date(dormancyDeadline(record)):'Follow-up due '+date(record.next_action_at))+'</p><label class="re-followup-label" for="reFollowupNote">MESSAGE SENT / FOLLOW-UP NOTES</label><textarea id="reFollowupNote" class="re-followup-note" placeholder="Enter the follow-up message sent to the parent…" required></textarea><p id="reSendStatus" class="re-send-status" role="status"></p></div><form id="reEnrollForm" class="re-stage1b-enroll-form" hidden><label for="reEnrollNote">ENROLLMENT NOTE</label><textarea id="reEnrollNote" rows="2" placeholder="Optional enrollment details"></textarea><div class="re-stage1b-enroll-actions"><button type="button" data-re-enroll-cancel>Back</button><button type="submit">Confirm Enrolled</button></div><p id="reEnrollStatus" role="status"></p></form><div class="re-parent-form-bar"><strong>Parent Form Link</strong><span id="reParentFormTypeLabel">Checking branch…</span><button type="button" id="reParentFormLink">Create Link</button></div><div class="re-action-dock"><button type="button" data-re-reactivate disabled>Reactivate</button><button type="button" data-re-send-shortcut>Sent To Parent</button><button type="button" data-re-enroll disabled>Enroll</button></div></section><section class="re-journey-middle"><div class="re-view-tabs"><button class="selected" type="button" data-re-view="conversation">Conversation</button><button type="button" data-re-view="history">History</button></div><div class="re-view-body" id="reConversation"><div class="reengagement-empty">Loading conversation…</div></div><div class="re-view-body" id="reHistory" hidden>'+ (history||'<div class="reengagement-empty">No journey history.</div>')+'</div><form id="reSendForm" class="re-send-form"><label for="reMessageText">REPLY TO PARENT</label><textarea id="reMessageText" placeholder="Write your reply…" required></textarea><button type="submit">Send Message to Parent</button></form></section></div>';
const back=detail.querySelector('[data-re-back]'),send=detail.querySelector('#reSendForm');
const resolve=detail.querySelector('[data-re-resolve]');resolve.hidden=!isService||journey.is_dormant===true||journey.is_closed===true||journey.enrolled===true;resolve.style.display=resolve.hidden?'none':'';if(isService){detail.querySelector('.re-parent-form-bar').style.display='none';detail.querySelector('[data-re-enroll]').style.display='none';detail.querySelector('.re-journey-header small').textContent='SERVICE CONVERSATION';}
resolve.addEventListener('click',async()=>{if(resolve.hidden||resolve.disabled||!lockOwned||lockId!==id)return;if(!await showServiceResolveDialog('Mark Service Resolved','This conversation will leave the active queue without another follow-up.'))return;if(modal.hidden||detail.hidden||Number(detail.dataset.journeyId)!==id||!resolve.isConnected||resolve.hidden||resolve.disabled||!lockOwned||lockId!==id)return;resolve.dataset.busy='true';resolve.disabled=true;try{const response=await fetch(API+'/ad_journey_service_resolve',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({journey_id:id})});const result=await response.json().catch(()=>({}));if(!response.ok||result.success!==true)throw Error(result.message||result.error||'Unable to resolve conversation.');if(typeof usageEvent==='function')usageEvent('service_resolved',{module:'reengagement',action:'resolve',journey_id:id,franchise_id:journey.franchise_id||0,message_route:'service',stage:journey.current_stage});records=records.filter(row=>Number(row.id)!==id);await closeStage1BToBoard();window.dispatchEvent(new Event('ads-reply-attention-refresh-request'));if(typeof loadBoard==='function')await loadBoard();}catch(error){await showServiceResolveDialog('Unable to resolve conversation',error.message||'Please try again.','Close',true);}finally{delete resolve.dataset.busy;resolve.disabled=!lockOwned;}});
send.querySelector('[type=submit]').textContent='Copy';send.querySelector('[type=submit]').disabled=true;
let latestParentAt=0,followupRecorded=classify(journey)==='awaiting'||Number(journey.stage1b_followup1_sent_at)>0||Number(journey.stage1b_followup2_sent_at)>0,manualSending=false;
const canPost=()=>{const now=Date.now();return !followupRecorded&&/^\d+$/.test(String(inquiry.facebook_sender_id||'').trim())&&latestParentAt>0&&latestParentAt<=now&&now<latestParentAt+86400000;};
function refreshPost(){if(Number(detail.dataset.journeyId)!==id||!send.isConnected)return;const allowed=canPost();detail.querySelectorAll('[data-re-ai-action="post"]').forEach(button=>{button.hidden=!allowed;button.style.display=allowed?'':'none';});const btn=send.querySelector('[type=submit]');if(btn){btn.textContent=allowed?'Post':'Copy';btn.disabled=manualSending||!lockOwned||lockId!==id;}send.hidden=followupRecorded;send.style.display=followupRecorded?'none':'';}
updateOpenStage1BPost=refreshPost;
if(classify(record)==='awaiting')detail.querySelector('[data-re-send-shortcut]').hidden=true;
/*   The private form link is prepared as a draft in the Conversation composer. */
const reFormButton=detail.querySelector('#reParentFormLink');
const reFormKind=location.parent_visit_type==='free_trial'?'trial':location.parent_visit_type==='visit'?'visit':'';
const reFormLabel=detail.querySelector('#reParentFormTypeLabel');reFormLabel.textContent=reFormKind==='trial'?'Free Trial':reFormKind==='visit'?'Visit':'Branch setting unavailable';reFormButton.disabled=!reFormKind;
reFormButton.addEventListener('click',async()=>{
const status=detail.querySelector('#reSendStatus'),draft=detail.querySelector('#reMessageText');
const formType=reFormKind;
const inquiryId=Number(journey.ad_inquiry_id||record.ad_inquiry_id);
if(!formType){status.textContent='The branch form type could not be verified. Check franchise.parent_visit_type.';return;}
if(!lockOwned||lockId!==id){status.textContent='Take Control before preparing a parent form.';return;}
if(!inquiryId){status.textContent='This journey has no linked inquiry.';return;}
if(draft.value.trim()&&!window.confirm('Replace the current unsent message with the parent form link?'))return;
reFormButton.disabled=true;status.textContent='Preparing private parent form…';
try{
const response=await fetch(API+'/ad_parent_form_link',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({ad_inquiry_id:inquiryId,ad_journey_id:id,schedule_type:formType})});
const data=await response.json().catch(()=>({})),ticket=String(data.token||'');
if(!response.ok||data.success!==true||!/^[A-Za-z0-9_-]{24,160}$/.test(ticket))throw Error('Unable to prepare a private form link.');
const url=new URL('https://forms.thelittle-nest.com/');url.searchParams.set('t',ticket);
const kind=formType==='trial'?'free trial':'visit';
draft.value='Hi po! 😊 As discussed, kindly fill out po this short form para makuha namin ang details ni little one for the upcoming '+kind+':\n\n'+url.href+'\n\nSalamat po! ❤️';
status.textContent='Form link ready in the Conversation reply box. Review before sending.';draft.focus();
}catch(error){status.textContent=String(error.message||'Could not create the form link.');}
finally{reFormButton.disabled=false;}
});
detail.dataset.journeyId=String(id);refreshPost();
const aiConversation=detail.querySelector('#reConversation');
let aiState={turnId:0,text:'',editing:false,posting:false,busy:false,notice:''};
const hiddenAiTurns=new Set();
const sentAiKeys=new Set();
let latestOutgoingAt=0;
const currentAiAttention=()=>window.adsReplyAttentionByJourney?.get(id)||null;
/*   Preserve the secure parent form link from the referenced AI turn when recording a follow-up.*/
function aiParentFormUrl(item){
const raw=String(item?.ai_turn_data?.parent_form_url||item?.parent_form_url||item?._ai_conversation_turn?.parent_form_url||'').trim();
if(!raw)return '';
try{const url=new URL(raw);return url.protocol==='https:'&&url.hostname==='forms.thelittle-nest.com'&&url.searchParams.has('t')?raw:'';}catch(_){return '';}
}
function aiMessageForSending(text,item){const message=String(text||'').trim(),url=aiParentFormUrl(item);return url&&!message.includes(url)?message+'\n\n'+url:message;}
/*   Stage 1B follow-up drafts are proactive outreach, not unanswered parent messages.*/
const isStage1bFollowupAttention=item=>Number(item?.ai_trigger_event_id)>0;
function aiIsCurrent(item){return item&&!(followupRecorded&&isStage1bFollowupAttention(item))&&Number(item.unanswered_count)>0&&!item.ai_discarded&&Number(item.ai_turn_id)>0&&(isStage1bFollowupAttention(item)||Number(item.ai_trigger_message_id)===Number(item.last_parent_message_id))&&item.ai_processing_status==='completed'&&String(item.suggested_reply||'').trim()&&!hiddenAiTurns.has(Number(item.ai_turn_id));}
function showAiDraft(){
if(!aiConversation.isConnected||Number(detail.dataset.journeyId)!==id)return;
aiConversation.querySelector('.re-ai-draft')?.remove();
if(messageRoute!=='sales')return;
const item=currentAiAttention();if(!item||(followupRecorded&&isStage1bFollowupAttention(item))||Number(item.unanswered_count)<1||sentAiKeys.has(Number(item.ai_turn_id)+':'+Number(item.last_parent_message_id))||(!isStage1bFollowupAttention(item)&&Number(item.last_parent_at)>0&&latestOutgoingAt>=Number(item.last_parent_at)))return;
const active=aiIsCurrent(item),turnId=Number(item.ai_turn_id)||0;
if(active&&aiState.turnId!==turnId)aiState={turnId,text:String(item.suggested_reply).trim(),editing:false,posting:false,busy:false,notice:''};
const bubble=document.createElement('div');bubble.className='re-ai-draft';
if(!active&&!item.ai_discarded&&['pending','processing'].includes(String(item.ai_processing_status||'pending'))){const bird=document.querySelector('.journey-ai-busy-overlay .journey-ai-bird-stage')?.cloneNode(true);if(bird){bird.classList.add('re-ai-bird');bubble.appendChild(bird);}}
const title=document.createElement('strong');title.textContent=active?'✦ Luna–Terra Suggested Reply · NOT SENT':item.ai_discarded?'AI suggestion deleted · Parent still needs a reply':'Luna–Terra · Preparing updated suggestion…';bubble.appendChild(title);
if(active){
if(aiState.editing){const edit=document.createElement('textarea');edit.className='re-ai-editor';edit.value=aiState.text;bubble.appendChild(edit);}
else{const text=document.createElement('p');text.textContent=aiState.text;bubble.appendChild(text);}
const formUrl=aiParentFormUrl(item);
if(formUrl&&!aiState.text.includes(formUrl)){const form=document.createElement('div');form.className='re-ai-form-link';form.style.overflowWrap='anywhere';const link=document.createElement('a');link.href=formUrl;link.textContent=formUrl;link.target='_blank';link.rel='noopener noreferrer';form.appendChild(link);bubble.appendChild(form);}
const actions=document.createElement('div');actions.className='re-ai-actions';
const labels=[['edit',aiState.editing?'Done Editing':'Edit'],['delete','Delete'],['copy','Copy'],['post','Post']];
labels.forEach(([key,label])=>{const control=document.createElement('button');control.type='button';control.dataset.reAiAction=key;control.textContent=label;control.disabled=aiState.busy||!lockOwned||lockId!==id;control.hidden=key==='post'&&!canPost();if(control.hidden)control.style.display='none';actions.appendChild(control);});
bubble.appendChild(actions);
}
if(aiState.notice){const notice=document.createElement('div');notice.className='re-ai-notice';notice.textContent=aiState.notice;bubble.appendChild(notice);}
aiConversation.appendChild(bubble);
}
let observedParentMessageId=Number(currentAiAttention()?.last_parent_message_id)||0;
updateOpenStage1BAi=()=>{const nextId=Number(currentAiAttention()?.last_parent_message_id)||0;if(nextId&&nextId!==observedParentMessageId){observedParentMessageId=nextId;void loadConversation();}else showAiDraft();};
aiConversation.addEventListener('input',event=>{if(event.target.matches('.re-ai-editor'))aiState.text=event.target.value;});
aiConversation.addEventListener('click',async event=>{
const control=event.target.closest('button[data-re-ai-action]');if(!control)return;
const action=control.dataset.reAiAction,item=currentAiAttention(),turnId=Number(item?.ai_turn_id)||0;
if(!aiIsCurrent(item)||aiState.turnId!==turnId||aiState.busy)return;
if(!lockOwned||lockId!==id){aiState.notice='Take Control before changing this suggestion.';showAiDraft();return;}
if(action==='edit'){aiState.editing=!aiState.editing;aiState.notice='';showAiDraft();return;}
if(action==='delete'&&!window.confirm('Delete this AI suggestion? The parent will still need a reply.'))return;
aiState.busy=true;showAiDraft();
try{
if(action==='delete'){
const res=await fetch('https://x58r-xped-p4y6.n7e.xano.io/api:KLjFk2LI/ai_reply_discard',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({ad_journey_id:id,ai_turn_id:turnId})});
const data=await res.json().catch(()=>({}));
if(!res.ok||data.ai_discarded!==true)throw Error(data.message||data.error||'Could not delete suggestion.');
hiddenAiTurns.add(turnId);aiState={turnId:0,text:'',editing:false,posting:false,busy:false,notice:''};window.dispatchEvent(new Event('ads-reply-attention-refresh-request'));showAiDraft();return;
}
if(action==='copy'||action==='post'){
const message=aiMessageForSending(aiState.text,item);if(!message)throw Error('Write a reply before sending.');
if(action==='post'&&!canPost()){aiState.busy=false;showAiDraft();refreshPost();return;}
if(action==='post'&&!await confirmAiPost()){aiState.busy=false;showAiDraft();return;}
if(action==='post'&&!canPost()){aiState.busy=false;showAiDraft();refreshPost();return;}
if(action==='copy'){
try{if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable.');await navigator.clipboard.writeText(message);}
catch(error){aiState.busy=false;aiState.notice='Clipboard unavailable. Nothing was recorded.';showAiDraft();return;}
}
const verification=await fetch(API+'/ai_reply_attention',{cache:'no-store',headers:auth});
if(!verification.ok)throw Error('Could not verify the latest parent message.');
const list=await verification.json(),latest=(Array.isArray(list.replies)?list.replies:[]).find(x=>Number(x.ad_journey_id)===id);
if(!aiIsCurrent(latest)||Number(latest.ai_turn_id)!==turnId||Number(latest.last_parent_message_id)!==Number(item.last_parent_message_id)||aiParentFormUrl(latest)!==aiParentFormUrl(item))throw Error('The parent conversation or form link changed. Review the updated suggestion.');
const endpoint=action==='copy'?'ad_reply_record_sent':'ad_messenger_send';
const payload=action==='copy'?{ad_journey_id:id,ad_inquiry_id:Number(journey.ad_inquiry_id||record.ad_inquiry_id),response_text:message,question_id:0,language:'english',reply_source:'admin_composed',ai_turn_id:turnId}:{journey_id:id,message_text:message};
const response=await fetch(API+'/'+endpoint,{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify(payload)});
const data=await response.json().catch(()=>({})),saved=action==='copy'?data.message:data.outgoing_message;
if(!response.ok||data.success===false||!saved?.id||(action==='post'&&!String(saved.message_id||'').trim()))throw Error(typeof data.message==='string'?data.message:(data.error?.message||data.error||'Outgoing message was not confirmed.'));
if(isStage1bFollowupAttention(item)){followupRecorded=true;refreshPost();await refreshHistoryAfterSend(id,auth,events.length).catch(()=>false);}
hiddenAiTurns.add(turnId);sentAiKeys.add(turnId+':'+Number(item.last_parent_message_id));aiState={turnId:0,text:'',editing:false,posting:false,busy:false,notice:''};
window.dispatchEvent(new Event('ads-reply-attention-refresh-request'));await loadConversation();await refresh();if(typeof loadBoard==='function')loadBoard();return;
}
}catch(error){aiState.busy=false;aiState.notice=action==='post'?'Send not confirmed. Check Messenger before retrying. '+String(error.message||''):action==='copy'?'Message may be copied but not recorded: '+String(error.message||''):String(error.message||'Unable to complete action');showAiDraft();}
});
await takeLock(id);
detail.querySelector('[data-re-enroll]').addEventListener('click',()=>{if(!lockOwned||lockId!==id)return;const form=detail.querySelector('#reEnrollForm');form.hidden=false;detail.querySelector('#reEnrollStatus').textContent='';form.querySelector('textarea')?.focus();});
detail.querySelector('[data-re-enroll-cancel]').addEventListener('click',()=>{const form=detail.querySelector('#reEnrollForm');form.hidden=true;form.reset();detail.querySelector('#reEnrollStatus').textContent='';});
detail.querySelector('#reEnrollForm').addEventListener('submit',async ev=>{
ev.preventDefault();const form=ev.currentTarget,status=detail.querySelector('#reEnrollStatus'),submit=form.querySelector('[type=submit]'),enroll=detail.querySelector('[data-re-enroll]'),reactivate=detail.querySelector('[data-re-reactivate]'),sent=detail.querySelector('[data-re-send-shortcut]');
if(!lockOwned||lockId!==id){status.textContent='Take control before confirming enrollment.';return;}
if(!window.confirm('Confirm '+name+' has enrolled and move this journey to Stage 5?'))return;
const note=form.querySelector('textarea').value.trim()||'Enrollment reported from Stage 1B re-engagement.';
submit.disabled=true;enroll.disabled=true;if(reactivate)reactivate.disabled=true;if(sent)sent.disabled=true;status.textContent='Recording enrollment…';let reactivated=false;
try{
const res=await fetch(API+'/ad_journey_reactivate_closed',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({journey_id:id,note:'Parent enrolled while in Stage 1B; returning to active conversation for enrollment.'})});
const first=await res.json().catch(()=>({}));
if(!res.ok||first.error||first.code||String(first.ad_journey?.current_stage)!=='inquiry')throw Error(first.message||first.error||'Could not prepare this journey for enrollment.');
reactivated=true;
const enrolledRes=await fetch(API+'/ad_journey_enrolled_stage1',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({journey_id:id,note})});
const enrolledData=await enrolledRes.json().catch(()=>({}));
if(!enrolledRes.ok||enrolledData.error||enrolledData.code||enrolledData.success===false)throw Error(enrolledData.message||enrolledData.error||'Enrollment could not be recorded.');
status.textContent='Enrollment recorded in Stage 5.';
await releaseLock();
if(typeof closeDashboardModals==='function')closeDashboardModals();else{modal.hidden=true;document.getElementById('dashboardModalBackdrop').hidden=true;}
modal.classList.remove('re-detail-mode');queue.hidden=false;detail.hidden=true;
if(typeof loadBoard==='function')await loadBoard();await refresh();
}catch(error){status.textContent=(reactivated?'Journey moved to Stage 1, but enrollment was not recorded. Open Stage 1 and use Enroll. ':'')+(error.message||'Unable to enroll.');if(reactivated){await releaseLock();if(typeof loadBoard==='function')await loadBoard();await refresh();}else{submit.disabled=!lockOwned;enroll.disabled=!lockOwned;if(reactivate)reactivate.disabled=!lockOwned;if(sent)sent.disabled=!lockOwned;}}
});
detail.querySelector('[data-re-reactivate]').addEventListener('click',async()=>{
const btn=detail.querySelector('[data-re-reactivate]'),sent=detail.querySelector('[data-re-send-shortcut]'),status=detail.querySelector('#reSendStatus');
if(!lockOwned||lockId!==id){status.textContent='Take Control before reactivating this journey.';return;}
if(!window.confirm('Reactivate '+name+' and move this journey to Stage 1 — Inquiry?'))return;
btn.disabled=true;if(sent)sent.disabled=true;btn.textContent='Reactivating…';status.textContent='Moving journey to Stage 1…';
try{
const res=await fetch(API+'/ad_journey_reactivate_closed',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({journey_id:id,note:'Reactivated from Stage 1B to Stage 1 — Inquiry.'})});
const result=await res.json().catch(()=>({}));
if(!res.ok||result.error||result.code||!result.ad_journey)throw Error(result.message||result.error||'Unable to reactivate the journey.');
if(String(result.ad_journey.current_stage)!=='inquiry')throw Error('Xano did not return Stage 1. Check the reactivation endpoint before trying again.');
await releaseLock();
if(typeof closeDashboardModals==='function')closeDashboardModals();else{modal.hidden=true;document.getElementById('dashboardModalBackdrop').hidden=true;}
modal.classList.remove('re-detail-mode');queue.hidden=false;detail.hidden=true;
if(typeof loadBoard==='function')await loadBoard();
await refresh();
const card=document.querySelector('.journey-column[data-stage="inquiry"] .journey-card[data-journey-id="'+CSS.escape(String(id))+'"]');
if(card){card.click();return;}
alert('Journey reactivated to Stage 1, but its card is not visible on the board yet. Please refresh Ads Journey.');
}catch(error){status.textContent=error.message||'Unable to reactivate this journey.';btn.disabled=!lockOwned;btn.textContent='Reactivate';if(sent)sent.disabled=!lockOwned;}
});
detail.querySelector('[data-re-send-shortcut]').addEventListener('click',async()=>{
const note=detail.querySelector('#reFollowupNote').value.trim(),status=detail.querySelector('#reSendStatus'),btn=detail.querySelector('[data-re-send-shortcut]');
if(!note){status.textContent='Enter the message or follow-up notes first.';detail.querySelector('#reFollowupNote').focus();return;}
if(!lockOwned||lockId!==id){status.textContent='Record is locked — you cannot confirm this follow-up.';return;}
if(!await confirmFollowupSent(name))return;
btn.disabled=true;status.textContent='Recording confirmed follow-up…';
try{
const res=await fetch(API+'/ad_journey_stage1b_followup_sent',{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify({journey_id:id,note})});
const result=await res.json().catch(()=>({}));if(!res.ok||result.success===false||result.error||result.code)throw Error(result.message||result.error||'Unable to record the follow-up.');
status.textContent='Follow-up recorded as sent.';detail.querySelector('#reFollowupNote').value='';
justSent.add(id);records=records.map(row=>Number(row.id)===id?{...row,current_status:'follow_up_sent'}:row);
let historyWarning='';
try{const logged=await refreshHistoryAfterSend(id,auth,events.length);if(!logged)historyWarning='Follow-up saved, but the new History event could not be confirmed. Check Xano event logging.';}
catch(_error){historyWarning='Follow-up saved. History could not be reloaded; you can check it through Journey Search.';}
await closeStage1BToBoard();if(typeof loadBoard==='function')await loadBoard();
}catch(error){status.textContent=error.message;}finally{btn.disabled=!lockOwned;}
});
back.addEventListener('click',closeStage1BToBoard);
detail.querySelectorAll('[data-re-view]').forEach(tab=>tab.addEventListener('click',()=>{detail.querySelectorAll('[data-re-view]').forEach(t=>t.classList.toggle('selected',t===tab));detail.querySelector('#reConversation').hidden=tab.dataset.reView!=='conversation';detail.querySelector('#reHistory').hidden=tab.dataset.reView!=='history';}));
async function loadConversation(){
const target=detail.querySelector('#reConversation'),inquiryId=Number(journey.ad_inquiry_id||record.ad_inquiry_id);
if(!inquiryId){target.innerHTML='<div class="reengagement-empty">No inquiry linked.</div>';return;}
try{const res=await fetch(API+'/ad_messenger_conversation?ad_inquiry_id='+inquiryId,{headers:auth});if(!res.ok)throw Error('Conversation unavailable');
const json=await res.json(),raw=Array.isArray(json.messages)?json.messages:(json.messages?.items||json.messages?.records||[]);
latestParentAt=raw.filter(m=>m.direction==='inbound'||m.direction==='incoming').reduce((max,m)=>Math.max(max,Number(m.message_timestamp)||0),0);refreshPost();
latestOutgoingAt=raw.filter(m=>m.direction==='outbound'||m.direction==='outgoing').reduce((max,m)=>Math.max(max,Number(m.message_timestamp||m.created_at)||0),0);
target.innerHTML=raw.length?raw.slice().sort((a,b)=>Number(a.message_timestamp||a.created_at)-Number(b.message_timestamp||b.created_at)).map(m=>'<div class="re-message '+(m.direction==='outbound'||m.direction==='outgoing'?'outgoing':'incoming')+'"><div>'+e(m.message_text||'')+'<small>'+e(date(m.message_timestamp||m.created_at))+'</small></div></div>').join(''):'<div class="reengagement-empty">No Messenger messages recorded for this inquiry yet.</div>';showAiDraft();target.scrollTop=target.scrollHeight;
}catch(error){latestParentAt=0;refreshPost();target.innerHTML='<div class="reengagement-empty">'+e(error.message)+'</div>';}
}
await loadConversation();
send.addEventListener('submit',async ev=>{
ev.preventDefault();const text=detail.querySelector('#reMessageText').value.trim(),status=detail.querySelector('#reSendStatus');
if(!text||manualSending||followupRecorded)return;
if(!lockOwned||lockId!==id){status.textContent='Record is locked — you cannot send.';return;}
const action=canPost()?'post':'copy';
if(action==='post'&&!window.confirm('Send this message to the parent on Messenger?'))return;
if(action==='post'&&!canPost()){refreshPost();return;}
const inquiryId=Number(journey.ad_inquiry_id||record.ad_inquiry_id);
manualSending=true;refreshPost();status.textContent=action==='post'?'Sending message…':'Copying message…';
try{
if(action==='copy'){if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable.');await navigator.clipboard.writeText(text);}
const endpoint=action==='post'?'ad_messenger_send':'ad_reply_record_sent';
const payload=action==='post'?{journey_id:id,message_text:text}:{ad_journey_id:id,ad_inquiry_id:inquiryId,response_text:text,question_id:0,language:'english',reply_source:'admin_composed'};
const res=await fetch(API+'/'+endpoint,{method:'POST',headers:{...auth,'Content-Type':'application/json'},body:JSON.stringify(payload)});
const result=await res.json().catch(()=>({})),saved=action==='post'?result.outgoing_message:result.message;
if(!res.ok||result.success===false||!saved?.id||(action==='post'&&!String(saved.message_id||'').trim()))throw Error(typeof result.message==='string'?result.message:(result.error?.message||result.error||'Message could not be recorded.'));
followupRecorded=true;refreshPost();status.textContent=action==='post'?'Message sent.':'Message copied and recorded.';send.reset();
await refreshHistoryAfterSend(id,auth,events.length).catch(()=>false);await loadConversation();await refresh();if(typeof loadBoard==='function')loadBoard();
}catch(error){status.textContent=action==='copy'?'Check clipboard and message recording: '+(error.message||'Could not copy.'):'Send not confirmed. Check Messenger before retrying. '+(error.message||'');}finally{manualSending=false;refreshPost();}
});
}catch(error){detail.innerHTML='<div class="reengagement-empty">'+e(error.message)+'</div><button type="button" id="reBackFallback">← Back</button>';detail.querySelector('#reBackFallback').addEventListener('click',closeStage1BToBoard);}
}
document.addEventListener('click',event=>{if(event.target.closest('#franchiseCheckboxList')||event.target.closest('#selectAllFranchises')||event.target.closest('#clearAllFranchises'))setTimeout(refresh,450);});
/*   Clear this queue when the normal Parent Journey workspace opens*/
function dismissForOtherJourney(){
if(modal.hidden)return;
releaseLock();
modal.hidden=true;modal.style.display='none';modal.classList.remove('re-detail-mode');queue.hidden=false;detail.hidden=true;
document.getElementById('dashboardModalBackdrop').hidden=true;
}
const normalJourneyPanel=document.getElementById('journeyPanel');
if(normalJourneyPanel){
const observer=new MutationObserver(()=>{if(normalJourneyPanel.classList.contains('open'))dismissForOtherJourney();});
observer.observe(normalJourneyPanel,{attributes:true,attributeFilter:['class']});
}
document.addEventListener('click',event=>{
if(event.target.closest('.journey-card[data-journey-id]')&&!event.target.closest('#reengagementModal'))dismissForOtherJourney();
},true);
document.querySelector('#reengagementModal .modal-close')?.addEventListener('click',()=>releaseLock());
document.addEventListener('visibilitychange',()=>{if(document.hidden){++lockSeq;stopRenewal();lockOwned=false;lockId=0;if(!detail.hidden)lockUI('Control must be checked when you return');}else if(!modal.hidden&&!detail.hidden){const id=Number(detail.dataset.journeyId);if(id)takeLock(id);}});
window.addEventListener('journey-sync-refresh',refresh);
/*   The dashboard restores its franchise selection asynchronously. Load the count once it is ready, without opening the queue. */
let countSelectionKey='';
function refreshCountForSelection(){
  const ids=selected().map(Number).sort((a,b)=>a-b),key=ids.join(',');
  if(!key||key===countSelectionKey)return;
  countSelectionKey=key;refresh();
}
refreshCountForSelection();
const countReadyPoll=setInterval(refreshCountForSelection,1000);
window.addEventListener('pageshow',refreshCountForSelection);
})();

