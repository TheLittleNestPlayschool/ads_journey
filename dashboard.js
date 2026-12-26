const API_BASE_URL='https://x58r-xped-p4y6.n7e.xano.io/api:0Ddhs4dT';
const ME_ENDPOINT='/ad_journey_me';
const FRANCHISE_ENDPOINT='/ad_franchises';
const BOARD_ENDPOINT='/ad_journey_board';
const LOCK_STATUS_ENDPOINT='/ad_journey_lock_status';
const ADMIN_ACTIVITY_ENDPOINT='/ad_admin_activity';
const SEARCH_ENDPOINT='/ad_journey_search';
const DETAIL_ENDPOINT='/ad_journey_detail';
const LATEST_EVENT_ENDPOINT='/ad_journey_latest_event';
const REACTIVATE_CLOSED_ENDPOINT='/ad_journey_reactivate_closed';
const AWAITING_OUTCOME_ENDPOINT='/ad_journey_awaiting_outcome';
const TOKEN_KEY='ads_journey_token';
const USER_KEY='ads_journey_user';
const FILTER_KEY='ads_journey_franchise_filter';
/*   Network-wide parent reply attention, independent of franchise selection*/
const REPLY_ATTENTION_ENDPOINT='/ai_reply_attention';
const ROUTE_GET_ENDPOINT='/ad_messenger_route_get';
const token=localStorage.getItem(TOKEN_KEY);
if(!token)window.location.replace('index.html');
const userName=document.getElementById('userName');
const logoutButton=document.getElementById('logoutButton');
const franchiseFilterButton=document.getElementById('franchiseFilterButton');
const franchiseFilterPanel=document.getElementById('franchiseFilterPanel');
const maintenanceButton=document.getElementById('maintenanceButton');
const maintenancePanel=document.getElementById('maintenancePanel');
const closeFranchiseFilter=document.getElementById('closeFranchiseFilter');
const backFranchiseFilter=document.getElementById('backFranchiseFilter');
const franchiseCheckboxList=document.getElementById('franchiseCheckboxList');
const selectAllFranchises=document.getElementById('selectAllFranchises');
const clearAllFranchises=document.getElementById('clearAllFranchises');
const dashboardModalBackdrop=document.getElementById('dashboardModalBackdrop');
const journeySearchInput=document.getElementById('journeySearchInput');
const journeySearchResults=document.getElementById('journeySearchResults');
let franchises=[];
let selectedFranchiseIds=new Set();
let boardJourneys=[];
let enrollmentSummary=null;
let enrollmentSummaryRequest=0;
let franchiseJourneyStats=new Map();
let replyAttentionByJourney=new Map(),replyAttentionBusy=false,replyAttentionSignature='',replyAttentionFailureLogged=false,replyAttentionReady=false;
let needsClassificationByJourney=new Map(),classificationCache=new Map(),classificationRequest=0;
window.adsReplyAttentionByJourney=replyAttentionByJourney;
let currentEventId=null;
let journeySyncTimer=null;
let journeySyncChecking=false;
start();
window.addEventListener('inquiry-created',event=>{const data=event.detail||{};const inquiry=data.ad_inquiry||data.inquiry||data;const journey=data.ad_journey||data.journey||{};usageEvent('inquiry_created',{module:'new_inquiry',action:'create',target:'inquiry',inquiry_id:Number(inquiry.id)||0,journey_id:Number(journey.id)||0,franchise_id:Number(inquiry.franchise_id||journey.franchise_id)||0,inquiry_type:inquiry.inquiry_type||null});loadBoard();});window.addEventListener('open-existing-journey',event=>openExistingJourney(event.detail||{}));
window.addEventListener('open-attention-journey',event=>openAttentionJourney(event.detail||{}));
async function start(){await validateLogin();await loadFranchises();setupDashboardModals();setupJourneySearch();}
async function validateLogin(){try{const response=await fetch(`${API_BASE_URL}${ME_ENDPOINT}`,{headers:{Authorization:`Bearer ${token}`}});if(!response.ok)throw new Error('AUTH_FAILED');const data=await response.json();const user=data.ad_user||data.user||data;localStorage.setItem(USER_KEY,JSON.stringify(user));userName.textContent=user.name||user.email||'Admin';}catch(error){logout();}}
async function loadFranchises(){try{const response=await fetch(`${API_BASE_URL}${FRANCHISE_ENDPOINT}`,{headers:{Authorization:`Bearer ${token}`}});if(response.status===401){logout();return}if(!response.ok)throw new Error('Unable to load franchises.');const data=await response.json();franchises=Array.isArray(data)?data:(data.items||data.records||data.franchise||data.franchises||[]);restoreSelection();renderFranchiseList();updateFilterLabel();syncUsageFranchiseSelection('initial_load');await loadBoard();await initializeJourneySync();void refreshReplyAttention();}catch(error){franchiseCheckboxList.innerHTML='<p class="filter-error">Unable to load franchise locations.</p>';}}
const stageQuickHelp={
  en:{
    inquiry:{title:'Stage 1 — Inquiry',intro:'A new parent inquiry has arrived. Decide what actually happens next.',items:['Free Trial — parent agrees to a free trial.','Visit — parent agrees to visit the playschool.','Continue Conversation — the chat is still active and no next step is agreed yet.','Enroll — the parent enrolls without needing a visit or trial.','No Longer Interested — the parent clearly decides not to continue.']},
    'inquiry-follow-up-pending':{title:'Stage 1B — Re-engagement',intro:'This conversation has been quiet. Review scheduled follow-ups and parent replies.',items:['Open the card to review its re-engagement history and messages.','Send a follow-up only when it is due and appropriate.','Confirm a follow-up only after it was actually sent.','Reactivate when the parent returns to an active conversation.']},
    scheduled:{title:'Stage 2 — Scheduled',intro:'A visit or free trial has been scheduled.',items:['Copy the franchise message and send it to the correct location.','Mark as Sent after the franchise has received the details.','Then wait for the appointment and franchise result.','If the appointment changes, Reschedule and send the updated message again.','Cancel Appointment only when the appointment itself is cancelled.']},
    'awaiting-outcome':{title:'Stage 3 — Awaiting Outcome',intro:'The appointment has reached the result stage and we are waiting for the franchise update.',items:['When the update is due, use the reminder message to follow up with the franchise.','Record the actual result: Enroll, Interested, No Show, Cancelled, Not Interested, or Reschedule.','Do not guess the result. Wait for the franchise report.','Reschedule returns the Journey to Stage 2 with a new franchise handoff.']},
    followup:{title:'Stage 4 — Follow-up / Decision',intro:'The parent still has a real decision or next conversation to manage.',items:['Enrolled — enrollment is complete.','Reschedule — a new appointment is confirmed.','Follow Up Later — the parent is still considering and needs a future contact.','No Longer Interested — the parent clearly decides not to continue.']},
    enrollment:{title:'Stage 5 — Enrollment',intro:'The parent has enrolled. This is the successful end of the Journey.',items:['No normal Journey action is required once enrollment is correct.','Keep the Timeline as the complete history of how the parent enrolled.','Use Undo Enrollment only to correct an enrollment that was recorded incorrectly.']}
  },
  tl:{
    inquiry:{title:'Stage 1 — Inquiry',intro:'May bagong parent inquiry. Piliin kung ano talaga ang susunod na nangyari.',items:['Free Trial — pumayag ang parent sa free trial.','Visit — pumayag ang parent na bumisita sa playschool.','Continue Conversation — active pa ang usapan at wala pang agreed next step.','Enroll — nag-enroll ang parent kahit walang visit o trial.','No Longer Interested — malinaw na ayaw nang magpatuloy ng parent.']},
    'inquiry-follow-up-pending':{title:'Stage 1B — Re-engagement',intro:'Naghihintay ng parent reply o follow-up ang conversation na ito.',items:['Buksan ang card para makita ang conversation at follow-up.','Ipadala ang follow-up kapag due at angkop.','I-confirm lang pagkatapos talagang maipadala ang mensahe.','I-reactivate kapag muling nagreply ang parent.']},
    scheduled:{title:'Stage 2 — Scheduled',intro:'May naka-schedule nang visit o free trial.',items:['I-copy ang franchise message at ipadala sa tamang location.','I-Mark as Sent pagkatapos matanggap ng franchise ang details.','Pagkatapos, hintayin ang appointment at franchise result.','Kapag nagbago ang appointment, Reschedule at ipadala ulit ang updated message.','Cancel Appointment lang kapag cancelled talaga ang appointment.']},
    'awaiting-outcome':{title:'Stage 3 — Awaiting Outcome',intro:'Nasa result stage na ang appointment at hinihintay natin ang update ng franchise.',items:['Kapag due na, gamitin ang reminder message para mag-follow up sa franchise.','I-record ang totoong result: Enroll, Interested, No Show, Cancelled, Not Interested, o Reschedule.','Huwag hulaan ang result. Hintayin ang report ng franchise.','Kapag Reschedule, babalik ang Journey sa Stage 2 para sa bagong handoff.']},
    followup:{title:'Stage 4 — Follow-up / Decision',intro:'May totoong decision o next conversation pang kailangang i-manage sa parent.',items:['Enrolled — complete na ang enrollment.','Reschedule — confirmed ang bagong appointment.','Follow Up Later — nag-iisip pa ang parent at kailangan ng future contact.','No Longer Interested — malinaw nang ayaw magpatuloy ng parent.']},
    enrollment:{title:'Stage 5 — Enrollment',intro:'Nag-enroll na ang parent. Ito ang successful end ng Journey.',items:['Wala nang normal Journey action kapag tama ang enrollment.','Panatilihin ang Timeline bilang complete history ng Journey.','Gamitin lang ang Undo Enrollment kapag maling na-record ang enrollment.']}
  }
};
function setupStageQuickHelp(){
  const popover=document.createElement('section');popover.id='stageQuickHelp';popover.className='stage-quick-help';popover.hidden=true;popover.innerHTML='<div class="stage-quick-help-head"><div><p class="section-kicker">Quick Help</p><h3 id="stageQuickHelpTitle"></h3></div><div class="stage-quick-help-actions"><button id="stageQuickHelpLanguage" type="button">Tagalog</button><button id="stageQuickHelpClose" type="button" aria-label="Close">×</button></div></div><p id="stageQuickHelpIntro"></p><ul id="stageQuickHelpList"></ul>';document.body.appendChild(popover);
  document.querySelectorAll('.journey-column>header').forEach(header=>{const column=header.closest('.journey-column'),count=header.querySelector('.column-count');if(!column||!count)return;const actions=document.createElement('div');actions.className='column-header-actions';count.replaceWith(actions);actions.appendChild(count);const button=document.createElement('button');button.className='stage-quick-help-button';button.type='button';button.textContent='?';button.setAttribute('aria-label',`Quick help for ${column.querySelector('h3')?.textContent||'stage'}`);button.addEventListener('click',event=>{event.stopPropagation();openStageQuickHelp(column.dataset.stage,button);});actions.appendChild(button);});
  document.getElementById('stageQuickHelpClose').addEventListener('click',()=>closeStageQuickHelp());
  document.getElementById('stageQuickHelpLanguage').addEventListener('click',()=>{const next=localStorage.getItem('ads_journey_help_language')==='tl'?'en':'tl';localStorage.setItem('ads_journey_help_language',next);const stage=popover.dataset.stage,button=document.querySelector(`.journey-column[data-stage="${stage}"] .stage-quick-help-button`);if(button)openStageQuickHelp(stage,button);});
  document.addEventListener('click',event=>{if(!popover.hidden&&!popover.contains(event.target)&&!event.target.closest('.stage-quick-help-button'))closeStageQuickHelp();});
  window.addEventListener('resize',()=>{if(!popover.hidden){const button=document.querySelector(`.journey-column[data-stage="${popover.dataset.stage}"] .stage-quick-help-button`);if(button)positionStageQuickHelp(button);}});
}
function openStageQuickHelp(stage,button){const popover=document.getElementById('stageQuickHelp'),lang=localStorage.getItem('ads_journey_help_language')==='tl'?'tl':'en',guide=stageQuickHelp[lang][stage];if(!popover||!guide)return;popover.dataset.stage=stage;document.getElementById('stageQuickHelpTitle').textContent=guide.title;document.getElementById('stageQuickHelpIntro').textContent=guide.intro;document.getElementById('stageQuickHelpList').innerHTML=guide.items.map(item=>`<li>${escapeHtml(item)}</li>`).join('');document.getElementById('stageQuickHelpLanguage').textContent=lang==='tl'?'English':'Tagalog';popover.hidden=false;positionStageQuickHelp(button);}
function positionStageQuickHelp(button){const popover=document.getElementById('stageQuickHelp'),rect=button.getBoundingClientRect(),width=popover.offsetWidth||300;let left=Math.min(window.innerWidth-width-10,Math.max(10,rect.right-width));let top=rect.bottom+7;if(top+popover.offsetHeight>window.innerHeight-10)top=Math.max(10,rect.top-popover.offsetHeight-7);popover.style.left=`${left}px`;popover.style.top=`${top}px`;}
function closeStageQuickHelp(){const popover=document.getElementById('stageQuickHelp');if(popover)popover.hidden=true;}

function restoreSelection(){const saved=JSON.parse(localStorage.getItem(FILTER_KEY)||'null');if(Array.isArray(saved)&&saved.length)selectedFranchiseIds=new Set(saved.map(Number));else selectedFranchiseIds=new Set(franchises.map(item=>Number(item.id)));}
function renderFranchiseList(){franchiseCheckboxList.innerHTML='';const header=document.createElement('div');header.className='franchise-stats-header';header.innerHTML='<span></span><span>Location</span><span>Scheduled</span><span>Follow Up</span><span>Enrolled</span>';franchiseCheckboxList.appendChild(header);[...franchises].sort((a,b)=>franchiseName(a).localeCompare(franchiseName(b),undefined,{sensitivity:'base',numeric:true})).forEach(item=>{const id=Number(item.id);const stats=franchiseJourneyStats.get(id)||{scheduled:0,followup:0,enrollment:0};const label=document.createElement('label');label.className=`checkbox-item franchise-select-option${selectedFranchiseIds.has(id)?' selected':''}`;label.dataset.franchiseId=String(id);label.style.setProperty('--franchise-accent',franchiseAccent(id));const checkbox=document.createElement('input');checkbox.type='checkbox';checkbox.checked=selectedFranchiseIds.has(id);checkbox.addEventListener('change',async()=>{if(checkbox.checked)selectedFranchiseIds.add(id);else selectedFranchiseIds.delete(id);label.classList.toggle('selected',checkbox.checked);saveSelection();updateFilterLabel();syncUsageFranchiseSelection('checkbox',id,checkbox.checked);await loadBoard();});const name=document.createElement('span');name.className='franchise-name';name.textContent=franchiseName(item);const scheduled=document.createElement('span');scheduled.className='franchise-metric scheduled';scheduled.textContent=String(stats.scheduled);const followup=document.createElement('span');followup.className='franchise-metric followup';followup.textContent=String(stats.followup);const enrolled=document.createElement('span');enrolled.className='franchise-metric enrolled';enrolled.textContent=String(stats.enrollment);label.append(checkbox,name,scheduled,followup,enrolled);franchiseCheckboxList.appendChild(label);});}
function franchiseAccent(id){return`hsl(${(Number(id)*47)%360} 30% 58%)`;}
function franchiseName(item){return item.location||item.name||item.franchise_name||item.branch_name||`Branch ${item.id}`;}
function saveSelection(){localStorage.setItem(FILTER_KEY,JSON.stringify([...selectedFranchiseIds]));}
function updateFilterLabel(){const total=franchises.length;const selected=selectedFranchiseIds.size;let text='Franchises: ';if(!total)text+='No Locations';else if(selected===total)text+=`All ${total}`;else if(selected===0)text+='None';else text+=`${selected} selected`;franchiseFilterButton.firstChild.textContent=`${text} `;}
async function loadFranchiseJourneyStats(){if(!franchises.length){franchiseJourneyStats=new Map();renderFranchiseList();return;}try{const params=new URLSearchParams();franchises.forEach(item=>params.append('franchise_ids[]',String(Number(item.id))));const response=await fetch(`${API_BASE_URL}${BOARD_ENDPOINT}?${params.toString()}`,{cache:'no-store',headers:{Authorization:`Bearer ${token}`}});if(!response.ok)return;const data=await response.json();const journeys=Array.isArray(data.journeys)?data.journeys:[];const stats=new Map(franchises.map(item=>[Number(item.id),{scheduled:0,followup:0,enrollment:0}]));journeys.forEach(journey=>{const id=Number(journey.franchise_id)||0;if(!stats.has(id))return;const status=String(journey.current_status||'').toLowerCase();const nextAt=Number(journey.next_action_at)||0;if(status==='enrolled'&&nextAt&&nextAt<=Date.now())return;const stage=normalizeStage(journey.current_stage);const row=stats.get(id);if(stage==='scheduled')row.scheduled++;else if(stage==='followup')row.followup++;else if(stage==='enrollment')row.enrollment++;});franchiseJourneyStats=stats;renderFranchiseList();}catch(error){}}

async function loadBoard(){await loadFranchiseJourneyStats();if(!selectedFranchiseIds.size){boardJourneys=[];clearBoard();updateSummaryCounts();return}try{const params=new URLSearchParams();[...selectedFranchiseIds].forEach(id=>params.append('franchise_ids[]',String(id)));const response=await fetch(`${API_BASE_URL}${BOARD_ENDPOINT}?${params.toString()}`,{cache:'no-store',headers:{Authorization:`Bearer ${token}`}});if(response.status===401){logout();return}if(!response.ok)throw new Error('BOARD_LOAD_FAILED');const data=await response.json();const journeys=Array.isArray(data.journeys)?data.journeys:[];/*   Stage 2 → Stage 3 transitions are owned by the Xano background task. */boardJourneys=journeys.filter(journey=>{const status=String(journey.current_status||'').toLowerCase();const nextAt=Number(journey.next_action_at)||0;return status!=='enrolled'||!nextAt||nextAt>Date.now();});enrollmentSummary=null;renderBoard(boardJourneys);await loadEnrollmentSummary();filterPopupRows(new Set(boardJourneys.map(journey=>journeyLocation(journey))));}catch(error){showBoardError();}}
/*   Stage 5 statistics use all enrolled records, independently of the working board*/
async function loadEnrollmentSummary(){
  const requestId=++enrollmentSummaryRequest;
  if(!selectedFranchiseIds.size){enrollmentSummary={today_count:0,yesterday_count:0,last7_count:0,previous7_count:0,daily_counts:{}};renderEnrollmentPerformance();return;}
  const params=new URLSearchParams();
  [...selectedFranchiseIds].forEach(id=>params.append('franchise_ids[]',String(id)));
  try{
    const response=await fetch(`${API_BASE_URL}/ad_enrollment_summary?${params.toString()}`,{cache:'no-store',headers:{Authorization:`Bearer ${token}`}});
    if(response.status===401){logout();return;}
    if(!response.ok)throw Error('ENROLLMENT_SUMMARY_FAILED');
    const data=await response.json();
    if(requestId!==enrollmentSummaryRequest)return;
    enrollmentSummary=data;
  }catch(error){if(requestId!==enrollmentSummaryRequest)return;enrollmentSummary=null;}
  renderEnrollmentPerformance();
}
function renderEnrollmentPerformance(){
  const panel=document.querySelector('.enrollment-performance');if(!panel)return;
  const data=enrollmentSummary,available=!!data;
  const values={today:data?.today_count,yesterday:data?.yesterday_count,last7:data?.last7_count,previous7:data?.previous7_count};
  Object.entries(values).forEach(([key,value])=>{const el=panel.querySelector(`[data-enrollment-period="${key}"]`);if(el)el.textContent=available&&Number.isFinite(Number(value))?String(Number(value)):'—';});
  const daily=panel.querySelector('#enrollmentDailyDays');if(!daily)return;
  const raw=data?.daily_counts||{};
  const today=new Date();
  const philippineToday=new Date(today.toLocaleString('en-US',{timeZone:'Asia/Manila'}));philippineToday.setHours(12,0,0,0);
  daily.innerHTML=Array.from({length:7},(_,i)=>{
    const d=new Date(philippineToday);d.setDate(d.getDate()-6+i);
    const value=raw[String(i)]??raw[i]??0;
    const count=available&&Number.isFinite(Number(value))?String(Number(value)):'—';
    return `<div class="enrollment-day"><strong>${count}</strong><span>${d.getDate()}</span></div>`;
  }).join('');
}
async function advanceDueScheduledJourneys(journeys){const candidates=journeys.filter(journey=>String(journey.current_stage||'').toLowerCase()==='scheduled'&&String(journey.current_status||'').toLowerCase()==='sent_to_franchise'&&(Number(journey.next_action_at)||0)>0&&Number(journey.next_action_at)<=Date.now());for(const journey of candidates){try{const response=await fetch(`${API_BASE_URL}${AWAITING_OUTCOME_ENDPOINT}`,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({journey_id:Number(journey.id)})});if(response.status===401){logout();return}if(!response.ok)continue;const data=await response.json().catch(()=>({}));if(data.updated_journey)Object.assign(journey,data.updated_journey);}catch(error){}}}
async function fetchLatestJourneyEventId(){const response=await fetch(`${API_BASE_URL}${LATEST_EVENT_ENDPOINT}`,{cache:'no-store',headers:{Authorization:`Bearer ${token}`}});if(response.status===401){logout();return null}if(!response.ok)throw new Error('SYNC_LOAD_FAILED');const data=await response.json().catch(()=>0);if(typeof data==='number'||typeof data==='string')return Number(data)||0;const nestedId=data?.ad_journey_event?.items?.[0]?.id;return Number(data.latest_event_id??data.id??data.ad_journey_event_id??nestedId)||0;}
async function initializeJourneySync(){try{currentEventId=await fetchLatestJourneyEventId();}catch(error){currentEventId=null;}if(journeySyncTimer)clearInterval(journeySyncTimer);journeySyncTimer=setInterval(checkJourneySync,5000);}
async function checkJourneySync(){if(journeySyncChecking||document.hidden)return;journeySyncChecking=true;try{const latestEventId=await fetchLatestJourneyEventId();if(latestEventId===null)return;if(currentEventId===null){currentEventId=latestEventId;return;}if(latestEventId!==currentEventId){await loadBoard();currentEventId=latestEventId;window.dispatchEvent(new CustomEvent('journey-sync-refresh',{detail:{latestEventId}}));}}catch(error){}finally{journeySyncChecking=false;}}
document.addEventListener('visibilitychange',()=>{if(!document.hidden){checkJourneySync();refreshReplyAttention();}});
/*   Meta webhooks can create new inquiries without generating a journey event. */
let messengerBoardSyncBusy=false;
async function checkNewMessengerInquiries(){
  if(messengerBoardSyncBusy||document.hidden||!selectedFranchiseIds.size)return;
  const selected=[...selectedFranchiseIds].map(Number).sort((a,b)=>a-b),selectionKey=selected.join(',');
  messengerBoardSyncBusy=true;
  try{
    const params=new URLSearchParams();selected.forEach(id=>params.append('franchise_ids[]',String(id)));
    const response=await fetch(`${API_BASE_URL}${BOARD_ENDPOINT}?${params.toString()}`,{cache:'no-store',headers:{Authorization:`Bearer ${token}`}});
    if(!response.ok)return;
    const data=await response.json();
    if(selectionKey!==[...selectedFranchiseIds].map(Number).sort((a,b)=>a-b).join(','))return;
    const journeys=(Array.isArray(data.journeys)?data.journeys:[]).filter(journey=>{
      const status=String(journey.current_status||'').toLowerCase(),nextAt=Number(journey.next_action_at)||0;
      return status!=='enrolled'||!nextAt||nextAt>Date.now();
    });
    const signature=rows=>JSON.stringify(rows.map(j=>[Number(j.id),j.current_stage,j.current_status,j.next_action_at,j.next_action_type,j.stage1b_followup1_sent_at,j.stage1b_followup2_sent_at,j.last_parent_at,j.last_parent_message_at,j.is_dormant,j.is_closed]).sort((a,b)=>a[0]-b[0]));
    if(signature(journeys)===signature(boardJourneys))return;
    boardJourneys=journeys;
    renderBoard(boardJourneys);
    filterPopupRows(new Set(boardJourneys.map(journey=>journeyLocation(journey))));
  }catch(error){console.warn('New Messenger inquiry check unavailable:',error);}
  finally{messengerBoardSyncBusy=false;}
}
setInterval(checkNewMessengerInquiries,10000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)void checkNewMessengerInquiries();});

/*   Attention includes unanswered parent messages and generated Stage 1B follow-ups.*/
function stage1bConfirmedSentAt(journey){return Math.max(Number(journey.stage1b_followup1_sent_at)||0,Number(journey.stage1b_followup2_sent_at)||0);}
function stage1bLatestKnownParentAt(journey,item){return Math.max(Number(journey.last_parent_at)||0,Number(journey.last_parent_message_at)||0,Number(item?.last_parent_at)||0);}
function isObsoleteStage1bAttention(item,journey){
  if(!item||!journey||!(Number(item.ai_trigger_event_id)>0)||normalizeStage(journey.current_stage)!=='inquiry-follow-up-pending')return false;
  const sentAt=stage1bConfirmedSentAt(journey);
  if(sentAt>0&&stage1bLatestKnownParentAt(journey,item)>=sentAt)return false;
  return String(journey.current_status)==='follow_up_sent'||sentAt>0;
}
/* Confirmed follow-ups waiting for a parent are tracked by Xano, not the working board. */
function isWaitingAfterConfirmedStage1bSend(journey){
  if(!replyAttentionReady||normalizeStage(journey.current_stage)!=='inquiry-follow-up-pending'||String(journey.current_status).toLowerCase()!=='follow_up_sent')return false;
  const sentAt=stage1bConfirmedSentAt(journey);
  if(!sentAt)return false;
  const item=replyAttentionByJourney.get(Number(journey.id));
  if(stage1bLatestKnownParentAt(journey,item)>=sentAt)return false;
  if(item&&!isObsoleteStage1bAttention(item,journey))return false;
  return true;
}
function visibleWorkingJourneys(journeys){return journeys.filter(journey=>!isWaitingAfterConfirmedStage1bSend(journey));}
function resolvedAttentionStage(item){const journey=boardJourneys.find(row=>Number(row.id)===Number(item.ad_journey_id));return journey&&!isObsoleteStage1bAttention(item,journey)?normalizeStage(journey.current_stage):null;}
function isStage1bFollowupAttention(item){return Number(item?.ai_trigger_event_id)>0&&resolvedAttentionStage(item)==='inquiry-follow-up-pending';}
function attentionCardLabel(item){const count=Number(item?.unanswered_count)||0;return isStage1bFollowupAttention(item)?'● FOLLOW-UP READY':'● PARENT REPLY NEEDED'+(count>1?' · '+count+' MESSAGES':'');}
function stageAttentionCount(stage){if(stage==='followup'){const ids=new Set(boardJourneys.filter(isStage4Due).map(j=>Number(j.id)));replyAttentionByJourney.forEach(item=>{if(resolvedAttentionStage(item)==='followup')ids.add(Number(item.ad_journey_id));});return ids.size;}return [...replyAttentionByJourney.values()].filter(item=>resolvedAttentionStage(item)===stage).length;}
/*   Stage 1 classification attention shares the existing green reply attention visual language*/
async function refreshStage1Classification(){
  const request=++classificationRequest,now=Date.now();
  const cards=[...document.querySelectorAll('.journey-column[data-stage="inquiry"] .journey-card[data-journey-id]')].map(card=>({journeyId:Number(card.dataset.journeyId)||0,inquiryId:Number(card.dataset.inquiryId)||0,franchiseId:Number(card.dataset.franchiseId)||0})).filter(item=>item.journeyId&&item.inquiryId);
  const needed=await Promise.all(cards.map(async item=>{
    const cached=classificationCache.get(item.inquiryId);
    if(cached&&now-cached.checkedAt<30000)return{...item,needsClassification:cached.needsClassification};
    try{
      const response=await fetch(API_BASE_URL+ROUTE_GET_ENDPOINT+'?ad_inquiry_id='+encodeURIComponent(item.inquiryId),{cache:'no-store',headers:{Authorization:'Bearer '+token}});
      if(!response.ok)throw Error('Classification lookup HTTP '+response.status);
      const data=await response.json();
      const value=data.message_route==='unclassified'||data.needs_classification===true;
      classificationCache.set(item.inquiryId,{checkedAt:Date.now(),needsClassification:value});
      return{...item,needsClassification:value};
    }catch(error){
      if(!cached)console.warn('Classification lookup unavailable for inquiry '+item.inquiryId,error);
      return{...item,needsClassification:cached?.needsClassification===true};
    }
  }));
  if(request!==classificationRequest)return;
  needsClassificationByJourney=new Map(needed.filter(item=>item.needsClassification).map(item=>[item.journeyId,item]));
  renderStageReplyAttention();renderCardReplyAttention();
}
window.addEventListener('ads-messenger-route-updated',()=>{classificationCache.clear();void refreshStage1Classification();});
function renderStageReplyAttention(){
  document.querySelectorAll('.journey-column').forEach(column=>{
    const stage=column.dataset.stage,header=column.querySelector('header');if(!header)return;
    const classificationCount=stage==='inquiry'?needsClassificationByJourney.size:0;
    const count=classificationCount||stageAttentionCount(stage);let button=header.querySelector('.stage-reply-attention');
    if(!button){button=document.createElement('button');button.type='button';button.className='stage-reply-attention';button.addEventListener('click',event=>{event.stopPropagation();if(stage==='inquiry'&&needsClassificationByJourney.size){const first=needsClassificationByJourney.values().next().value;if(first)window.dispatchEvent(new CustomEvent('open-attention-journey',{detail:{journeyId:first.journeyId,franchiseId:first.franchiseId}}));return;}void openReplyAttentionStage(stage);});header.appendChild(button);}
    header.classList.toggle('has-parent-replies',count>0);button.hidden=!count;
    button.textContent=classificationCount?classificationCount+' NEED CLASSIFICATION':(['inquiry-follow-up-pending','followup'].includes(stage)?count+' NEED ATTENTION':count+' NEED '+(count===1?'REPLY':'REPLIES'));
    button.title=classificationCount?classificationCount+' Stage 1 conversation'+(classificationCount===1?'':'s')+' awaiting Sales or Service classification — open first':stage==='followup'?count+' Stage 4 journey'+(count===1?'':'s')+' needing admin attention — open oldest':stage==='inquiry-follow-up-pending'?count+' Stage 1B conversation'+(count===1?'':'s')+' needing attention — open oldest':count+' unanswered parent '+(count===1?'conversation':'conversations')+' across selected franchises — open oldest';
  });
}
function renderCardReplyAttention(){
  document.querySelectorAll('.journey-card[data-journey-id]').forEach(card=>{
    const needsClassification=card.closest('.journey-column')?.dataset.stage==='inquiry'&&needsClassificationByJourney.has(Number(card.dataset.journeyId));
    const rawAttention=replyAttentionByJourney.get(Number(card.dataset.journeyId));const attention=isObsoleteStage1bAttention(rawAttention,boardJourneys.find(j=>Number(j.id)===Number(card.dataset.journeyId)))?null:rawAttention;
    const stage4Due=card.dataset.stage4Due==='true';
    card.classList.toggle('parent-reply-needed',Boolean(needsClassification)||Boolean(attention)||stage4Due);
    let badge=card.querySelector('.parent-reply-banner');
    if(!needsClassification&&!attention&&!stage4Due){badge?.remove();return;}
    if(!badge){badge=document.createElement('div');badge.className='parent-reply-banner';card.prepend(badge);}
    badge.textContent=needsClassification?'● NEEDS CLASSIFICATION':attention?attentionCardLabel(attention):'● FOLLOW-UP DUE';
  });
}
async function openReplyAttentionStage(stage){
  const pending=[...replyAttentionByJourney.values()].filter(item=>resolvedAttentionStage(item)===stage).sort((a,b)=>(Number(a.last_parent_at)||0)-(Number(b.last_parent_at)||0));
  if(pending.length){const first=pending[0];window.dispatchEvent(new CustomEvent('open-attention-journey',{detail:{journeyId:first.ad_journey_id,franchiseId:first.franchise_id}}));return;}
  if(stage==='followup'){const due=boardJourneys.filter(isStage4Due).sort((a,b)=>(Number(a.next_action_at)||0)-(Number(b.next_action_at)||0));const first=due[0];if(first)window.dispatchEvent(new CustomEvent('open-attention-journey',{detail:{journeyId:first.id,franchiseId:first.franchise_id}}));}
}
async function refreshReplyAttention(){
  if(replyAttentionBusy||document.hidden)return;replyAttentionBusy=true;
  try{
    const response=await fetch(API_BASE_URL+REPLY_ATTENTION_ENDPOINT,{headers:{Authorization:'Bearer '+token},cache:'no-store'});
    if(response.status===401){logout();return;}
    if(!response.ok)throw Error('Reply attention HTTP '+response.status);
    const data=await response.json();if(!Array.isArray(data.replies))throw Error('Reply attention API response missing replies array');
    const updated=new Map();
    data.replies.forEach(item=>{const id=Number(item.ad_journey_id)||0;if(id&&Number(item.franchise_id)>0)updated.set(id,item);});
    const nextSignature=JSON.stringify([...updated.entries()]);
    const before=visibleWorkingJourneys(boardJourneys).map(j=>Number(j.id)).join(',');
    replyAttentionByJourney=updated;window.adsReplyAttentionByJourney=updated;replyAttentionReady=true;
    const after=visibleWorkingJourneys(boardJourneys).map(j=>Number(j.id)).join(',');
    if(before!==after)renderBoard(boardJourneys);else{renderStageReplyAttention();renderCardReplyAttention();}
    if(nextSignature!==replyAttentionSignature){replyAttentionSignature=nextSignature;window.dispatchEvent(new CustomEvent('ads-reply-attention-changed',{detail:{journeyIds:[...updated.keys()]}}));}
    replyAttentionFailureLogged=false;
  }catch(error){if(!replyAttentionFailureLogged){console.warn('Parent reply attention unavailable:',error);replyAttentionFailureLogged=true;}}
  finally{replyAttentionBusy=false;}
}
setInterval(refreshReplyAttention,5000);
window.addEventListener('ads-reply-attention-refresh-request',()=>{void refreshReplyAttention();});
/*   lightweight lock polling updates badges without rebuilding journey cards*/
let lockStatusLoading=false;
async function refreshJourneyLocks(){
  if(lockStatusLoading||document.hidden||!selectedFranchiseIds.size)return;
  const selection=[...selectedFranchiseIds].map(Number).sort((a,b)=>a-b),selectionKey=selection.join(',');
  lockStatusLoading=true;
  try{
    const params=new URLSearchParams();
    selection.forEach(id=>params.append('franchise_ids[]',String(id)));
    const response=await fetch(`${API_BASE_URL}${LOCK_STATUS_ENDPOINT}?${params.toString()}`,{cache:'no-store',headers:{Authorization:`Bearer ${token}`}});
    if(response.status===401){logout();return;}
    if(!response.ok)throw new Error('LOCK_STATUS_FAILED');
    const data=await response.json();
    if(!Array.isArray(data.journey_locks)||selectionKey!==[...selectedFranchiseIds].map(Number).sort((a,b)=>a-b).join(','))return;
    const active=new Map(data.journey_locks.map(item=>[Number(item.id),item]));
    boardJourneys.forEach(journey=>{
      const lock=active.get(Number(journey.id));
      journey.locked_by_ad_user_id=lock?Number(lock.locked_by_ad_user_id)||0:0;
      journey.lock_expires_at=lock?Number(lock.lock_expires_at)||0:0;
      journey._locked_by_ad_user=lock?lock._locked_by_ad_user||null:null;
      const card=document.querySelector(`.journey-card[data-journey-id="${CSS.escape(String(journey.id))}"]`);
      if(!card)return;
      const label=journeyLockLabel(journey),badge=card.querySelector('.journey-card-lock');
      if(!label){if(badge)badge.remove();return;}
      if(badge){badge.textContent='🔒 '+label;badge.setAttribute('aria-label',label);}
      else card.insertAdjacentHTML('beforeend',`<div class="journey-card-lock" aria-label="${escapeHtml(label)}">🔒 ${escapeHtml(label)}</div>`);
    });
  }catch(error){}finally{lockStatusLoading=false;}
}
setInterval(refreshJourneyLocks,2000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)refreshJourneyLocks();});
function clearBoard(){document.querySelectorAll('.journey-column-list').forEach(list=>list.innerHTML='');document.querySelectorAll('.journey-column .column-count').forEach(count=>count.textContent='0');const due=document.querySelector('.stage4-due-badge'),number=document.querySelector('.stage4-due-number');if(number)number.textContent='0';if(due){due.title='0 due now';due.setAttribute('aria-label','0 due now');}enrollmentSummary=null;enrollmentSummaryRequest++;renderEnrollmentPerformance();}
/*   Independent, persistent sorting for each journey stage */
const boardSortKey='ads_journey_stage_sort_v1';
let boardSort={};
try{boardSort=JSON.parse(localStorage.getItem(boardSortKey)||'{}')||{};}catch(_){boardSort={};}
function stageSortConfig(stage){const setting=boardSort[stage]||{};return{mode:setting.mode==='date'?'date':'franchise',order:setting.order==='new'?'new':'old'};}
function stageSortTimestamp(stage,journey){
  const inquiry=journey._ad_inquiry||{};
  const first=(...values)=>values.map(value=>Number(value)||0).find(value=>value>0)||0;
  if(stage==='inquiry')return first(inquiry.first_message_at,inquiry.created_at,journey.created_at);
  if(stage==='inquiry-follow-up-pending')return first(journey.next_action_at,journey.last_activity_at,journey.updated_at,journey.created_at);
  if(stage==='scheduled'||stage==='awaiting-outcome'||stage==='followup')return first(journey.next_action_at,journey.last_activity_at,journey.updated_at,journey.created_at);
  if(stage==='enrollment')return first(journey.enrolled_at,journey.last_activity_at,journey.updated_at,journey.created_at);
  return first(journey.updated_at,journey.created_at);
}
function setupBoardSortControls(){
  const heading=document.querySelector('.journey-board-section>.board-heading');
  if(heading)heading.remove();
  if(!document.getElementById('journey-board-sort-style')){
    const style=document.createElement('style');style.id='journey-board-sort-style';
    style.textContent='.journey-stage-sort{display:flex;align-items:center;gap:5px;padding:6px 8px;border-bottom:1px solid rgba(155,187,204,.27);background:#1b3145}.journey-stage-sort button{border:1px solid #547084;border-radius:6px;background:#304b60;color:#fff;font:700 10px inherit;font-size:10px;line-height:1.1;padding:6px 5px;cursor:pointer;white-space:nowrap;flex:1;min-width:0}.journey-stage-sort button:hover{background:#41647b}.journey-stage-sort button:focus-visible{outline:2px solid #cbe6ec;outline-offset:2px}';
    document.head.appendChild(style);
  }
  document.querySelectorAll('.journey-column').forEach(column=>{
    const stage=column.dataset.stage;if(column.querySelector('.journey-stage-sort'))return;
    const bar=document.createElement('div');bar.className='journey-stage-sort';
    const mode=document.createElement('button'),order=document.createElement('button');
    mode.type='button';order.type='button';
    mode.setAttribute('aria-label','Switch franchise or date sorting');
    order.setAttribute('aria-label','Switch oldest or newest first');
    const refresh=()=>{const config=stageSortConfig(stage);mode.textContent=config.mode==='franchise'?'By Franchise':'By Date';order.textContent=config.order==='old'?'New First':'Old First';mode.title='Click to toggle franchise and date sorting';order.title='Click to reverse date order';};
    const set=(key,value)=>{boardSort[stage]={...stageSortConfig(stage),[key]:value};try{localStorage.setItem(boardSortKey,JSON.stringify(boardSort));}catch(_){}refresh();renderBoard(boardJourneys);};
    mode.addEventListener('click',()=>set('mode',stageSortConfig(stage).mode==='franchise'?'date':'franchise'));
    order.addEventListener('click',()=>set('order',stageSortConfig(stage).order==='old'?'new':'old'));
    bar.append(mode,order);column.querySelector('header')?.insertAdjacentElement('afterend',bar);refresh();
  });
}
setupBoardSortControls();
function renderBoard(journeys){
  journeys=visibleWorkingJourneys(journeys);
  const grouped=new Map(),desiredIds=new Set(journeys.map(journey=>String(journey.id)));
  journeys.forEach(journey=>{const stage=normalizeStage(journey.current_stage);if(!grouped.has(stage))grouped.set(stage,[]);grouped.get(stage).push(journey);});
  document.querySelectorAll('.journey-card[data-journey-id]').forEach(card=>{if(!desiredIds.has(card.dataset.journeyId))card.remove();});
  document.querySelectorAll('.journey-column').forEach(column=>{
    const stage=column.dataset.stage;
    const list=column.querySelector('.journey-column-list');
    const rows=grouped.get(stage)||[];
    const locationName=journey=>String(journeyLocation(journey)||'Unknown location').trim()||'Unknown location';
    const sort=stageSortConfig(stage),dateCompare=(a,b)=>{
      const ta=stageSortTimestamp(stage,a),tb=stageSortTimestamp(stage,b);
      return (sort.order==='old'?ta-tb:tb-ta)||(Number(a.id)-Number(b.id))*(sort.order==='old'?1:-1);
    };
    rows.sort((a,b)=>(sort.mode==='franchise'?locationName(a).localeCompare(locationName(b),undefined,{sensitivity:'base',numeric:true}):0)||dateCompare(a,b));
    list.querySelectorAll('.location-divider').forEach(divider=>divider.remove());
    let previousLocation='';
    rows.forEach((journey,index)=>{
      const id=String(journey.id);
      let row=document.querySelector(`.journey-card[data-journey-id="${CSS.escape(id)}"]`);
      const fresh=buildJourneyCard(journey);
      if(row?.querySelector('.journey-card-details')?.open){const details=fresh.querySelector('.journey-card-details');if(details)details.open=true;}
      const changed=!row||row.className!==fresh.className||row.innerHTML!==fresh.innerHTML||row.dataset.franchise!==fresh.dataset.franchise||row.dataset.status!==fresh.dataset.status||row.dataset.inquiryId!==fresh.dataset.inquiryId||row.dataset.franchiseId!==fresh.dataset.franchiseId;
      if(changed){
        if(row)row.replaceWith(fresh);
        row=fresh;
        window.dispatchEvent(new CustomEvent('journey-card-added',{detail:{row,journey}}));
      }
      const location=locationName(journey);
      if(sort.mode==='franchise'&&(index===0||location.toLocaleLowerCase()!==previousLocation.toLocaleLowerCase())){
        const divider=document.createElement('div');divider.className='location-divider';divider.textContent=location;divider.setAttribute('aria-label','Location: '+location);list.appendChild(divider);
      }
      list.appendChild(row);
      previousLocation=location;
    });
    [...list.querySelectorAll('.journey-card')].forEach(card=>{if(!desiredIds.has(card.dataset.journeyId))card.remove();});
    const count=column.querySelector('.column-count');
    if(count&&count.textContent!==String(rows.length))count.textContent=String(rows.length);
    if(stage==='followup'&&count){count.title=`${rows.length} Stage 4 journeys`;count.setAttribute('aria-label',`${rows.length} Stage 4 journeys`);}
  });
  updateSummaryCounts();
  renderStageReplyAttention();renderCardReplyAttention();void refreshStage1Classification();window.dispatchEvent(new Event('ads-reply-attention-routing-refresh'));
}
function compareStageJourneys(stage,a,b){
  const inquiryA=a._ad_inquiry||{},inquiryB=b._ad_inquiry||{};
  const firstPositive=(...values)=>{for(const value of values){const number=Number(value)||0;if(number>0)return number;}return 0;};
  const newestFirst=(aTime,bTime)=>{if(aTime===bTime)return(Number(b.id)||0)-(Number(a.id)||0);return bTime-aTime;};
  const soonestFirst=(aTime,bTime)=>{if(!aTime&&bTime)return 1;if(aTime&&!bTime)return-1;if(aTime===bTime)return(Number(a.id)||0)-(Number(b.id)||0);return aTime-bTime;};
  if(stage==='inquiry'){
    return newestFirst(firstPositive(inquiryA.first_message_at,inquiryA.created_at,a.created_at),firstPositive(inquiryB.first_message_at,inquiryB.created_at,b.created_at));
  }
  if(stage==='inquiry-follow-up-pending'){
    return newestFirst(firstPositive(a.last_activity_at,a.updated_at,a.created_at,inquiryA.first_message_at),firstPositive(b.last_activity_at,b.updated_at,b.created_at,inquiryB.first_message_at));
  }
  if(stage==='scheduled'||stage==='awaiting-outcome'||stage==='followup'){
    return soonestFirst(firstPositive(a.next_action_at),firstPositive(b.next_action_at));
  }
  if(stage==='enrollment'){
    return newestFirst(firstPositive(a.enrolled_at,a.last_activity_at,a.updated_at,a.created_at),firstPositive(b.enrolled_at,b.last_activity_at,b.updated_at,b.created_at));
  }
  return 0;
}
function journeyLockLabel(journey){
  const holder=Number(journey.locked_by_ad_user_id)||0,expires=Number(journey.lock_expires_at)||0;
  const viewer=Number(JSON.parse(localStorage.getItem(USER_KEY)||'{}').id)||0;
  if(!holder||!expires||expires<=Date.now()||holder===viewer)return '';
  const admin=journey._locked_by_ad_user||{};
  const display=admin.name||admin.full_name||(admin.first_name?[admin.first_name,admin.last_name].filter(Boolean).join(' '):'')||('Admin #'+holder);
  return 'In use · '+display;
}
function isStage4Due(journey,now=Date.now()){if(normalizeStage(journey.current_stage)!=='followup')return false;const status=String(journey.current_status||'').toLowerCase(),type=String(journey.next_action_type||'none').toLowerCase(),dueAt=Number(journey.next_action_at)||0;return status!=='enrolled'&&!(status==='parent_deciding'&&type==='none')&&dueAt>0&&dueAt<=now;}
function buildJourneyCard(journey){
  const inquiry=journey._ad_inquiry||{},location=journeyLocation(journey),stage=normalizeStage(journey.current_stage),status=String(journey.current_status||'active'),enrolled=status.toLowerCase()==='enrolled',nextAt=Number(journey.next_action_at)||0;
  const stage4Waiting=stage==='followup'&&status.toLowerCase()==='parent_deciding'&&String(journey.next_action_type||'none').toLowerCase()==='none';
  const urgent=stage==='followup'?isStage4Due(journey):stage!=='scheduled'&&!enrolled&&nextAt>0&&nextAt<=Date.now();
  const updated=lastUpdateTimestamp(journey),originalAt=Number(inquiry.first_message_at)||Number(inquiry.created_at)||0;
  const article=document.createElement('article');article.className=`journey-card work-row${enrolled?'':' compact-journey-card'}${urgent?' urgent':''}${enrolled?' enrolled':''}`;
  article.dataset.franchise=location;article.dataset.status=status;article.dataset.journeyId=String(journey.id);article.dataset.inquiryId=String(journey.ad_inquiry_id||'');article.dataset.franchiseId=String(journey.franchise_id||'');article.dataset.stage4Due=String(stage==='followup'&&isStage4Due(journey));
  const name=escapeHtml(inquiry.facebook_name||`Journey #${journey.id}`),lockText=journeyLockLabel(journey),lockHtml=lockText?`<div class="journey-card-lock" aria-label="${escapeHtml(lockText)}">🔒 ${escapeHtml(lockText)}</div>`:'';
  const followupSentAt=stage==='inquiry-follow-up-pending'?Math.max(Number(journey.stage1b_followup1_sent_at)||0,Number(journey.stage1b_followup2_sent_at)||0):0;
  const followupBadge=followupSentAt>0?`<span class="stage1b-second-sent" title="Follow-up confirmed sent · ${escapeHtml(formatCardTimestamp(followupSentAt))}">✓ Sent</span>`:'';
  if(stage==='enrollment'){
    article.innerHTML=`<div class="enrollment-card-name"><strong>${name}</strong><span aria-label="Enrolled">✓</span></div><div class="enrollment-card-meta"><span>${escapeHtml(location)}</span><time>${escapeHtml(formatCardTimestamp(journey.enrolled_at||0))}</time></div>`;
  }else{
    const dueHtml=urgent?'<span class="priority overdue">Due now</span>':'';
    const when=nextTimeText(journey),statusLabel=stage4Waiting?'Waiting':friendlyStatus(status);
    article.innerHTML=`<div class="compact-card-main"><div class="card-top"><strong>${name}</strong>${dueHtml}</div><p class="compact-location">${escapeHtml(location)}${followupBadge}</p></div><details class="journey-card-details"><summary><span>Details</span><span class="compact-chevron" aria-hidden="true">⌄</span></summary><div class="compact-card-detail-content"><div class="compact-card-status"><span>Status</span><strong>${escapeHtml(statusLabel)}</strong></div><div class="card-next"><span>${escapeHtml(nextActionText(journey))}</span>${when?`<time>${escapeHtml(when)}</time>`:''}</div><div class="card-dates"><div><span>Original inquiry</span><time>${escapeHtml(formatCardTimestamp(originalAt))}</time></div><div><span>Last updated</span><time>${escapeHtml(formatCardTimestamp(updated))}</time></div></div></div></details>`;
  }
  if(lockHtml)article.insertAdjacentHTML('beforeend',lockHtml);
  const rawAttention=replyAttentionByJourney.get(Number(journey.id));const attention=isObsoleteStage1bAttention(rawAttention,journey)?null:rawAttention;
  if(attention||(stage==='followup'&&isStage4Due(journey))){article.classList.add('parent-reply-needed');article.insertAdjacentHTML('afterbegin','<div class="parent-reply-banner">'+(attention?attentionCardLabel(attention):'● FOLLOW-UP DUE')+'</div>');}
  return article;
}
function normalizeStage(stage){const value=String(stage||'inquiry').toLowerCase();if(value==='inquiry_follow_up')return'inquiry';if(value==='inquiry_follow_up_pending')return'inquiry-follow-up-pending';if(value==='awaiting_outcome')return'awaiting-outcome';if(value==='follow_up')return'followup';return value;}
function journeyLocation(journey){const franchise=journey._franchise||{};return franchise.location||franchise.name||franchise.branch_name||franchiseName(franchises.find(item=>Number(item.id)===Number(journey.franchise_id))||{id:journey.franchise_id});}
function cardDescription(journey,location){const waiting=normalizeStage(journey.current_stage)==='followup'&&String(journey.current_status||'').toLowerCase()==='parent_deciding'&&String(journey.next_action_type||'none').toLowerCase()==='none';return`${location} · ${waiting?'Waiting':friendlyStatus(journey.current_status)}`;}
function friendlyStatus(status){const value=String(status||'active').toLowerCase();const map={new:'New Inquiry',awaiting_parent_reply:'Active Conversation',ready_to_send:'Ready to Send',sent_to_franchise:'Details Sent to Franchise',awaiting_result:'Waiting for Franchise Result',follow_up_due:'Follow-up Due',no_show:'No Show',cancelled:'Cancelled',not_interested:'No Longer Interested',enrolled:'Enrolled'};return map[value]||titleCase(value);}
function formatInquiryDateTime(value){const timestamp=Number(value)||0;if(!timestamp)return'—';const date=new Date(timestamp);return`${date.toLocaleDateString([],{month:'short',day:'numeric'})} · ${date.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}`;}
function formatCardTimestamp(value){const stamp=Number(value)||0;if(!stamp)return'—';const date=new Date(stamp);const options={month:'short',day:'numeric'};if(date.getFullYear()!==new Date().getFullYear())options.year='numeric';return date.toLocaleDateString([],options)+' · '+date.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});}
function lastUpdateTimestamp(journey){const inquiry=journey?._ad_inquiry||{};return Number(journey?.last_activity_at)||Number(journey?.updated_at)||Number(journey?.created_at)||Number(inquiry.first_message_at)||Number(inquiry.created_at)||0;}
function formatLastUpdated(value){const timestamp=Number(value)||0;if(!timestamp)return'—';const date=new Date(timestamp);return`${date.toLocaleDateString([],{month:'short',day:'numeric'})} · ${date.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}`;}
function nextActionText(journey){const stage=normalizeStage(journey.current_stage);const status=String(journey.current_status||'').toLowerCase();const type=String(journey.next_action_type||'none').toLowerCase();if(stage==='inquiry-follow-up-pending')return status==='follow_up_sent'?'Dormancy deadline':'Follow Up With Parent';if(type==='wait_parent_reply')return'Continue Conversation';if(stage==='scheduled'&&status==='sent_to_franchise')return'Waiting for Visit / Trial';if(stage==='scheduled'&&status==='ready_to_send')return'Send Details to Franchise';if(stage==='awaiting-outcome'||type==='contact_franchise')return'Get Result From Franchise';if(stage==='followup'&&status==='parent_deciding'&&type==='none')return'Waiting for Parent Decision';if(stage==='followup'||type==='follow_up_parent')return'Follow Up With Parent';if(stage==='enrollment')return'No Action Needed';return type&&type!=='none'?titleCase(type):'No Action Needed';}
function nextTimeText(journey){if(normalizeStage(journey.current_stage)==='followup'&&String(journey.current_status||'').toLowerCase()==='parent_deciding'&&String(journey.next_action_type||'none').toLowerCase()==='none')return'';const stage=normalizeStage(journey.current_stage);const sent=stage==='inquiry-follow-up-pending'&&String(journey.current_status)==='follow_up_sent'?Math.max(Number(journey.stage1b_followup1_sent_at)||0,Number(journey.stage1b_followup2_sent_at)||0):0;const value=sent?sent+86400000:Number(journey.next_action_at)||0;if(!value)return'';const date=new Date(value);const now=new Date();const when=date.toDateString()===now.toDateString()?`Today · ${date.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}`:`${date.toLocaleDateString([],{month:'short',day:'numeric'})} · ${date.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}`;if(stage==='scheduled')return`Visit / Trial — ${when}`;if(stage==='awaiting-outcome')return`Result Due — ${when}`;return when;}
function isWaitingParent(journey){const status=String(journey.current_status||'').toLowerCase();const action=String(journey.next_action_type||'').toLowerCase();return status.includes('parent')||status.includes('decid')||status.includes('thinking')||action==='wait_parent'||action==='waiting_parent';}
function badgeClassFor(status){const value=String(status||'').toLowerCase();if(value==='enrolled')return'enrolled';if(value.includes('waiting')||value.includes('pending'))return'waiting';return'quiet';}
function badgeTextFor(status){return titleCase(status||'Active');}
function updateSummaryCounts(){const visible=visibleWorkingJourneys(boardJourneys);const scheduled=visible.filter(journey=>normalizeStage(journey.current_stage)==='scheduled').length;const franchiseUpdate=visible.filter(journey=>normalizeStage(journey.current_stage)==='awaiting-outcome').length;const followUp=visible.filter(journey=>{if(normalizeStage(journey.current_stage)!=='followup')return false;const due=Number(journey.next_action_at)||0;const action=String(journey.next_action_type||'').toLowerCase();return action==='follow_up_parent'&&due>0&&due<=Date.now();}).length;const enrollment=visible.filter(journey=>normalizeStage(journey.current_stage)==='enrollment').length;const reengagement=visible.filter(journey=>normalizeStage(journey.current_stage)==='inquiry-follow-up-pending').length;const summary=document.querySelectorAll('.summary-value');const active=document.getElementById('summaryActive'),reCount=document.getElementById('summaryReengagement');if(active)active.textContent=visible.length-reengagement;if(reCount)reCount.textContent=reengagement;if(summary[2])summary[2].textContent=scheduled;if(summary[3])summary[3].textContent=franchiseUpdate;if(summary[4])summary[4].textContent=followUp;if(summary[5])summary[5].textContent=enrollment;}
function showBoardError(){clearBoard();const first=document.querySelector('[data-stage="inquiry"] .journey-column-list');if(first)first.innerHTML='<div class="filter-error">Unable to load journey board.</div>';boardJourneys=[];updateSummaryCounts();}
function filterPopupRows(names){document.querySelectorAll('#adminActivityModal .activity-row').forEach(row=>{const location=row.querySelector('strong')?.textContent.trim();row.hidden=location?!names.has(location):false;});document.querySelectorAll('#locationPerformanceModal tbody tr').forEach(row=>{const location=row.cells[0]?.textContent.trim();row.hidden=location?!names.has(location):false;});}
function openFilter(){closeMaintenance();franchiseFilterPanel.hidden=false;}
function closeFilter(){franchiseFilterPanel.hidden=true;}
function openMaintenance(){closeFilter();maintenancePanel.hidden=false;}
function closeMaintenance(){if(maintenancePanel)maintenancePanel.hidden=true;}
franchiseFilterButton.addEventListener('click',()=>franchiseFilterPanel.hidden?openFilter():closeFilter());
maintenanceButton?.addEventListener('click',()=>maintenancePanel.hidden?openMaintenance():closeMaintenance());
maintenancePanel?.addEventListener('click',event=>{if(event.target.closest('button'))closeMaintenance();});
closeFranchiseFilter?.addEventListener('click',closeFilter);
backFranchiseFilter.addEventListener('click',closeFilter);
selectAllFranchises.addEventListener('click',async()=>{selectedFranchiseIds=new Set(franchises.map(item=>Number(item.id)));saveSelection();renderFranchiseList();updateFilterLabel();syncUsageFranchiseSelection('select_all');await loadBoard();});
clearAllFranchises.addEventListener('click',async()=>{selectedFranchiseIds.clear();saveSelection();renderFranchiseList();updateFilterLabel();syncUsageFranchiseSelection('clear_all');await loadBoard();});
document.addEventListener('click',event=>{if(!franchiseFilterPanel.hidden&&!event.target.closest('#franchiseFilterPanel')&&!event.target.closest('#franchiseFilterButton'))closeFilter();if(maintenancePanel&&!maintenancePanel.hidden&&!event.target.closest('#maintenancePanel')&&!event.target.closest('#maintenanceButton'))closeMaintenance();});
function setupDashboardModals(){const map={helpButton:'helpManualModal',journeySearchButton:'journeySearchModal',adminActivityButton:'adminActivityModal',locationPerformanceButton:'locationPerformanceModal',marketingPerformanceButton:'marketingPerformanceModal'};Object.entries(map).forEach(([buttonId,modalId])=>document.getElementById(buttonId)?.addEventListener('click',()=>openDashboardModal(modalId)));document.querySelectorAll('.modal-close').forEach(button=>button.addEventListener('click',closeDashboardModals));dashboardModalBackdrop.addEventListener('click',closeDashboardModals);document.addEventListener('keydown',event=>{if(event.key==='Escape'){closeDashboardModals();closeFilter();closeMaintenance();}});}
function openDashboardModal(id){closeFilter();closeMaintenance();document.querySelectorAll('.dashboard-modal').forEach(modal=>modal.hidden=true);const modal=document.getElementById(id);if(!modal)return;modal.hidden=false;dashboardModalBackdrop.hidden=false;if(id==='journeySearchModal'){journeySearchInput.value='';journeySearchResults.innerHTML='<div class="search-empty">Enter a name, Facebook profile or username to search.</div>';setTimeout(()=>journeySearchInput.focus(),0);}if(id==='adminActivityModal'){usageEvent('admin_activity_opened',{module:'admin_activity',action:'open',selected_franchise_count:selectedFranchiseIds.size});loadAdminActivity();}if(id==='locationPerformanceModal')usageEvent('location_performance_opened',{module:'location_performance',action:'open',selected_franchise_count:selectedFranchiseIds.size});if(id==='marketingPerformanceModal')usageEvent('marketing_performance_opened',{module:'marketing_performance',action:'open',selected_franchise_count:selectedFranchiseIds.size});}
function closeDashboardModals(){document.querySelectorAll('.dashboard-modal').forEach(modal=>modal.hidden=true);dashboardModalBackdrop.hidden=true;}
async function loadAdminActivity(){const list=document.querySelector('#adminActivityModal .activity-list');if(!list)return;if(!selectedFranchiseIds.size){list.innerHTML='<div class="search-empty">No franchise locations selected.</div>';return;}list.innerHTML='<div class="search-empty">Loading activity...</div>';try{const params=new URLSearchParams();[...selectedFranchiseIds].forEach(id=>params.append('franchise_ids[]',String(id)));const response=await fetch(`${API_BASE_URL}${ADMIN_ACTIVITY_ENDPOINT}?${params.toString()}`,{headers:{Authorization:`Bearer ${token}`}});if(response.status===401){logout();return}if(!response.ok)throw new Error('ACTIVITY_LOAD_FAILED');const data=await response.json();const events=Array.isArray(data.ad_journey_events)?data.ad_journey_events:[];renderAdminActivity(events);}catch(error){list.innerHTML='<div class="search-empty">Unable to load admin activity.</div>';}}
/*   Resolve actual event actors across Activity and History without inventing names*/
const activityActorNames=new Map();
function eventActorName(event){
  const id=Number(event?.ad_user_id)||0;
  const linked=event?._ad_user||{};
  const explicit=String(linked.name||linked.full_name||event?.ad_user_name||'').trim();
  if(explicit){if(id)activityActorNames.set(id,explicit);return explicit;}
  if(id){if(activityActorNames.has(id))return activityActorNames.get(id);try{const self=JSON.parse(localStorage.getItem(USER_KEY)||'{}');if(Number(self.id)===id){const name=String(self.name||'').trim();if(name){activityActorNames.set(id,name);return name;}}}catch(_){}
    return 'Admin #'+id;
  }
  if(event?.actor_type==='system'||event?.event_data?.actor_type==='system')return 'System';
  return 'System';
}
window.adsJourneyEventActorName=eventActorName;
function renderAdminActivity(events){const list=document.querySelector('#adminActivityModal .activity-list');if(!list)return;list.innerHTML='';if(!events.length){list.innerHTML='<div class="search-empty">No admin activity found for the selected locations.</div>';return;}events.forEach(eventActorName);events.forEach(event=>{const admin=eventActorName(event);const journey=event._ad_journey||{};const inquiry=journey._ad_inquiry||{};const franchise=journey.__franchise||{};const parent=inquiry.facebook_name||`Journey #${event.ad_journey_id||journey.id||''}`;const location=franchise.name||franchise.branch_name||franchiseName(franchises.find(item=>Number(item.id)===Number(event.franchise_id))||{id:event.franchise_id});const row=document.createElement('div');row.className='activity-row';row.innerHTML=`<time>${escapeHtml(formatActivityTime(event.event_at||event.created_at))}</time><span><b>${escapeHtml(admin)}</b> · ${escapeHtml(activityDescription(event,parent))}</span><strong>${escapeHtml(location)}</strong>`;list.appendChild(row);});}
function activityDescription(event,parent){const map={inquiry_created:`Created inquiry for ${parent}`,question_received:`Recorded question for ${parent}`,visit_scheduled:`Scheduled visit for ${parent}`,trial_scheduled:`Scheduled free trial for ${parent}`,franchise_notified:`Sent ${parent} to franchise`,parent_confirmation_sent:`Recorded parent confirmation for ${parent}`,franchise_update_due:`Franchise update due for ${parent}`,franchise_result_received:`Recorded franchise result for ${parent}`,visit_completed:`Recorded visit completed for ${parent}`,trial_completed:`Recorded trial completed for ${parent}`,no_show:`Marked ${parent} as no-show`,rescheduled:`Rescheduled ${parent}`,cancelled:`Cancelled appointment for ${parent}`,follow_up_scheduled:`Scheduled follow-up for ${parent}`,follow_up_completed:`Completed follow-up for ${parent}`,parent_interested:`Marked ${parent} interested`,parent_not_interested:`Marked ${parent} not interested`,enrollment_reported:`Reported enrollment for ${parent}`,enrollment_processed:`Processed enrollment for ${parent}`,journey_closed:`Closed journey for ${parent}`,journey_dormant:`Marked ${parent} dormant`,journey_reactivated:`Reactivated ${parent}`,parent_message_sent:`Sent another message to ${parent}`};return map[event.event_type]||`${titleCase(event.event_type||'Activity')} · ${parent}`;}
function formatActivityTime(value){const timestamp=Number(value)||0;if(!timestamp)return'—';const date=new Date(timestamp);const now=new Date();const time=date.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'});if(date.toDateString()===now.toDateString())return time;return`${date.toLocaleDateString([],{month:'short',day:'numeric'})} ${time}`;}
function setupJourneySearch(){document.getElementById('runJourneySearch')?.addEventListener('click',()=>runJourneySearch('button'));journeySearchInput?.addEventListener('keydown',event=>{if(event.key==='Enter'){event.preventDefault();runJourneySearch('enter');}});}
async function runJourneySearch(source){if(!journeySearchResults)return;const query=(journeySearchInput?.value||'').trim();if(!query){journeySearchResults.innerHTML='<div class="search-empty">Enter a name, Facebook profile or username to search.</div>';return;}journeySearchResults.innerHTML='<div class="search-empty">Searching...</div>';try{const response=await fetch(`${API_BASE_URL}${SEARCH_ENDPOINT}?query=${encodeURIComponent(query)}`,{headers:{Authorization:`Bearer ${token}`}});if(response.status===401){logout();return}const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.message||data.error||'SEARCH_FAILED');const results=Array.isArray(data.results)?data.results:[];renderJourneySearchResults(results);usageEvent('search_run',{module:'journey_search',action:'search',source,query_length:query.length,result_count:results.length});}catch(error){journeySearchResults.innerHTML='<div class="search-empty">Unable to search journeys.</div>';}}
function renderJourneySearchResults(results){journeySearchResults.innerHTML='';if(!results.length){journeySearchResults.innerHTML='<div class="search-empty">No matching journeys found.<div style="margin-top:14px"><button id="searchNewInquiryButton" class="journey-primary" type="button">+ New Inquiry</button></div></div>';document.getElementById('searchNewInquiryButton')?.addEventListener('click',()=>{closeDashboardModals();document.getElementById('newInquiryButton')?.click();});return;}results.forEach(result=>{const inquiry=result.inquiry||{};const journey=result.journey||{};const franchise=result.franchise||{};const name=inquiry.facebook_name||`Journey #${journey.id||''}`;const location=franchise.name||franchise.branch_name||`Branch ${journey.franchise_id||inquiry.franchise_id||''}`;const stage=titleCase(journey.current_stage||'inquiry');const status=titleCase(journey.current_status||'active');const state=journey.is_closed?'Closed':journey.is_dormant?'Dormant':'Active';const card=document.createElement('article');card.className='search-result-card';card.dataset.journeyId=String(journey.id||'');card.dataset.inquiryId=String(inquiry.id||'');card.dataset.franchiseId=String(journey.franchise_id||inquiry.franchise_id||franchise.id||'');card.innerHTML=`<div><strong>${escapeHtml(name)}</strong><p>${escapeHtml(location)} · ${escapeHtml(stage)} · ${escapeHtml(status)}</p><span class="record-state ${state==='Active'?'active-state':''}">${escapeHtml(state)}</span></div><div class="search-result-actions"></div><div class="search-record-detail" hidden></div>`;const actions=card.querySelector('.search-result-actions');const viewButton=document.createElement('button');viewButton.className='secondary-button view-search-result';viewButton.type='button';viewButton.textContent='View Record';viewButton.addEventListener('click',viewSearchRecord);actions.appendChild(viewButton);if(state==='Closed'){const reactivate=document.createElement('button');reactivate.className='secondary-button reactivate-closed-journey';reactivate.type='button';reactivate.textContent='Reactivate Journey';reactivate.addEventListener('click',reactivateClosedSearchRecord);actions.appendChild(reactivate);}else if(state==='Active'){const open=document.createElement('button');open.className='secondary-button open-search-result';open.type='button';open.textContent='Open';open.addEventListener('click',openSearchRecord);actions.appendChild(open);}else{const open=document.createElement('button');open.className='secondary-button open-search-result';open.type='button';open.textContent='Open';open.addEventListener('click',openSearchRecord);actions.appendChild(open);const reactivate=document.createElement('button');reactivate.className='secondary-button reactivate-closed-journey';reactivate.type='button';reactivate.textContent='Reactivate Journey';reactivate.addEventListener('click',reactivateClosedSearchRecord);actions.appendChild(reactivate);}journeySearchResults.appendChild(card);});}
async function viewSearchRecord(event){const card=event.currentTarget.closest('.search-result-card');const journeyId=Number(card?.dataset.journeyId)||0;const detail=card?.querySelector('.search-record-detail');if(!journeyId||!detail)return;if(!detail.hidden){detail.hidden=true;event.currentTarget.textContent='View Record';return;}detail.hidden=false;detail.innerHTML='<div class="search-empty">Loading record...</div>';event.currentTarget.textContent='Hide Record';try{const response=await fetch(`${API_BASE_URL}${DETAIL_ENDPOINT}?journey_id=${encodeURIComponent(journeyId)}`,{headers:{Authorization:`Bearer ${token}`}});if(response.status===401){logout();return}const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.message||data.error||'DETAIL_LOAD_FAILED');const journey=data.journey||{};const inquiry=data.inquiry||{};const events=Array.isArray(data.ad_journey_events)?[...data.ad_journey_events]:[];events.sort((a,b)=>(Number(b.event_at)||Number(b.created_at)||0)-(Number(a.event_at)||Number(a.created_at)||0));const rows=events.length?events.map(item=>`<div class="search-history-row"><div><strong>${escapeHtml(searchEventTitle(item))}</strong><p>${escapeHtml(item.note||'')}</p></div><time>${escapeHtml(eventActorName(item))} · ${escapeHtml(formatActivityTime(item.event_at||item.created_at))}</time></div>`).join(''):'<div class="search-empty">No journey history found.</div>';detail.innerHTML=`<div class="search-record-summary"><span><b>Stage</b>${escapeHtml(titleCase(journey.current_stage||'inquiry'))}</span><span><b>Status</b>${escapeHtml(titleCase(journey.current_status||'active'))}</span><span><b>Facebook</b>${escapeHtml(inquiry.facebook_name||'—')}</span></div><div class="search-history-list">${rows}</div>`;usageEvent('search_record_viewed',{module:'journey_search',action:'view',journey_id:journeyId});}catch(error){detail.innerHTML='<div class="search-empty">Unable to load this journey.</div>';}}
async function reactivateClosedSearchRecord(event){
  const card=event.currentTarget.closest('.search-result-card'),journeyId=Number(card?.dataset.journeyId)||0;
  if(!journeyId)return;
  const button=event.currentTarget,originalLabel=button.textContent;
  if(!window.confirm('Reactivate this journey and move it to Stage 1 — Inquiry?'))return;
  button.disabled=true;button.textContent='Reactivating…';
  try{
    const response=await fetch(`${API_BASE_URL}${REACTIVATE_CLOSED_ENDPOINT}`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${token}`},body:JSON.stringify({journey_id:journeyId,note:'Reactivated from Journey Search to Stage 1 — Inquiry.'})});
    const data=await response.json().catch(()=>({}));
    if(!response.ok||data.error||data.code||!data.ad_journey)throw new Error(typeof data.message==='string'?data.message:'Unable to reactivate the journey.');
    if(String(data.ad_journey.current_stage)!=='inquiry')throw new Error('The journey has not moved to Stage 1. Reactivation was not confirmed.');
    usageEvent('journey_reactivated',{module:'journey_search',action:'reactivate',journey_id:journeyId,franchise_id:Number(data.ad_journey.franchise_id)||0});
    const franchiseId=Number(data.ad_journey.franchise_id)||Number(card.dataset.franchiseId)||0;
    if(franchiseId&&!selectedFranchiseIds.has(franchiseId)){selectedFranchiseIds.add(franchiseId);saveSelection();renderFranchiseList();updateFilterLabel();}
    await loadBoard();await runJourneySearch('reactivate');
    const boardCard=document.querySelector('.journey-column[data-stage="inquiry"] .journey-card[data-journey-id="'+CSS.escape(String(journeyId))+'"]');
    if(boardCard){closeDashboardModals();boardCard.click();}
  }catch(error){alert(error.message||'Unable to reactivate the journey.');button.disabled=false;button.textContent=originalLabel;}
}
function searchEventTitle(event){const map={inquiry_created:'Inquiry created',visit_scheduled:'Visit scheduled',trial_scheduled:'Free trial scheduled',franchise_notified:'Details sent to franchise',parent_confirmation_sent:'Parent Confirmation Sent',rescheduled:'Appointment rescheduled',cancelled:'Appointment cancelled',no_show:'No show',visit_completed:'Visit completed',trial_completed:'Free trial completed',follow_up_scheduled:'Follow-up scheduled',follow_up_completed:'Follow-up completed',parent_interested:'Parent interested',parent_not_interested:'Parent not interested',enrollment_reported:'Enrollment reported',enrollment_processed:'Enrollment processed',journey_closed:'Journey closed',journey_dormant:'Journey dormant',journey_reactivated:'Journey reactivated',parent_message_sent:'Message sent to parent'};return map[event.event_type]||titleCase(event.event_type||'Journey activity');}
async function openSearchRecord(event){
const button=event.currentTarget,result=button.closest('.search-result-card');
const journeyId=Number(result?.dataset.journeyId)||0,franchiseId=Number(result?.dataset.franchiseId)||0;
if(!journeyId)return;
const findCard=()=>document.querySelector('.journey-column .journey-card[data-journey-id="'+CSS.escape(String(journeyId))+'"]');
let boardCard=findCard();
if(boardCard){closeDashboardModals();boardCard.click();return;}
button.disabled=true;button.textContent='Opening…';
try{
if(franchiseId&&!selectedFranchiseIds.has(franchiseId)){
selectedFranchiseIds.add(franchiseId);saveSelection();renderFranchiseList();updateFilterLabel();syncUsageFranchiseSelection('search_open',franchiseId,true);
}
await loadBoard();
boardCard=findCard();
if(boardCard){closeDashboardModals();boardCard.click();return;}
if(typeof window.openStage1BJourney==='function'&&await window.openStage1BJourney(journeyId))return;
result.querySelector('p').textContent='Journey found, but it is not on the main board or the Stage 1B queue. Use View Record to inspect its history.';
}catch(error){
result.querySelector('p').textContent='Unable to open this journey right now. Use View Record to inspect its history.';
}finally{button.disabled=false;button.textContent='Open';}
}
/*   Attention queue opens by actual Journey ID; search text does not search Journey IDs reliably */
async function openAttentionJourney(detail){
  const journeyId=Number(detail.journeyId)||0,franchiseId=Number(detail.franchiseId)||0;
  if(!journeyId)return;
  closeDashboardModals();
  const findCard=()=>document.querySelector('.journey-card[data-journey-id="'+CSS.escape(String(journeyId))+'"]');
  let card=findCard();
  if(card){card.click();return;}
  if(franchiseId&&!selectedFranchiseIds.has(franchiseId)){
    selectedFranchiseIds.add(franchiseId);saveSelection();renderFranchiseList();updateFilterLabel();syncUsageFranchiseSelection('attention_open',franchiseId,true);
  }
  await loadBoard();
  card=findCard();
  if(card){card.click();return;}
  if(typeof window.openStage1BJourney==='function'&&await window.openStage1BJourney(journeyId,{fromAttention:true}))return;
  openDashboardModal('journeySearchModal');
  journeySearchInput.value='';
  journeySearchResults.innerHTML='<div class="search-empty">Checking Journey #'+journeyId+'...</div>';
  try{
    const response=await fetch(`${API_BASE_URL}${DETAIL_ENDPOINT}?journey_id=${encodeURIComponent(journeyId)}`,{headers:{Authorization:`Bearer ${token}`}});
    if(response.status===401){logout();return;}
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw Error(data.message||data.error||'Journey details unavailable');
    const journey=data.journey||{},inquiry=data.inquiry||{};
    const name=String(inquiry.facebook_name||detail.parentName||'').trim();
    const stage=titleCase(journey.current_stage||'Unknown'),status=titleCase(journey.current_status||'Unknown');
    journeySearchInput.value=name;
    journeySearchResults.innerHTML='<div class="search-empty">Journey #'+escapeHtml(String(journeyId))+' ('+escapeHtml(name||'Parent name unavailable')+') is currently '+escapeHtml(stage)+' · '+escapeHtml(status)+'. The submitted form remains in Needs Attention until a schedule is saved. '+(name?'Use Search to view this record.':'Check the journey state in Xano.')+'</div>';
    if(name)await runJourneySearch('attention_lookup');
  }catch(error){
    journeySearchResults.innerHTML='<div class="search-empty">Unable to retrieve Journey #'+escapeHtml(String(journeyId))+': '+escapeHtml(error.message)+'. The attention alert has not been cleared.</div>';
  }
}
async function openExistingJourney(detail){
  const query=String(detail.query||'').trim();if(!query)return;
  const normalize=value=>String(value||'').trim().replace(/\/$/,'').toLowerCase();
  try{
    const response=await fetch(`${API_BASE_URL}${SEARCH_ENDPOINT}?query=${encodeURIComponent(query)}`,{headers:{Authorization:`Bearer ${token}`}});
    if(response.status===401){logout();return}
    const data=await response.json().catch(()=>({}));
    if(!response.ok)throw new Error(data.message||data.error||'SEARCH_FAILED');
    const results=Array.isArray(data.results)?data.results:[];
    const exact=results.find(result=>normalize(result.inquiry?.facebook_profile_url)===normalize(query));
    const match=exact||results[0];
    if(!match){openDashboardModal('journeySearchModal');journeySearchInput.value=query;journeySearchResults.innerHTML='<div class="search-empty">No matching journey found.</div>';return;}
    const journey=match.journey||{},inquiry=match.inquiry||{};
    const journeyId=Number(journey.id)||0;
    const franchiseId=Number(journey.franchise_id||inquiry.franchise_id)||0;
    if(franchiseId&&!selectedFranchiseIds.has(franchiseId)){selectedFranchiseIds.add(franchiseId);saveSelection();renderFranchiseList();updateFilterLabel();syncUsageFranchiseSelection('duplicate_open',franchiseId,true);}
    await loadBoard();
    const boardCard=[...document.querySelectorAll('.journey-card')].find(card=>Number(card.dataset.journeyId)===journeyId);
    if(boardCard){boardCard.click();return;}
    openDashboardModal('journeySearchModal');journeySearchInput.value=query;renderJourneySearchResults(results);
  }catch(error){
    openDashboardModal('journeySearchModal');journeySearchInput.value=query;journeySearchResults.innerHTML='<div class="search-empty">Unable to open the existing journey. Search for it here.</div>';
  }
}
function usageEvent(type,details={}){if(typeof window.trackUsageEvent==='function')window.trackUsageEvent(type,details);}
function syncUsageFranchiseSelection(source,changedFranchiseId=null,checked=null){window.dispatchEvent(new Event('ads-journey-franchise-filter-changed'));const ids=[...selectedFranchiseIds].map(Number).sort((a,b)=>a-b);if(typeof window.updateUsageSessionContext==='function')window.updateUsageSessionContext({selected_franchise_ids:ids});usageEvent('franchise_filter_changed',{module:'franchise_filter',action:'change',source,selected_franchise_ids:ids,selected_count:ids.length,changed_franchise_id:changedFranchiseId,checked});}
function titleCase(value){return String(value||'').replace(/_/g,' ').replace(/\b\w/g,char=>char.toUpperCase());}
function escapeHtml(value){return String(value??'').replace(/[&<>'"]/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));}
logoutButton.addEventListener('click',logout);
function logout(){localStorage.removeItem(TOKEN_KEY);localStorage.removeItem(USER_KEY);window.location.replace('index.html');}
const journeyStyle=document.createElement('link');journeyStyle.rel='stylesheet';journeyStyle.href='journey_panel.css?v=20261128-stage4-manual-draft';document.head.appendChild(journeyStyle);
const journeyScript=document.createElement('script');journeyScript.src='journey_panel.js?v='+Date.now();journeyScript.onload=()=>{const corrections=document.createElement('script');corrections.src='journey_corrections.js?v=20261024';document.body.appendChild(corrections);};document.body.appendChild(journeyScript);
const inquiryStyle=document.createElement('link');inquiryStyle.rel='stylesheet';inquiryStyle.href='inquiry_modal.css?v=20261004-0604';document.head.appendChild(inquiryStyle);
const inquiryScript=document.createElement('script');inquiryScript.src='inquiry_modal.js?v=20261113-url-optional';document.body.appendChild(inquiryScript);



