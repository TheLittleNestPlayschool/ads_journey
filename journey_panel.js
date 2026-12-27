function initJourneyPanel(){
  const API='https://x58r-xped-p4y6.n7e.xano.io/api:0Ddhs4dT';
  /*   Approved-answer lookup; update this URL if ai_intellegence uses a separate Xano API group base*/
  const NESTHUB_ACTION_ENDPOINT='https://x58r-xped-p4y6.n7e.xano.io/api:o_oYSIFY/comm_action_request_create';
  const AI_MATCH_ENDPOINT='https://x58r-xped-p4y6.n7e.xano.io/api:kyTUvcmr/ai_match_parent_expression';
  const AI_PROCESS_ENDPOINT='https://x58r-xped-p4y6.n7e.xano.io/api:KLjFk2LI/ai_process_message';
  const AI_REPLY_DISCARD_ENDPOINT='https://x58r-xped-p4y6.n7e.xano.io/api:KLjFk2LI/ai_reply_discard';
  const AI_REPLY_ATTENTION_ENDPOINT=API+'/ai_reply_attention';
  /*   Luna–Terra activity bird appears in every active sales stage, never Enrollment (Stage 5).*/
  const aiBirdStages=new Set(['inquiry','inquiry-followup','inquiry-follow-up-pending','scheduled','awaiting-outcome','followup']);
  const demo={facebookName:'',location:'',franchiseId:null,journeyId:null,stage:'Inquiry',status:'New',next:'Continue conversation'};
  let stage2State=null;let parentConfirmationState=null;let schedulePrepared=false,scheduleVerificationPending=false,scheduleFormReceived=false,autoScheduleFormId=0,autoScheduleFormData=null;let autoConfirmationBusy='',franchiseCopyKey='';
  let openJourneyCardKey='',journeySyncRefreshBusy=false,journeySyncRefreshQueued=false;
  /*   Keep the recorded confirmation message ID for status-only recovery */
  const confirmationRetryKey=id=>'ads_journey_confirmation_retry_'+id;
  function pendingConfirmationRef(id,scheduledAt){
    try{const ref=JSON.parse(sessionStorage.getItem(confirmationRetryKey(id))||'null');return ref&&Number(ref.journeyId)===Number(id)&&Number(ref.scheduledAt)===Number(scheduledAt)&&Number(ref.messageId)>0&&Date.now()-Number(ref.recordedAt)<7*86400000?ref:null;}catch(_){return null;}
  }
  function rememberConfirmationRef(id,scheduledAt,messageId){try{sessionStorage.setItem(confirmationRetryKey(id),JSON.stringify({journeyId:id,scheduledAt,messageId,recordedAt:Date.now()}));}catch(_){}}
  function clearConfirmationRef(id){try{sessionStorage.removeItem(confirmationRetryKey(id));}catch(_){}}
  async function readConfirmationStatus(id,scheduledAt){
    const response=await window.fetch(API+'/ad_parent_confirmation_status?ad_journey_id='+encodeURIComponent(id),{headers:{Authorization:'Bearer '+journeyToken},cache:'no-store'});
    if(!response.ok)throw Error('Unable to verify confirmation status (HTTP '+response.status+').');
    const data=await response.json();
    return Boolean(data.confirmed)&&Number(data.scheduled_at)===Number(scheduledAt);
  }
  async function saveConfirmationReference(id,scheduledAt,messageId){
    const response=await window.fetch(API+'/ad_parent_confirmation_sent',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify({ad_journey_id:id,message_id:messageId,scheduled_at:scheduledAt})});
    const data=await response.json().catch(()=>({}));
    if(!response.ok||data.success===false||data.error||data.code){
      const message=typeof data.message==='string'?data.message:(typeof data.error==='string'?data.error:(typeof data.error?.message==='string'?data.error.message:'Confirmation endpoint failed.'));
      throw Error('HTTP '+response.status+': '+message);
    }
  }
  const journeyToken=localStorage.getItem('ads_journey_token');
  /*   shared confirmation and success flow for changes made in the Journey workspace*/
  const JOURNEY_MUTATIONS={
    ad_journey_parent_message:['Continue Conversation','Move this inquiry to Continue Conversation?','Conversation updated'],
    ad_journey_enrolled_stage1:['Confirm Enrollment','Move this parent to Stage 5 — Enrollment?','Enrollment Successful'],
    ad_journey_enrolled_stage4:['Confirm Enrollment','Move this parent to Stage 5 — Enrollment?','Enrollment Successful'],
    ad_journey_schedule:['Confirm Schedule','Save this visit or free trial schedule?','Schedule Saved'],
    ad_journey_franchise_sent:['Confirm Franchise Handoff','Record that the details were sent to the franchise?','Franchise Handoff Saved'],
    ad_journey_result_stage:['Confirm Franchise Result','Save this result and update the parent journey?','Franchise Result Saved'],
    ad_journey_cancel:['Confirm Cancellation','Cancel this appointment?','Appointment Cancelled'],
    ad_journey_reschedule:['Confirm Reschedule','Save the new appointment schedule?','Schedule Updated'],
    ad_journey_follow_up_stage4:['Confirm Follow-up','Save this follow-up and update the journey?','Follow-up Saved'],
    ad_journey_stage4_followup_sent:['Confirm Follow-up Sent','Was this follow-up actually sent through Messenger? Confirming starts the next waiting period.','Follow-up Confirmed'],
    ad_journey_parent_deciding:['Confirm Parent Status','Save the parent’s decision status and next follow-up?','Parent Status Saved'],
    ad_journey_not_interested:['Confirm Closure','Close this journey as No Longer Interested?','Journey Closed'],
    ad_journey_undo_enrollment:['Confirm Undo Enrollment','Undo the enrollment and return the parent to the previous stage?','Enrollment Reverted']
  };
  const changeDialog=document.createElement('div');
  changeDialog.className='journey-change-overlay';
  changeDialog.hidden=true;
  changeDialog.innerHTML='<div class="journey-change-dialog" role="dialog" aria-modal="true" aria-labelledby="journeyChangeTitle" aria-describedby="journeyChangeDescription"><span class="journey-change-kicker">THE LITTLE NEST · ADS JOURNEY</span><h3 id="journeyChangeTitle"></h3><p id="journeyChangeDescription"></p><div class="journey-change-buttons"><button type="button" class="journey-change-cancel">Cancel</button><button type="button" class="journey-change-confirm">Confirm</button></div></div>';
  document.body.appendChild(changeDialog);
  let dialogResolver=null;
  const showChangeDialog=(title,description,success=false,confirmText='Confirm',dismissOnly=false)=>new Promise(resolve=>{
    if(dialogResolver){resolve(false);return;}
    dialogResolver=resolve;
    changeDialog.querySelector('#journeyChangeTitle').textContent=title;
    changeDialog.querySelector('#journeyChangeDescription').textContent=description;
    changeDialog.querySelector('.journey-change-cancel').hidden=success||dismissOnly;
    const confirmButton=changeDialog.querySelector('.journey-change-confirm');
    confirmButton.textContent=success?'Close':confirmText;
    changeDialog.classList.toggle('journey-change-success',success);
    changeDialog.hidden=false;confirmButton.focus();
  });
  window.journeyShowChangeSuccess=(title)=>showChangeDialog(title,'The change has been recorded successfully.',true);
  window.adsJourneyConfirmReplyPost=()=>showChangeDialog('Send to Messenger','Send this reply directly to the parent on Facebook Messenger?',false,'Send Message');
  function finishChangeDialog(value){if(!dialogResolver)return;const done=dialogResolver;dialogResolver=null;changeDialog.hidden=true;done(value);}
  changeDialog.querySelector('.journey-change-cancel').addEventListener('click',()=>finishChangeDialog(false));
  changeDialog.querySelector('.journey-change-confirm').addEventListener('click',()=>finishChangeDialog(true));
  changeDialog.addEventListener('keydown',event=>{if(event.key==='Escape'){event.preventDefault();if(!changeDialog.classList.contains('journey-change-success'))finishChangeDialog(false);}});
  /*   Only workflow mutations are acknowledged; reads and ownership lease requests are untouched*/
  const fetch=async (url,options={})=>{
    const response=await window.fetch(url,options);
    const endpoint=String(url).split('?')[0].split('/').pop();
    const action=JOURNEY_MUTATIONS[endpoint];
    if(action&&!['ad_journey_schedule','ad_journey_franchise_sent'].includes(endpoint)&&String(options.method||'GET').toUpperCase()==='POST'&&response.ok){
      const result=await response.clone().json().catch(()=>null);
      if(result?.success!==false&&!result?.code&&!result?.error)await showChangeDialog(action[2],'The change has been recorded successfully.',true);
    }
    return response;
  };
  const host=document.createElement('div');
  host.innerHTML=`<div id="journeyBackdrop" class="journey-backdrop" hidden></div><aside id="journeyPanel" class="journey-panel" aria-hidden="true"><div class="journey-panel-head"><div class="journey-parent-identity"><div class="journey-parent-identity-first"><h2 id="journeyParentName">Parent</h2><span id="journeyLocation" class="journey-subtitle">Location</span></div><p id="journeyChildName" class="journey-subtitle">Child: —</p><p id="journeyFacebookId" class="journey-subtitle">Facebook ID: —</p></div><div class="journey-panel-head-actions"><button id="journeyQuickGuideButton" class="journey-quick-guide-button" type="button" aria-label="Quick guide" aria-expanded="false">?</button><button id="closeJourneyPanel" class="secondary-button" type="button">Close</button><section id="journeyQuickGuide" class="journey-quick-guide" hidden><div class="journey-quick-guide-head"><div><p class="section-kicker">Quick Guide</p><h3 id="journeyQuickGuideTitle">Stage 1</h3></div><div class="journey-quick-guide-head-actions"><button id="journeyQuickGuideLanguage" class="journey-quick-guide-language" type="button">Tagalog</button><button id="closeJourneyQuickGuide" class="journey-quick-guide-close" type="button" aria-label="Close quick guide">×</button></div></div><div id="journeyQuickGuideBody"></div></section></div></div><div class="journey-panel-scroll journey-panel-main"><section class="journey-state-grid"><div class="journey-state"><span>Journey Stage</span><strong id="journeyStage">New Inquiry</strong></div><div class="journey-state"><span>Current Status</span><strong id="journeyStatus">New Inquiry</strong></div><div class="journey-state next"><span>Next Step</span><strong id="journeyNextAction">Continue Conversation</strong></div></section><section id="scheduleActionCard" class="journey-action-card"><div class="journey-action-head"><div><p class="section-kicker">Next Step</p><h3 id="scheduleActionHeading">Choose the next step</h3></div><button id="journeyFillSchedule" class="journey-fill-schedule" type="button" title="Enter parent details manually while viewing the conversation">Enter Parent Details</button></div><p id="scheduleFeedback" class="journey-schedule-feedback" role="status" hidden></p><form id="scheduleForm" class="schedule-form"><div class="visit-type-control"><label><input type="radio" name="visitType" value="trial" checked><span>Free Trial</span></label><label><input type="radio" name="visitType" value="visit"><span>Visit</span></label><label><input type="radio" name="visitType" value="message"><span>Continue Conversation</span></label><label><input type="radio" name="visitType" value="enroll"><span>Enroll</span></label></div><div id="scheduleAwaitingParentForm" class="journey-awaiting-parent-form" role="status"><strong id="scheduleAwaitingParentFormTitle">Conversation in progress</strong><p id="scheduleAwaitingParentFormText">The schedule details will appear after the parent submits their form. Continue the conversation in Messenger.</p></div><div id="scheduleAppointmentFields" hidden><div class="schedule-grid"><label><span>Parent name</span><input id="scheduleParent" type="text" placeholder="Parent's real name" required></label><select id="scheduleSession" hidden aria-hidden="true"><option value="0">None</option></select><label><span>Date</span><input id="scheduleDate" type="date" required></label><div class="time-field"><span>Time</span><div class="time-selects"><select id="scheduleHour" aria-label="Hour"></select><span class="time-colon">:</span><select id="scheduleMinute" aria-label="Minute"></select><select id="schedulePeriod" aria-label="AM or PM"><option value="AM">AM</option><option value="PM">PM</option></select></div></div><label><span>Child name</span><input id="scheduleChild" type="text" placeholder="Child name" required></label><div class="age-field"><span class="age-label">Age</span><div class="age-inputs"><label><input id="scheduleAgeYears" type="number" min="0" max="12" placeholder="0"><small>Years</small></label><label><input id="scheduleAgeMonths" type="number" min="0" max="11" placeholder="0"><small>Months</small></label></div></div></div><label class="schedule-note"><span>Notes</span><textarea id="scheduleNotes" rows="2" placeholder="Anything the franchise should know"></textarea></label><button id="journeySaveScheduleTop" class="journey-primary journey-top-save" type="submit" form="scheduleForm" hidden>Book The Trial</button></div><div id="parentMessageFields" hidden><label class="schedule-note"><span>Message note</span><textarea id="parentMessageNote" rows="4" placeholder="Optional note about the message sent"></textarea></label><p class="message-help">The journey will move to Stage 1A as an active conversation.</p></div><div id="directEnrollFields" hidden><label class="schedule-note"><span>Enrollment note</span><textarea id="directEnrollNote" rows="4" placeholder="Anything we should record about this enrollment?"></textarea></label><div id="directEnrollError" class="waiting-block" hidden></div><p class="message-help">This will move the parent directly to Stage 5 Enrollment.</p></div><button id="saveScheduleButton" class="journey-primary" type="submit" form="scheduleForm">Save Schedule</button></form></section><section id="handoffCard" class="journey-action-card" hidden><div class="journey-action-head"><div><p id="handoffKicker" class="section-kicker">Franchise Handoff</p><h3 id="handoffTitle">Free Trial Scheduled</h3></div><span id="handoffStatus" class="journey-action-badge">Ready to send</span></div><div class="journey-saved-state" id="scheduleSavedNotice"><strong>✓ Schedule Saved</strong><p id="scheduleSavedHelp">The appointment is recorded. Next, confirm the details with the parent and send them to the franchise.</p></div><div class="scheduled-summary"><strong id="scheduledWhen"></strong><span id="scheduledWhere"></span></div><button id="handoffDetailsToggle" class="journey-accordion-toggle" type="button" aria-expanded="false" hidden><span id="handoffDetailsLabel">Free Trial Details</span><span class="journey-accordion-chevron">⌄</span></button><div id="copyMessageBlock" class="copy-message" hidden><pre id="franchiseMessage"></pre></div><div id="parentConfirmationBlock" class="parent-confirmation-block" hidden><strong>★ Parent confirmation not recorded</strong><p id="parentConfirmationExplanation">Send the confirmed details to the parent before the franchise handoff.</p><button id="shareParentConfirmation" class="journey-primary" type="button">Share Confirmation</button><small id="parentConfirmationMessage"></small></div><div id="franchiseHandoffActions" class="handoff-actions"><button id="copyFranchiseMessage" class="secondary-button" type="button">Copy Message</button><button id="markFranchiseSent" class="journey-primary" type="button">Mark as Sent</button></div><div id="waitingBlock" class="waiting-block" hidden><span>Expected franchise update</span><strong id="expectedUpdateTime">—</strong><p>The journey stays Scheduled until the visit or trial has happened.</p></div><div id="franchiseResultBlock" class="waiting-block" hidden><span>Franchise result</span><strong>What happened with the visit / trial?</strong><label class="schedule-note"><span>Franchise note</span><textarea id="franchiseResultNote" rows="2" placeholder="What did the franchise report?"></textarea></label><div class="handoff-actions"><button class="journey-primary franchise-result-button" data-result="enrolled" type="button">Enroll</button><button class="secondary-button franchise-result-button" data-result="interested" type="button">Interested</button><button class="secondary-button franchise-result-button" data-result="no_show" type="button">No Show</button><button class="secondary-button franchise-result-button" data-result="cancelled" type="button">Cancelled</button><button class="secondary-button franchise-result-button" data-result="not_interested" type="button">Not Interested</button></div><div id="franchiseResultError" class="waiting-block" hidden></div></div><div id="stage2UpdateBlock" class="waiting-block"><span id="appointmentActionLabel">Update appointment</span><div class="handoff-actions"><button id="rescheduleAppointment" class="secondary-button" type="button">Reschedule</button><button id="cancelAppointment" class="secondary-button" type="button">Cancel Appointment</button></div><form id="rescheduleForm" class="schedule-form" hidden><div class="schedule-grid"><label><span>Session</span><select id="rescheduleSession" required><option value="0">None</option></select></label><label><span>Date</span><input id="rescheduleDate" type="date" required></label><div class="time-field"><span>Time</span><div class="time-selects"><select id="rescheduleHour" aria-label="Hour"></select><span class="time-colon">:</span><select id="rescheduleMinute" aria-label="Minute"></select><select id="reschedulePeriod" aria-label="AM or PM"><option value="AM">AM</option><option value="PM">PM</option></select></div></div></div><label class="schedule-note"><span>Note</span><textarea id="rescheduleNote" rows="2" placeholder="Reason or anything the franchise should know"></textarea></label><div class="handoff-actions"><button id="cancelReschedule" class="secondary-button" type="button">Cancel</button><button class="journey-primary" type="submit">Save New Schedule</button></div></form><form id="cancelAppointmentForm" class="schedule-form" hidden><label class="schedule-note"><span>Cancellation note</span><textarea id="cancelAppointmentNote" rows="2" placeholder="Why was the appointment cancelled?" required></textarea></label><div class="handoff-actions"><button id="backCancelAppointment" class="secondary-button" type="button">Back</button><button id="confirmCancelAppointment" class="journey-primary" type="submit" form="cancelAppointmentForm">Confirm Cancel</button></div></form><div id="notInterestedAction" class="handoff-actions" hidden><button id="stage4EnrolledButton" class="journey-primary" type="button">Enrolled</button><button id="stage4RescheduleButton" class="secondary-button" type="button">Reschedule</button><button id="followUpLaterButton" class="secondary-button" type="button">Update Parent Status</button><button id="notInterestedButton" class="secondary-button" type="button">No Longer Interested</button></div><form id="enrolledForm" class="schedule-form" hidden><label class="schedule-note"><span>Enrollment note</span><textarea id="enrolledNote" rows="2" placeholder="Anything we should record about this enrollment?"></textarea></label><div class="handoff-actions"><button id="backEnrolled" class="secondary-button" type="button">Back</button><button class="journey-primary" type="submit">Confirm Enrolled</button></div></form><form id="followUpLaterForm" class="schedule-form" hidden><label class="schedule-note"><span>Parent status</span><select id="followUpDecisionStatus" required><option value="parent_deciding">Parent Deciding</option><option value="awaiting_parent_reply">Awaiting Parent Reply</option><option value="visit_planned">Visit Planned</option></select></label><div class="follow-up-day-choices" role="group" aria-label="Quick follow-up date"><span>Next check-in</span><div class="follow-up-day-buttons"><button type="button" data-follow-up-days="1">1 day</button><button type="button" data-follow-up-days="2">2 days</button><button type="button" data-follow-up-days="3">3 days</button><button type="button" data-follow-up-days="5">5 days</button><button type="button" data-follow-up-days="7">7 days</button></div></div><div class="schedule-grid"><label><span>Follow-up date</span><input id="followUpDate" type="date" required></label><div class="time-field"><span>Time</span><div class="time-selects"><select id="followUpHour" aria-label="Hour"></select><span class="time-colon">:</span><select id="followUpMinute" aria-label="Minute"></select><select id="followUpPeriod" aria-label="AM or PM"><option value="AM">AM</option><option value="PM">PM</option></select></div></div></div><label class="schedule-note"><span>Note</span><textarea id="followUpNote" rows="2" placeholder="What should we remember for the follow-up?" required></textarea></label><div class="handoff-actions"><button id="backFollowUpLater" class="secondary-button" type="button">Back</button><button class="journey-primary" type="submit">Save Status</button></div></form><form id="notInterestedForm" class="schedule-form" hidden><label class="schedule-note"><span>Note</span><textarea id="notInterestedNote" rows="2" placeholder="Why is the parent no longer interested?" required></textarea></label><div class="handoff-actions"><button id="backNotInterested" class="secondary-button" type="button">Back</button><button class="journey-primary" type="submit">Confirm No Longer Interested</button></div></form></div></section><section id="enrollmentActionCard" class="journey-action-card" hidden><div class="journey-action-head"><div><p class="section-kicker">Enrollment</p><h3>Enrolled</h3></div><span class="journey-action-badge">Stage 5</span></div><div class="scheduled-summary"><strong id="enrollmentReportedWhen">—</strong><span id="enrollmentReportedWhere"></span></div><div class="copy-message"><pre id="enrollmentReportedNote">—</pre></div><div class="handoff-actions"><button id="undoEnrollmentButton" class="secondary-button" type="button">Undo Enrollment</button></div><div id="undoEnrollmentConfirm" class="schedule-form" hidden><label class="schedule-note"><span>Reason for undo</span><textarea id="undoEnrollmentNote" rows="2" placeholder="Why is this enrollment being undone?" required></textarea></label><div id="undoEnrollmentError" class="waiting-block" hidden></div><div class="handoff-actions"><button id="cancelUndoEnrollment" class="secondary-button" type="button">Cancel</button><button id="confirmUndoEnrollment" class="journey-primary" type="button">Confirm Undo</button></div></div></section></div><div id="journeyActionDock" class="journey-action-dock" aria-label="Journey actions">
  <div id="stage1DockActions" class="journey-dock-group" data-stage="inquiry"></div>
  <div id="stage2DockActions" class="journey-dock-group journey-dock-grid-4" data-stage="scheduled" hidden>
    <div id="stage2DockCopy" class="journey-dock-slot"></div><div id="stage2DockSend" class="journey-dock-slot"></div><div id="stage2DockReschedule" class="journey-dock-slot"></div><div id="stage2DockCancel" class="journey-dock-slot"></div>
  </div>
  <div id="stage3DockActions" class="journey-dock-group journey-dock-grid-6" data-stage="awaiting-outcome" hidden></div>
  <div id="stage4DockActions" class="journey-dock-group" data-stage="followup" hidden></div>
  <div id="stage5DockActions" class="journey-dock-group journey-dock-grid-4" data-stage="enrollment" hidden>
    <div class="journey-dock-slot"></div><div class="journey-dock-slot"></div><div class="journey-dock-slot"></div><div id="stage5DockUndo" class="journey-dock-slot"></div>
  </div>
</div><div class="journey-history-scroll"><section class="journey-timeline-section"><div class="journey-action-head"><div><p class="section-kicker">History</p><h3>Journey Timeline</h3></div></div><div id="journeyTimeline" class="journey-timeline"></div></section></div></aside>`;
  document.body.appendChild(host);
  /*   Prominent, sequential franchise handoff; the two old dock buttons remain wired but hidden */
  const franchiseNextAction=document.createElement('div');
  franchiseNextAction.id='journeyFranchiseNextAction';franchiseNextAction.hidden=true;franchiseNextAction.className='journey-franchise-next-action';
  franchiseNextAction.innerHTML='<span class="journey-franchise-next-kicker">NEXT STEP</span><button id="journeySendToFranchise" type="button">Send to Franchise</button><p id="journeyFranchiseNextInstruction" role="status">Copy the booking details and send them in the franchise chat.</p><div id="journeyFranchiseSentDetail" hidden><div class="journey-franchise-sent-row"><strong>✓ Sent to Franchise</strong><button id="journeyFranchiseCopyAgain" type="button">Copy Message</button></div><p id="journeyFranchiseSentInfo" role="status">The franchise notification is recorded. You can copy the message again whenever needed.</p></div>';
  document.querySelector('#handoffCard .scheduled-summary').after(franchiseNextAction);
  const franchiseNextStyles=document.createElement('style');
  franchiseNextStyles.textContent='#journeyFranchiseNextAction{margin:13px 0 15px;padding:13px 15px;border:1px solid #dfc58c;border-radius:11px;background:#fff8e8}#journeyFranchiseNextAction[hidden]{display:none!important}#journeyFranchiseNextAction .journey-franchise-next-kicker{display:block;margin-bottom:8px;font-size:10px;font-weight:800;letter-spacing:.08em;color:#856127}#journeySendToFranchise{display:block;width:100%;min-height:49px;border:1px solid #b98428;border-radius:9px;background:#e7b85f;color:#322612;font-size:14px;font-weight:800;cursor:pointer}#journeySendToFranchise:hover:not(:disabled){background:#dba747}#journeySendToFranchise:disabled{opacity:.55;cursor:not-allowed}#journeyFranchiseNextInstruction{margin:9px 0 0;font-size:11px;line-height:1.55;color:#725c36}#stage2DockCopy,#stage2DockSend{display:none!important}#stage2DockActions{grid-template-columns:repeat(2,minmax(0,1fr))!important}';
  franchiseNextStyles.textContent+='#journeyFranchiseNextAction.is-sent{border-color:#b6d5c5;background:#edf6ef}#journeyFranchiseNextAction.is-sent .journey-franchise-next-kicker,#journeyFranchiseNextAction.is-sent #journeySendToFranchise,#journeyFranchiseNextAction.is-sent #journeyFranchiseNextInstruction{display:none!important}#journeyFranchiseSentDetail[hidden]{display:none!important}.journey-franchise-sent-row{display:flex;gap:12px;flex-wrap:wrap;align-items:center;justify-content:space-between}.journey-franchise-sent-row strong{font-size:14px;color:#285a48}#journeyFranchiseCopyAgain{padding:7px 12px;min-height:32px;border:1px solid #abc7b8;border-radius:8px;background:#fff;color:#35624e;font-size:11px;font-weight:750;cursor:pointer}#journeyFranchiseCopyAgain:hover:not(:disabled){background:#e4f2e9}#journeyFranchiseSentInfo{font-size:12px;line-height:1.5;color:#456a55;margin:8px 0 0}';
  document.head.appendChild(franchiseNextStyles);
  const scheduleUxStyles=document.createElement('style');scheduleUxStyles.textContent='#journeySaveScheduleTop{background:#376c59;color:#fff;border-color:#376c59;padding:11px 18px;white-space:normal;text-align:center;min-height:43px}#journeySaveScheduleTop:hover:not(:disabled){background:#295643}#journeySaveScheduleTop[hidden],#journeyFillSchedule[hidden],#saveScheduleButton[hidden]{display:none!important}.journey-saved-state{margin:12px 0;padding:13px 15px;border:1px solid #b6d5c5;border-radius:11px;background:#edf6ef;color:#285a48}.journey-saved-state strong{font-size:14px}.journey-saved-state p{margin:5px 0 0;font-size:12px;line-height:1.5}.journey-schedule-feedback{margin:10px 0;color:#914a32;font-size:12px;font-weight:650;line-height:1.5}.journey-schedule-feedback[hidden]{display:none!important}';scheduleUxStyles.textContent+='#scheduleActionCard .visit-type-control{display:flex!important;gap:0}#scheduleActionCard .visit-type-control label{width:100%;flex:1}#scheduleActionCard .visit-type-control label:not(:has(input[value="message"])){display:none!important}#scheduleActionCard .visit-type-control label[hidden]{display:none!important}#stage1DockActions #saveScheduleButton{display:none!important}';scheduleUxStyles.textContent+='.journey-awaiting-parent-form{padding:15px 16px;border:1px solid #d5e1db;border-radius:11px;background:#f3f7f4;color:#345d4e}.journey-awaiting-parent-form[hidden],#scheduleAppointmentFields[hidden]{display:none!important}.journey-awaiting-parent-form strong{font-size:14px}.journey-awaiting-parent-form p{margin:7px 0 0;font-size:12px;line-height:1.6;color:#587368}';scheduleUxStyles.textContent+='.journey-panel[data-stage="inquiry-followup"] #scheduleActionCard .visit-type-control{display:none!important}';scheduleUxStyles.textContent+='#journeyFillSchedule{display:none!important}.journey-panel[data-schedule-ready="true"] #scheduleActionCard .visit-type-control label:has(input[value="trial"]),.journey-panel[data-schedule-ready="true"] #scheduleActionCard .visit-type-control label:has(input[value="visit"]){display:flex!important}.journey-panel[data-stage="inquiry-followup"][data-schedule-ready="true"] #scheduleActionCard .visit-type-control{display:flex!important}';scheduleUxStyles.textContent+='#scheduleActionCard .visit-type-control{display:none!important}.journey-panel[data-schedule-ready="true"] #scheduleActionCard .visit-type-control{display:flex!important}#scheduleActionCard .visit-type-control label:has(input[value="message"]){display:none!important}#scheduleActionCard>.journey-action-head[hidden],#scheduleAwaitingParentForm[hidden]{display:none!important}';document.head.appendChild(scheduleUxStyles);
  /*   reserved third workspace column for human-reviewed response suggestions*/
  const assistance=document.createElement('aside');
  assistance.className='journey-assistance';
  assistance.setAttribute('aria-label','Reply assistance');
  assistance.innerHTML=`<div class="journey-assistance-head" style="justify-content:space-between;gap:10px"><h3>Reply Assistant</h3><div id="journeyAiCost" style="display:flex;flex-direction:column;align-items:flex-end;gap:1px;min-width:0;text-align:right;line-height:1.1" title="Estimated lifetime AI cost for this conversation"><span id="journeyAiCostValue" style="font-size:11px;font-weight:800;font-variant-numeric:tabular-nums;white-space:nowrap">AI Cost · —</span><span id="journeyAiTurnCount" style="font-size:9px;font-weight:600;opacity:.75;white-space:nowrap">—</span></div></div>
  <div class="journey-assistance-body">
    <section class="journey-assistance-section journey-assistance-editor-section">
      <div class="journey-reply-heading"><div class="journey-reply-heading-main"><h4 id="journeyReplyModeLabel">Suggested reply</h4><button id="journeyReplyWriteOwn" class="journey-reply-own-toggle journey-reply-toggle" type="button" aria-pressed="false">Write my own</button></div><div class="journey-reply-emoji-wrap"><button id="journeyReplyEmojiToggle" class="journey-reply-emoji-toggle" type="button" aria-label="Insert emoji" aria-expanded="false" aria-controls="journeyReplyEmojiMenu" title="Add emoji">😊 <span aria-hidden="true">▾</span></button><div id="journeyReplyEmojiMenu" class="journey-reply-emoji-menu" role="group" aria-label="Choose an emoji" hidden><button type="button" data-emoji="😊" aria-label="Smiling face">😊</button><button type="button" data-emoji="❤️" aria-label="Red heart">❤️</button><button type="button" data-emoji="🥰" aria-label="Smiling face with hearts">🥰</button><button type="button" data-emoji="👍" aria-label="Thumbs up">👍</button><button type="button" data-emoji="🎉" aria-label="Celebration">🎉</button></div></div><button id="journeyReplyLanguage" class="journey-reply-toggle journey-reply-language-toggle" type="button" value="taglish">Taglish</button></div>
      <p id="journeyReplyMatchLabel" class="journey-reply-match-label"></p>
      <textarea id="journeyAssistanceReplyText" rows="8" maxlength="3000" placeholder="" aria-label="Editable reply to parent"></textarea>
      <details id="journeyReplyTimeDetails" class="journey-reply-time-details"><summary>Use original date &amp; time <span>For messages entered later</span></summary>
        <div class="journey-time-override-row" role="group" aria-label="Outgoing message original time"><input id="journeyReplyOriginalDate" type="date" aria-label="Outgoing message date"><span class="journey-time-entry"><input id="journeyReplyOriginalHour" type="text" inputmode="numeric" maxlength="2" placeholder="Hr" aria-label="Hour 1 to 12"><span class="journey-time-colon">:</span><input id="journeyReplyOriginalMinute" type="text" inputmode="numeric" maxlength="2" placeholder="Min" aria-label="Minute 0 to 59"><button id="journeyReplyOriginalPeriod" type="button" class="journey-time-period" aria-label="Toggle AM PM" aria-pressed="false">AM</button><input id="journeyReplyOriginalTime" type="hidden"></span><button id="journeyReplyTimeClear" type="button" class="journey-time-clear" title="Clear date/time to use now" aria-label="Clear outgoing date and time">×</button></div>
      </details>
      <button id="journeyReplyCopyRecord" class="journey-primary journey-reply-copy-record" type="button" disabled>Copy &amp; Record Sent</button>
      <p id="journeyReplyAssistStatus" class="journey-reply-assist-status" role="status"></p>
    </section>
    <section class="journey-assistance-section journey-reply-library"><h4>Alternative replies</h4><div id="journeyReplyAlternatives" class="journey-reply-alternatives-window" role="region" aria-label="Alternative approved replies"></div></section>
  </div>`;
  document.getElementById('journeyPanel').appendChild(assistance);
  /*   Preserve AI cost visibility in the main journey header after removing the sidebar. */
  document.querySelector('#journeyPanel .journey-panel-head-actions').prepend(document.getElementById('journeyAiCost'));
  /*   Large, unmistakable activity indicator while Luna–Terra prepares the reply */
  const aiBusyStyles=document.createElement('style');
  aiBusyStyles.textContent=`.journey-panel .journey-assistance{position:relative}.journey-ai-busy-overlay{position:absolute;inset:0;z-index:12;display:grid;place-items:center;padding:20px;background:rgba(250,249,245,.85);backdrop-filter:blur(3px);border-radius:12px}.journey-ai-busy-overlay[hidden]{display:none!important}.journey-ai-busy-card{width:100%;max-width:265px;display:flex;flex-direction:column;align-items:center;gap:15px;padding:28px 15px;background:rgba(255,255,255,.94);border:1px solid #cddcd3;box-shadow:0 14px 40px rgba(40,70,58,.14);border-radius:18px;text-align:center}.journey-ai-bird-stage{position:relative;width:120px;height:124px;display:grid;place-items:center}.journey-ai-bird{display:block;width:110px;height:110px;transform-origin:50% 85%;animation:journey-ai-bird-bounce 1.2s ease-in-out infinite;filter:drop-shadow(0 3px 2px rgba(40,90,70,.12))}.journey-ai-bird-shadow{position:absolute;left:30px;bottom:4px;width:60px;height:10px;background:rgba(55,95,75,.14);border-radius:50%;filter:blur(3px);animation:journey-ai-bird-shadow 1.2s ease-in-out infinite}.journey-ai-busy-heading{font-size:15px;line-height:1.4;font-weight:800;color:#315d50}.journey-ai-busy-detail{font-size:11px;line-height:1.5;color:#687d73}@keyframes journey-ai-bird-bounce{0%,100%{transform:translateY(4px) scaleY(.98)}50%{transform:translateY(-16px) scaleY(1.01)}}@keyframes journey-ai-bird-shadow{0%,100%{transform:scale(1);opacity:.9}50%{transform:scale(.7);opacity:.45}}@media(prefers-reduced-motion:reduce){.journey-ai-bird,.journey-ai-bird-shadow{animation:none}}`;
  aiBusyStyles.textContent+='.journey-panel .ai-draft-bird{width:82px;height:89px;margin:0 auto 6px}.journey-panel .ai-draft-bird .journey-ai-bird{width:76px;height:76px}.journey-panel .ai-draft-bird .journey-ai-bird-shadow{left:20px;bottom:4px;width:42px;height:8px}';
  document.head.appendChild(aiBusyStyles);
  const aiBusyOverlay=document.createElement('div');
  aiBusyOverlay.className='journey-ai-busy-overlay';
  aiBusyOverlay.hidden=true;
  aiBusyOverlay.setAttribute('role','status');
  aiBusyOverlay.setAttribute('aria-live','polite');
  aiBusyOverlay.innerHTML='<div class="journey-ai-busy-card"><span class="journey-ai-bird-stage" aria-hidden="true"><span class="journey-ai-bird-shadow"></span><svg class="journey-ai-bird" viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg"><path d="M47 97V108M73 97V108" stroke="#d89435" stroke-width="4" stroke-linecap="round"/><path d="M38 110H55M65 110H82" stroke="#dc9839" stroke-width="4" stroke-linecap="round"/><path d="M59 27C47 24 43 17 47 9C57 9 63 17 62 27Z" fill="#a2c93f"/><path d="M61 27C60 17 66 7 76 8C79 17 69 25 61 27Z" fill="#45b975"/><ellipse cx="60" cy="64" rx="35" ry="40" fill="#83d1c7"/><ellipse cx="28" cy="68" rx="14" ry="19" fill="#28acd1"/><ellipse cx="92" cy="68" rx="14" ry="19" fill="#28acd1"/><path d="M21 64Q28 71 35 63M21 74Q28 81 35 73M85 63Q92 71 99 64M85 73Q92 81 99 74" fill="none" stroke="#65cce2" stroke-width="2.7" stroke-linecap="round"/><ellipse cx="60" cy="80" rx="23" ry="22" fill="#fff5df"/><circle cx="45" cy="45" r="5.5" fill="#284e45"/><circle cx="75" cy="45" r="5.5" fill="#284e45"/><circle cx="46.8" cy="43" r="1.7" fill="#fff"/><circle cx="76.8" cy="43" r="1.7" fill="#fff"/><circle cx="37" cy="55" r="6.5" fill="#f9aaa0"/><circle cx="83" cy="55" r="6.5" fill="#f9aaa0"/><path d="M50 56Q60 49 70 56L60 67Z" fill="#ffc449"/><path d="M54 58Q60 56 66 58L60 63Z" fill="#eb7d46"/><path d="M45 84Q60 60 75 84" fill="none" stroke="#f39b8f" stroke-width="4.4" stroke-linecap="round"/><path d="M49 84Q60 68 71 84" fill="none" stroke="#efc35a" stroke-width="4.4" stroke-linecap="round"/><path d="M53 84Q60 76 67 84" fill="none" stroke="#45b6d2" stroke-width="4.4" stroke-linecap="round"/><path d="M60 94C53 89 54 85 58 85C59 85 60 86 60 87C62 84 67 85 67 89C67 91 63 94 60 96Z" fill="#f18d84"/></svg></span><strong class="journey-ai-busy-heading">I\'m flying as fast as I can!</strong></div>';
  assistance.appendChild(aiBusyOverlay);
  const aiBusyHeading=aiBusyOverlay.querySelector('.journey-ai-busy-heading');
  function setAiBusy(value){if(value){let adminName='Admin';try{const signedInAdmin=JSON.parse(localStorage.getItem('ads_journey_user')||'{}')||{};const name=String(signedInAdmin.first_name||signedInAdmin.name||signedInAdmin.full_name||'').trim();if(name)adminName=name.split(/\s+/)[0];}catch(_){}aiBusyHeading.textContent=adminName+", I'm flying as fast as I can!";}const visible=Boolean(value)&&aiBirdStages.has(panel.dataset.stage);aiBusyOverlay.hidden=!visible;assistance.setAttribute('aria-busy',String(visible));}
  /*   Display the running conversation cost from the existing journey detail response*/
  /*   The parent header shows only identity, branch and known child/Facebook details. */
  /*   Direct Messenger replies require a sender ID and an open parent-message window. */
  let messengerLastParentAt=0,messengerWindowTimer=null;
  function canPostToMessenger(){const now=Date.now();return /^\d+$/.test(String(panel.dataset.facebookSenderId||'').trim())&&messengerLastParentAt>0&&messengerLastParentAt<=now&&now<messengerLastParentAt+86400000;}
  function setMessengerLastParentAt(value){messengerLastParentAt=Number(value)||0;clearTimeout(messengerWindowTimer);messengerWindowTimer=null;refreshMessengerPostAvailability();const remaining=messengerLastParentAt+86400000-Date.now();if(messengerLastParentAt>0&&remaining>0&&remaining<=86400000)messengerWindowTimer=setTimeout(refreshMessengerPostAvailability,remaining+10);}
  function refreshMessengerPostAvailability(){
    const allowed=canPostToMessenger();
    conversationList.querySelectorAll('button[data-inline-ai-action="post"],button[data-stage4-draft-action="post"],button[data-appointment-action="post"]').forEach(button=>{button.hidden=!allowed;button.style.display=allowed?'':'none';});
    if(!replySending&&(panel.dataset.messageRoute==='service'||isManualParentFormDraft()))replyCopyRecord.textContent=allowed?'Send to Messenger':'Copy & Record Sent';
  }
  function setJourneyHeaderDetails(inquiry={},childName){
    const parentName=String(inquiry.facebook_name||'').trim();
    if(parentName){demo.facebookName=parentName;document.getElementById('journeyParentName').textContent=parentName;}
    document.getElementById('journeyLocation').textContent=demo.location||'';
    if(Object.prototype.hasOwnProperty.call(inquiry,'facebook_sender_id')){
      const facebookId=String(inquiry.facebook_sender_id||'').trim();
      panel.dataset.facebookSenderId=facebookId;
      document.getElementById('journeyFacebookId').textContent='Facebook ID: '+(facebookId||'—');
      refreshMessengerPostAvailability();
    }
    if(childName!==undefined)document.getElementById('journeyChildName').textContent='Child: '+(String(childName||'').trim()||'—');
  }
  function renderConversationAiCost(journey){
    const cost=Number(journey?.ai_total_cost_php),turns=Number(journey?.ai_turn_count);
    const valid=journey&&journey.ai_total_cost_php!=null&&journey.ai_turn_count!=null&&Number.isFinite(cost)&&Number.isFinite(turns);
    document.getElementById('journeyAiCostValue').textContent=valid?'AI Cost · ₱'+cost.toFixed(2):'AI Cost · —';
    document.getElementById('journeyAiTurnCount').textContent=valid?turns+' AI '+(turns===1?'exchange':'exchanges'):'';
  }
  /*   Stage 1 message classification — shared Sales and Service conversation*/
  const routeButton=document.createElement('button');routeButton.type='button';routeButton.id='journeyMessageRouteButton';routeButton.hidden=true;routeButton.disabled=true;routeButton.textContent='Checking route…';document.querySelector('#journeyPanel .journey-panel-head-actions').insertBefore(routeButton,document.getElementById('journeyQuickGuideButton'));
  const serviceResolveButton=document.createElement('button');serviceResolveButton.type='button';serviceResolveButton.className='secondary-button';serviceResolveButton.hidden=true;serviceResolveButton.textContent='Mark Resolved';routeButton.after(serviceResolveButton);
  let serviceResolving=false;
  const manualParentFormButton=document.createElement('button');manualParentFormButton.id='journeyCreateParentForm';manualParentFormButton.type='button';manualParentFormButton.className='secondary-button';manualParentFormButton.textContent='Create Parent Form';manualParentFormButton.hidden=true;manualParentFormButton.style.display='none';routeButton.after(manualParentFormButton);
  let manualParentFormRequest=null;
  function syncManualParentFormButton(){const eligible=panel.classList.contains('open')&&panel.dataset.messageRoute==='sales'&&['inquiry','inquiry-followup'].includes(panel.dataset.stage);manualParentFormButton.hidden=!eligible;manualParentFormButton.style.display=eligible?'':'none';manualParentFormButton.disabled=!eligible||!lockOwned||lockPending||lockJourneyId!==Number(demo.journeyId)||Boolean(manualParentFormRequest)||replySending;manualParentFormButton.textContent=manualParentFormRequest?'Creating Form…':'Create Parent Form';}
  function syncServiceResolveButton(){const eligible=panel.dataset.messageRoute==='service'&&['inquiry','inquiry-follow-up-pending'].includes(panel.dataset.stage);serviceResolveButton.hidden=!eligible;serviceResolveButton.style.display=eligible?'':'none';serviceResolveButton.disabled=!eligible||!lockOwned||lockPending||lockJourneyId!==Number(demo.journeyId)||serviceResolving;syncManualParentFormButton();}
  serviceResolveButton.addEventListener('click',async()=>{const id=Number(demo.journeyId);if(serviceResolveButton.disabled||serviceResolveButton.hidden||!id)return;if(!await showChangeDialog('Mark Service Resolved','This conversation will leave the active queue without another follow-up.',false,'Mark Resolved'))return;if(Number(demo.journeyId)!==id||!panel.classList.contains('open')||serviceResolveButton.disabled||serviceResolveButton.hidden||!lockOwned||lockPending||lockJourneyId!==id)return;serviceResolving=true;syncServiceResolveButton();try{const response=await fetch(API+'/ad_journey_service_resolve',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify({journey_id:id})});const data=await response.json().catch(()=>({}));if(!response.ok||data.success!==true)throw Error(data.message||data.error||'Unable to resolve conversation.');usageEvent('service_resolved',{module:'journey_panel',action:'resolve',journey_id:id,franchise_id:demo.franchiseId||0,message_route:'service',stage:panel.dataset.stage});if(Number(demo.journeyId)===id)close();window.dispatchEvent(new Event('ads-reply-attention-refresh-request'));if(typeof loadBoard==='function')await loadBoard();}catch(error){await showChangeDialog('Unable to resolve conversation',error.message||'Please try again.',false,'Close',true);}finally{serviceResolving=false;syncServiceResolveButton();}});
  const routeStyle=document.createElement('style');routeStyle.textContent='#journeyMessageRouteButton{border:1px solid #b3cfc2;background:#f1f8f4;color:#2a5c48;border-radius:9px;padding:7px 10px;font-size:11px;font-weight:800;white-space:nowrap;cursor:pointer}#journeyMessageRouteButton[data-route="unclassified"]{border-color:#d5ac69;background:#fff2d9;color:#805614}#journeyMessageRouteButton[data-route="service"]{border-color:#a8c9d0;background:#edf7f9;color:#325e69}#journeyMessageRouteButton[hidden],.journey-route-overlay[hidden]{display:none!important}.journey-route-overlay{position:fixed;inset:0;z-index:160;background:transparent;display:grid;place-items:center start;padding:20px 28px;backdrop-filter:none}.journey-route-dialog{width:min(440px,95vw);background:#fcfdfb;border:1px solid #d3e0d8;border-radius:16px;box-shadow:0 25px 80px rgba(16,46,32,.24);padding:23px;color:#283d33}.journey-route-dialog h3{font-size:18px;margin:0 0 7px}.journey-route-dialog p{font-size:12px;line-height:1.5;color:#5b7365;margin:0 0 16px}.journey-route-dialog label{display:block;font-size:12px;font-weight:750}.journey-route-dialog input[type="text"]{display:block;width:100%;box-sizing:border-box;margin:7px 0 16px;padding:10px 12px;border:1px solid #b9d1c4;border-radius:8px;background:white;color:#273d33;font-size:13px}.journey-route-choices{display:grid;grid-template-columns:1fr 1fr;gap:9px;margin:8px 0 18px}.journey-route-choices label{border:1px solid #d1dfd7;border-radius:10px;padding:11px;background:white;cursor:pointer;line-height:1.5}.journey-route-choices label:has(input:checked){border-color:#5d9878;background:#eef8f1}.journey-route-choices input{margin:0 5px 0 0}.journey-route-choices small{display:block;font-size:10px;color:#648070;margin:4px 0 0 21px;font-weight:500}.journey-route-actions{display:flex;justify-content:flex-end;gap:9px}.journey-route-actions button{border-radius:9px;padding:10px 14px;font-size:12px;font-weight:750;cursor:pointer}.journey-route-actions button[type="submit"]{background:#376c59;color:white;border:1px solid #376c59}.journey-route-actions button[type="button"]{background:#fff;color:#375746;border:1px solid #c6d8cc}.journey-route-error{color:#a5402c!important;margin:0 0 10px!important;min-height:0}';document.head.appendChild(routeStyle);
  const routeOverlay=document.createElement('div');routeOverlay.className='journey-route-overlay';routeOverlay.hidden=true;routeOverlay.innerHTML='<form class="journey-route-dialog" role="dialog" aria-modal="true" aria-labelledby="journeyRouteTitle"><h3 id="journeyRouteTitle">Classify Messenger conversation</h3><p id="journeyRouteDescription">Identify this Facebook sender and choose how future messages should be handled.</p><label for="journeyRouteName">Facebook name<input id="journeyRouteName" type="text" maxlength="180" placeholder="Enter the name shown in Messenger" required autocomplete="off"></label><label>Conversation type</label><div class="journey-route-choices"><label><input type="radio" name="journeyRouteChoice" value="sales" required>Sales<small>Luna–Terra enabled</small></label><label><input type="radio" name="journeyRouteChoice" value="service">Service<small>Admin-written replies; no AI</small></label></div><p class="journey-route-error" id="journeyRouteError" role="alert"></p><div class="journey-route-actions"><button type="button" id="journeyRouteCancel">Cancel</button><button type="submit" id="journeyRouteSave">Save Classification</button></div></form>';document.body.appendChild(routeOverlay);
  const routeForm=routeOverlay.querySelector('form'),routeName=routeOverlay.querySelector('#journeyRouteName'),routeError=routeOverlay.querySelector('#journeyRouteError'),routeSave=routeOverlay.querySelector('#journeyRouteSave');
  let routeRequest=0,routeDetails=null,routeKind='sales',routeSaving=false,firstSalesAiPending=null;
  function renderRouteButton(){if(!routeDetails)return;routeButton.disabled=false;routeButton.dataset.route=routeKind;routeButton.textContent=routeKind==='unclassified'?'Needs Classification':routeKind==='service'?'Service · Change':'Sales · Change';panel.dataset.messageRoute=routeKind;syncRouteReplyEditor();}
  function showRouteDialog(){if(!routeDetails||routeSaving)return;routeError.textContent='';routeName.value=String(routeDetails.facebook_name||'').trim();routeForm.querySelectorAll('input[name="journeyRouteChoice"]').forEach(input=>{input.checked=input.value===routeKind;});routeOverlay.hidden=false;routeName.focus();}
  routeButton.addEventListener('click',showRouteDialog);
  routeOverlay.querySelector('#journeyRouteCancel').addEventListener('click',()=>{if(!routeSaving)routeOverlay.hidden=true;});
  routeOverlay.addEventListener('keydown',event=>{if(event.key==='Escape'&&!routeSaving){event.preventDefault();routeOverlay.hidden=true;}});
  async function loadMessageRouting(inquiryId,journeyId){
    const request=++routeRequest;routeDetails=null;routeButton.hidden=!inquiryId;routeButton.disabled=true;routeButton.textContent='Checking route…';delete routeButton.dataset.route;panel.dataset.messageRoute='loading';routeOverlay.hidden=true;
    if(!inquiryId)return;
    try{
      const response=await fetch(API+'/ad_messenger_route_get?ad_inquiry_id='+encodeURIComponent(inquiryId),{headers:{Authorization:'Bearer '+journeyToken},cache:'no-store'});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw Error(data.message||data.error||'Could not load conversation classification.');
      if(request!==routeRequest||Number(demo.journeyId)!==journeyId||!panel.classList.contains('open'))return;
      routeDetails=data;routeKind=data.needs_classification?'unclassified':String(data.message_route||'sales');renderRouteButton();
      if(data.needs_classification)showRouteDialog();
    }catch(error){if(request!==routeRequest||Number(demo.journeyId)!==journeyId)return;routeButton.textContent='Routing unavailable';routeButton.title=error.message||'Could not load classification';routeButton.disabled=true;}
  }
  routeForm.addEventListener('submit',async event=>{
    event.preventDefault();if(routeSaving||!routeDetails)return;
    const name=routeName.value.trim(),choice=routeForm.querySelector('input[name="journeyRouteChoice"]:checked')?.value;
    if(!name||!['sales','service'].includes(choice)){routeError.textContent='Enter the Facebook name and choose Sales or Service.';return;}
    const inquiryId=Number(routeDetails.ad_inquiry_id)||0,journeyId=Number(demo.journeyId)||0;routeSaving=true;routeSave.disabled=true;routeSave.textContent='Saving…';routeError.textContent='';
    try{
      let facebookPageId=String(routeDetails.facebook_page_id||'').trim(),facebookSenderId=String(routeDetails.facebook_sender_id||panel.dataset.facebookSenderId||'').trim();
      if(!/^\d+$/.test(facebookPageId)||!/^\d+$/.test(facebookSenderId)){
        const detailResponse=await fetch(API+'/ad_journey_detail?journey_id='+encodeURIComponent(journeyId),{headers:{Authorization:'Bearer '+journeyToken},cache:'no-store'});
        if(detailResponse.ok){
          const detail=await detailResponse.json().catch(()=>({})),inquiry=detail.inquiry||{};
          if(Number(inquiry.id)===inquiryId){
            if(!/^\d+$/.test(facebookPageId))facebookPageId=String(inquiry.facebook_page_id||'').trim();
            if(!/^\d+$/.test(facebookSenderId))facebookSenderId=String(inquiry.facebook_sender_id||'').trim();
          }
        }
      }
      if(!/^\d+$/.test(facebookSenderId))throw Error('Cannot classify this conversation: the Facebook sender ID is missing from its Xano inquiry record.');
      if(!/^\d+$/.test(facebookPageId))throw Error('Cannot classify this conversation: its Facebook Page ID is missing from Xano.');
      const response=await fetch(API+'/ad_messenger_route_save',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify({facebook_page_id:facebookPageId,facebook_sender_id:facebookSenderId,facebook_name:name,message_route:choice})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||data.success!==true)throw Error(data.message||data.error||'Could not save classification.');
      if(Number(demo.journeyId)!==journeyId||Number(panel.dataset.inquiryId)!==inquiryId)return;
      const previousRoute=routeKind;
      routeDetails={...routeDetails,facebook_name:name,message_route:choice,needs_classification:false};routeKind=choice;renderRouteButton();setJourneyHeaderDetails({facebook_name:name});routeOverlay.hidden=true;
      window.dispatchEvent(new CustomEvent('ads-messenger-route-updated',{detail:{journeyId,inquiryId,messageRoute:choice,facebookName:name}}));
      /*   A newly classified Sales conversation must process its existing parent message. */
      if(choice==='sales'&&previousRoute!=='sales')void processClassifiedSalesMessage(journeyId,inquiryId);
    }catch(error){routeError.textContent=error.message||'Unable to save classification.';}
    finally{routeSaving=false;routeSave.disabled=false;routeSave.textContent='Save Classification';}
  });
  async function processClassifiedSalesMessage(journeyId,inquiryId){
    const isCurrent=()=>Number(demo.journeyId)===journeyId&&Number(conversationInquiryId)===inquiryId&&panel.classList.contains('open');
    let startedAi=false;
    try{
      /*   Existing conversations may already have a reply; do not restart AI or show the bird for answered messages. */
      const check=await fetch(API+'/ad_messenger_conversation?ad_inquiry_id='+encodeURIComponent(inquiryId),{headers:{Authorization:'Bearer '+journeyToken},cache:'no-store'});
      if(!check.ok)throw Error('Unable to verify the latest parent message (HTTP '+check.status+').');
      const history=await check.json();
      const messages=Array.isArray(history.messages)?history.messages:(Array.isArray(history.messages?.items)?history.messages.items:(Array.isArray(history.messages?.records)?history.messages.records:[]));
      const timestamp=item=>Number(item.message_timestamp||item.created_at)||0;
      const lastParent=messages.filter(item=>item.direction==='inbound').sort((a,b)=>timestamp(b)-timestamp(a)||(Number(b.id)||0)-(Number(a.id)||0))[0];
      const lastReply=messages.filter(item=>item.direction==='outbound'||item.direction==='outgoing').sort((a,b)=>timestamp(b)-timestamp(a)||(Number(b.id)||0)-(Number(a.id)||0))[0];
      if(!lastParent||lastReply&&timestamp(lastReply)>=timestamp(lastParent))return;
      if(isCurrent()){
        startedAi=true;firstSalesAiPending={journeyId,inquiryId,startedAt:Date.now()};
        conversationFingerprint='';
        if(conversationLoading)conversationReloadQueued=true;else void loadMessengerConversation(inquiryId,false);
      }
      const response=await fetch(AI_PROCESS_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify({ad_journey_id:journeyId})});
      const envelope=await response.json().catch(()=>({})),data=envelope?.api_response||envelope;
      if(!response.ok||data?.success===false)throw Error(data?.message||data?.error||'Luna–Terra processing request failed (HTTP '+response.status+').');
    }catch(error){
      console.warn('Luna–Terra could not process the newly classified Sales conversation:',error);
      if(isCurrent())routeButton.title='Sales saved, but Luna–Terra could not prepare a reply: '+(error.message||'Unknown error');
    }finally{
      if(firstSalesAiPending?.journeyId===journeyId&&firstSalesAiPending?.inquiryId===inquiryId)firstSalesAiPending=null;
      if(isCurrent()){
        if(startedAi)window.dispatchEvent(new Event('ads-reply-attention-refresh-request'));
        conversationFingerprint='';
        if(conversationLoading)conversationReloadQueued=true;else void loadMessengerConversation(inquiryId,false);
      }
    }
  }
  /*   conversation and journey history switcher*/
  const rightColumn=document.querySelector('#journeyPanel .journey-history-scroll');
  const historySection=rightColumn.querySelector('.journey-timeline-section');
  const rightTabs=document.createElement('div');
  rightTabs.className='journey-right-tabs';
  rightTabs.setAttribute('role','tablist');
  rightTabs.setAttribute('aria-label','Inquiry details view');
  rightTabs.innerHTML='<button type="button" class="journey-right-tab" data-view="conversation" role="tab" aria-selected="true">Conversation</button><button type="button" class="journey-right-tab" data-view="history" role="tab" aria-selected="false">History</button>';
  const conversationView=document.createElement('section');
  conversationView.className='journey-right-view journey-conversation-view';
  conversationView.setAttribute('role','tabpanel');
  conversationView.innerHTML='<div class="journey-conversation-empty">Messenger conversation will appear here once the message API is connected.<br>Journey actions remain available on the left.</div>';
  historySection.classList.add('journey-right-view');
  historySection.setAttribute('role','tabpanel');
  rightColumn.prepend(rightTabs,conversationView);
  function setJourneyRightView(view){
    const showHistory=view==='history';
    conversationView.hidden=showHistory;
    historySection.hidden=!showHistory;
    rightTabs.querySelectorAll('[data-view]').forEach(button=>button.setAttribute('aria-selected',String(button.dataset.view===view)));
  }
  rightTabs.addEventListener('click',event=>{const button=event.target.closest('[data-view]');if(button)setJourneyRightView(button.dataset.view);});
  setJourneyRightView('conversation');
  /*   read-only Messenger conversation from Xano*/
  let conversationRequest=0;
  let conversationTimer=null;
  let conversationInquiryId=0;
  let conversationFingerprint='';
  let conversationLoading=false;
  let conversationFocusMessageId=0;
  let inlineAiDraft={turnId:0,text:'',editing:false,posting:false,busy:false,notice:''};
  let appointmentDraft={journeyId:0,scheduledAt:0,text:'',editing:false,busy:false,deleted:false,delivered:false,notice:''};
  let stage4Draft=null;
  const inlineAiHiddenTurns=new Set();
  /*   Keep successfully sent turns out of the pending AI row while dashboard attention synchronizes.*/
  const inlineAiSentKeys=new Set();
  let conversationReloadQueued=false;
  const CONVERSATION_REFRESH_MS=5000;
  const conversationList=document.createElement('div');
  conversationList.className='journey-conversation-list';
  conversationView.replaceChildren(conversationList);
  /*   Stage 1B shows actual message and scheduled follow-up dates above the conversation.*/
  const stage1bTiming=document.createElement('div');stage1bTiming.className='journey-stage1b-timing';stage1bTiming.hidden=true;
  stage1bTiming.innerHTML='<span><strong>Last parent message:</strong><time>—</time></span><span><strong>Next follow-up:</strong><time>—</time></span>';
  conversationView.prepend(stage1bTiming);
  const stage1bLastTime=stage1bTiming.querySelector('span:first-child time'),stage1bNextLabel=stage1bTiming.querySelector('span:last-child strong'),stage1bNextTime=stage1bTiming.querySelector('span:last-child time');
  let stage1bLastMessageAt=0,stage1bNextActionAt=0,stage1bFollowupSentAt=0,stage1bNextActionType='none';
  const stage1bDateTime=timestamp=>timestamp>0?new Date(timestamp).toLocaleString('en-US',{timeZone:'Asia/Manila',month:'short',day:'numeric',year:'numeric',hour:'numeric',minute:'2-digit'}):'—';
  function updateStage1bTiming(){
    const active=panel.dataset.stage==='inquiry-follow-up-pending'&&panel.classList.contains('open');stage1bTiming.hidden=!active;if(!active)return;
    stage1bLastTime.textContent=stage1bLastMessageAt?stage1bDateTime(stage1bLastMessageAt):'No messages recorded';
    stage1bNextLabel.textContent=stage1bFollowupSentAt?'Dormancy deadline:':stage1bNextActionType==='follow_up_parent'?'Next follow-up:':'Next scheduled action:';
    stage1bNextTime.textContent=(stage1bFollowupSentAt?stage1bFollowupSentAt+86400000:stage1bNextActionAt)?stage1bDateTime(stage1bFollowupSentAt?stage1bFollowupSentAt+86400000:stage1bNextActionAt):'Not scheduled';
  }
  /*   manual incoming Messenger capture — shared with Meta-backed conversation records*/
  const manualForm=document.createElement('form');
  manualForm.id='journeyManualMessageForm';
  manualForm.className='journey-manual-message-form';
  manualForm.innerHTML='<label for="journeyManualMessageText">Parent message from Messenger</label><textarea id="journeyManualMessageText" rows="2" maxlength="3000" placeholder="Paste the parent’s message here…" aria-label="Paste incoming parent message" required></textarea><div class="journey-time-override-row" role="group" aria-label="Parent message original time"><span class="journey-time-override-label" title="Leave blank to use current time">Use Other Date and Time</span><input id="journeyManualOriginalDate" type="date" aria-label="Parent message date"><span class="journey-time-entry"><input id="journeyManualOriginalHour" type="text" inputmode="numeric" maxlength="2" placeholder="Hr" aria-label="Hour 1 to 12"><span class="journey-time-colon">:</span><input id="journeyManualOriginalMinute" type="text" inputmode="numeric" maxlength="2" placeholder="Min" aria-label="Minute 0 to 59"><button id="journeyManualOriginalPeriod" type="button" class="journey-time-period" aria-label="Toggle AM PM" aria-pressed="false">AM</button><input id="journeyManualOriginalTime" type="hidden"></span><button id="journeyManualTimeClear" type="button" class="journey-time-clear" title="Clear date/time to use now" aria-label="Clear parent message date and time">×</button></div><div class="journey-manual-message-footer"><span id="journeyManualMessageStatus" role="status"></span><button id="journeyManualMessageSave" class="journey-primary" type="submit">Save Parent Message</button></div>';
  const manualDrawer=document.createElement('details');manualDrawer.id='journeyIncomingComposer';manualDrawer.className='journey-conversation-incoming-drawer';
  manualDrawer.innerHTML='<summary>Parent message from Messenger</summary>';
  manualDrawer.appendChild(manualForm);conversationView.appendChild(manualDrawer);
  /*   Keep the existing manual reply controls, but move them into the Conversation column. */
  const replyDrawer=document.createElement('details');replyDrawer.id='journeyOutgoingComposer';replyDrawer.className='journey-conversation-reply-drawer';
  replyDrawer.innerHTML='<summary>Manual reply (optional)</summary>';
  replyDrawer.appendChild(assistance.querySelector('.journey-assistance-editor-section'));
  conversationView.appendChild(replyDrawer);
  /*   Keep the admin informed while Copy/Post is being saved or delivered.*/
  const replyProgressStyles=document.createElement('style');
  replyProgressStyles.textContent='.journey-conversation-view{position:relative}.journey-reply-progress{position:absolute;z-index:22;top:12px;left:50%;transform:translateX(-50%);display:flex;align-items:center;gap:10px;max-width:calc(100% - 24px);padding:11px 17px;border:1px solid #bdd6c7;border-radius:12px;background:rgba(251,252,249,.96);box-shadow:0 7px 28px rgba(24,63,49,.17);color:#285b47;font-size:13px;font-weight:750;line-height:1.3;pointer-events:none;backdrop-filter:blur(7px)}.journey-reply-progress[hidden]{display:none!important}.journey-reply-progress-spinner{width:18px;height:18px;flex:none;border:2px solid #bfdacf;border-top-color:#2f7658;border-radius:50%;animation:journeyReplyRecordingSpin .8s linear infinite}@keyframes journeyReplyRecordingSpin{to{transform:rotate(360deg)}}';
  document.head.appendChild(replyProgressStyles);
  const replyProgress=document.createElement('div');replyProgress.className='journey-reply-progress';replyProgress.hidden=true;replyProgress.setAttribute('role','status');replyProgress.setAttribute('aria-live','polite');replyProgress.innerHTML='<span class="journey-reply-progress-spinner" aria-hidden="true"></span><span class="journey-reply-progress-text"></span>';conversationView.appendChild(replyProgress);
  const replyProgressText=replyProgress.querySelector('.journey-reply-progress-text');let replyProgressRun=0;
  function showReplyProgress(message){const run=++replyProgressRun;replyProgressText.textContent=message;replyProgress.hidden=false;return run;}
  function updateReplyProgress(run,message){if(run===replyProgressRun)replyProgressText.textContent=message;}
  function hideReplyProgress(run){if(run!==undefined&&run!==replyProgressRun)return;++replyProgressRun;replyProgress.hidden=true;}
  const manualText=document.getElementById('journeyManualMessageText'),manualStatus=document.getElementById('journeyManualMessageStatus'),manualSave=document.getElementById('journeyManualMessageSave');
  const manualOriginalDate=document.getElementById('journeyManualOriginalDate'),manualOriginalTime=document.getElementById('journeyManualOriginalTime');
  let manualSaving=false;
  /*   Manual and outgoing historical times are Manila-local; blank uses now */
  function originalMessageTimestamp(dateInput,timeInput){
    const date=dateInput.value,time=timeInput.value.trim();
    if(!date&&!time)return null;
    if(!/^\d{4}-\d{2}-\d{2}$/.test(date)||!time)throw Error('Choose both original date and time, or clear both to use now.');
    const parsed=time.match(/^(\d{1,2}):([0-5]\d)\s*(AM|PM)$/i);
    if(!parsed)throw Error('Enter the time like 9:45 AM or 2:30 PM.');
    const hour12=Number(parsed[1]),minute=Number(parsed[2]);
    if(hour12<1||hour12>12)throw Error('Enter a valid hour from 1 to 12.');
    const hour=hour12%12+(parsed[3].toUpperCase()==='PM'?12:0);
    const [year,month,day]=date.split('-').map(Number);
    const at=Date.UTC(year,month-1,day,hour,minute)-8*60*60*1000;
    if(!Number.isFinite(at)||new Date(at+8*60*60*1000).toISOString().slice(0,16)!==date+'T'+String(hour).padStart(2,'0')+':'+String(minute).padStart(2,'0'))throw Error('Enter a valid date and time.');
    if(at>Date.now()+60000)throw Error('Message date/time cannot be in the future.');
    return at;
  }
  /*   Simple typed hour and minute, one-click AM/PM, shared by both message composers */
  function wireTimeEntry(stem){
    const hour=document.getElementById(stem+'Hour'),minute=document.getElementById(stem+'Minute'),period=document.getElementById(stem+'Period'),hidden=document.getElementById(stem+'Time');
    const sync=()=>{
      hour.value=hour.value.replace(/\D/g,'').slice(0,2);minute.value=minute.value.replace(/\D/g,'').slice(0,2);
      const h=Number(hour.value),m=Number(minute.value);
      hidden.value=hour.value&&minute.value&&h>=1&&h<=12&&m>=0&&m<=59?hour.value+':'+String(m).padStart(2,'0')+' '+period.textContent:'';
    };
    hour.addEventListener('input',sync);minute.addEventListener('input',sync);
    period.addEventListener('click',()=>{period.textContent=period.textContent==='AM'?'PM':'AM';period.setAttribute('aria-pressed',String(period.textContent==='PM'));sync();});
    return ()=>{hour.value='';minute.value='';period.textContent='AM';period.setAttribute('aria-pressed','false');hidden.value='';};
  }
  const clearManualTimeEntry=wireTimeEntry('journeyManualOriginal'),clearReplyTimeEntry=wireTimeEntry('journeyReplyOriginal');
  function validateTimeEntry(stem,dateInput){
    const h=document.getElementById(stem+'Hour').value,m=document.getElementById(stem+'Minute').value;
    if(!h&&!m&&!dateInput.value)return;
    if(!dateInput.value||!h||!m||Number(h)<1||Number(h)>12||Number(m)<0||Number(m)>59)throw Error('Enter a date, hour (1–12) and minute (0–59), or leave all blank.');
  }
  function resetManualTimestamp(){manualOriginalDate.value='';clearManualTimeEntry();}
  document.getElementById('journeyManualTimeClear').addEventListener('click',resetManualTimestamp);
  function resetManualComposer(){manualDrawer.open=false;manualText.value='';manualStatus.textContent='';manualSaving=false;manualSave.disabled=false;manualSave.textContent='Save Parent Message';resetManualTimestamp();}
  manualForm.addEventListener('submit',async event=>{
    event.preventDefault();
    const message=manualText.value.trim(),inquiryId=conversationInquiryId,journeyId=Number(demo.journeyId)||0;
    if(manualSaving||!message||!inquiryId||!journeyId)return;
    if(!lockOwned||lockPending||lockJourneyId!==journeyId){manualStatus.textContent='Take Control to record parent messages';return;}
    let messageTimestamp=null;
    try{validateTimeEntry('journeyManualOriginal',manualOriginalDate);messageTimestamp=originalMessageTimestamp(manualOriginalDate,manualOriginalTime);}catch(error){manualStatus.textContent=error.message;return;}
    manualSaving=true;manualSave.disabled=true;manualSave.textContent='Saving…';manualStatus.textContent='';
    try{
      const response=await fetch(API+'/ad_messenger_manual_receive',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify({ad_inquiry_id:inquiryId,message_text:message,...(messageTimestamp===null?{}:{message_timestamp:messageTimestamp})})});
      const result=await response.json().catch(()=>({}));
      if(!response.ok||!result.message?.id)throw new Error(result.message?.message||result.error||'Unable to save the parent message');
      if(conversationInquiryId===inquiryId&&Number(demo.journeyId)===journeyId){
        manualText.value='';resetManualTimestamp();manualStatus.textContent='Parent message recorded';manualDrawer.open=false;
        /*   Xano handles Luna–Terra asynchronously; no duplicate browser-side AI request. */
        conversationFingerprint='';window.dispatchEvent(new Event('ads-reply-attention-refresh-request'));await loadMessengerConversation(inquiryId,false,result.message.id);
      }
    }catch(error){manualStatus.textContent=error.message||'Unable to save the parent message';}
    finally{manualSaving=false;manualSave.disabled=false;manualSave.textContent='Save Parent Message';}
  });
  /*   reply assistance: approved matches, editable draft, and one-action copy + record*/
  const replyEditor=document.getElementById('journeyAssistanceReplyText'),replyStatus=document.getElementById('journeyReplyAssistStatus'),replyCopyRecord=document.getElementById('journeyReplyCopyRecord'),replyMatchLabel=document.getElementById('journeyReplyMatchLabel'),replyLanguage=document.getElementById('journeyReplyLanguage'),replyAlternatives=document.getElementById('journeyReplyAlternatives'),replyModeLabel=document.getElementById('journeyReplyModeLabel'),replyWriteOwn=document.getElementById('journeyReplyWriteOwn'),replyEmojiToggle=document.getElementById('journeyReplyEmojiToggle'),replyEmojiMenu=document.getElementById('journeyReplyEmojiMenu');
  /*   Outgoing historical times await Xano's ad_reply_record_sent timestamp support */
  const outgoingTimestampEnabled=true;
  const replyOriginalDate=document.getElementById('journeyReplyOriginalDate'),replyOriginalTime=document.getElementById('journeyReplyOriginalTime');
  function resetReplyTimestamp(){replyOriginalDate.value='';clearReplyTimeEntry();}
  document.getElementById('journeyReplyTimeClear').addEventListener('click',resetReplyTimestamp);
  let replyQuestionId=0,replyTemplateId=0,replyMasterIntentId=0,replyMatchRequest=0,replyMatches=[],replySending=false,replyPreviewRequest=0,replySession=0,replyManualMode=false,replyAiDraftActive=false,replySavedSuggestion=null,replyTaglishDraft='',replyEnglishDraft='',replyQuickFormActive=false,replyQuickFormDrafts={taglish:'',english:''};
  function replyPlainText(value){return String(value||'').replace(/<br\s*\/?\s*>/gi,'\n').replace(/<\/p\s*>/gi,'\n').replace(/<[^>]*>/g,'').replace(/&nbsp;/gi,' ').trim();}
  /*   English uses only values that Xano resolved in the Taglish reply*/
  function replyEnglishFromTemplate(template,rendered){
    const source=String(template?.taglish_text||''),target=String(template?.english_text||''),filled=String(rendered||'');
    if(!source||!target||!filled)return '';
    const escape=x=>x.replace(/[|\\{}()[\]^$+*?.]/g,'\\$&'),keys=[];let pattern='^',cursor=0;
    for(const token of source.matchAll(/%[a-z][a-z0-9_]*%/gi)){pattern+=escape(source.slice(cursor,token.index))+'([\\s\\S]*?)';keys.push(token[0].toLowerCase());cursor=token.index+token[0].length;}
    pattern+=escape(source.slice(cursor))+'$';let groups;try{groups=filled.match(new RegExp(pattern));}catch(_error){return '';}
    if(!groups)return '';const values=new Map();
    for(let i=0;i<keys.length;i++){if(values.has(keys[i])&&values.get(keys[i])!==groups[i+1])return '';values.set(keys[i],groups[i+1]);}
    let invalid=false;const english=target.replace(/%[a-z][a-z0-9_]*%/gi,key=>{if(!values.has(key.toLowerCase())){invalid=true;return key;}return values.get(key.toLowerCase());});
    return invalid?'':replyPlainText(english);
  }
  function renderReplyLanguageButton(){const current=replyLanguage.value==='english'?'English':'Taglish',next=current==='English'?'Taglish':'English';replyLanguage.disabled=replyAiDraftActive&&!replyManualMode;replyLanguage.textContent=replyAiDraftActive&&!replyManualMode?'AI language':next;replyLanguage.title=replyAiDraftActive&&!replyManualMode?'AI follows the parent\'s language':'Switch to '+next;replyLanguage.setAttribute('aria-label',replyAiDraftActive&&!replyManualMode?'AI-selected reply language':'Switch reply from '+current+' to '+next);}
  function isManualParentFormDraft(){return panel.dataset.messageRoute==='sales'&&replyManualMode&&replyQuickFormActive&&replyMatchLabel.textContent.startsWith('Parent form link');}
  function updateReplyButton(){syncManualParentFormButton();if(!replySending)replyCopyRecord.textContent=(panel.dataset.messageRoute==='service'||isManualParentFormDraft())&&canPostToMessenger()?'Send to Messenger':'Copy & Record Sent';replyCopyRecord.disabled=replySending||['loading','unclassified','general','spam'].includes(panel.dataset.messageRoute)||(!replyQuestionId&&!replyTemplateId&&!replyMasterIntentId&&!replyManualMode&&!replyAiDraftActive)||!replyEditor.value.trim();}
  function showReplyMode(){
    replyModeLabel.textContent=replyQuickFormActive?(replyMatchLabel.textContent.startsWith('Appointment confirmation')?'Appointment confirmation':'Parent details request'):replyManualMode?'Your message':'Suggested reply';
    replyWriteOwn.textContent=replyManualMode?'Use suggested reply':'Write my own';
    replyWriteOwn.setAttribute('aria-pressed',String(replyManualMode));
    replyEditor.placeholder=replyManualMode?'Write your own message to the parent…':'';
  }
  function resetReplyAssistance(){
    setAiBusy(false);replyEmojiRange=null;closeReplyEmojiMenu();
    replySession++;replyPreviewRequest++;replyMatchRequest++;replyQuestionId=0;replyTemplateId=0;replyMasterIntentId=0;replyQuickFormActive=false;replyQuickFormDrafts={taglish:'',english:''};replyMatches=[];replySending=false;replyManualMode=true;replyAiDraftActive=false;replySavedSuggestion=null;replyEditor.value='';replyDrawer.open=false;replyLanguage.value='taglish';renderReplyLanguageButton();replyTaglishDraft='';replyEnglishDraft='';replyMatchLabel.textContent='';replyStatus.textContent='';resetReplyTimestamp();replyCopyRecord.textContent='Copy & Record Sent';showReplyMode();renderReplyOptions();updateReplyButton();
  }
  /*   Service uses the existing conversation and Meta sender, but never offers Luna–Terra or clipboard recording*/
  function syncRouteReplyEditor(){
    syncServiceResolveButton();
    const service=panel.dataset.messageRoute==='service';
    replyWriteOwn.hidden=service;
    document.getElementById('journeyReplyTimeDetails').hidden=service;
    manualDrawer.hidden=service;
    if(service){
      ++replyMatchRequest;replyManualMode=true;replyAiDraftActive=false;replyQuestionId=0;replyTemplateId=0;replyMasterIntentId=0;replyQuickFormActive=false;replySavedSuggestion=null;
      replyMatchLabel.textContent='Service · Write a personal reply';replyStatus.textContent='';replyDrawer.open=true;setAiBusy(false);
    }else if(replyMatchLabel.textContent.startsWith('Service ·')){
      replyMatchLabel.textContent='';replyStatus.textContent='';
    }
    showReplyMode();replyCopyRecord.textContent=(service||isManualParentFormDraft())&&canPostToMessenger()?'Send to Messenger':'Copy & Record Sent';updateReplyButton();
    conversationFingerprint='';
    if(conversationInquiryId&&panel.classList.contains('open')){if(conversationLoading)conversationReloadQueued=true;else void loadMessengerConversation(conversationInquiryId,false);}
  }
  manualParentFormButton.addEventListener('click',async()=>{
    const id=Number(demo.journeyId),inquiryId=Number(conversationInquiryId),franchiseId=Number(demo.franchiseId),generation=lockGeneration,session=replySession;
    if(manualParentFormButton.disabled||manualParentFormButton.hidden||!id||!inquiryId||!franchiseId)return;
    const original=replyEditor.value,originalLabel=replyMatchLabel.textContent,originalLanguage=replyLanguage.value;
    const valid=()=>panel.classList.contains('open')&&Number(demo.journeyId)===id&&Number(conversationInquiryId)===inquiryId&&Number(demo.franchiseId)===franchiseId&&panel.dataset.messageRoute==='sales'&&['inquiry','inquiry-followup'].includes(panel.dataset.stage)&&lockOwned&&!lockPending&&lockJourneyId===id&&lockGeneration===generation&&replySession===session&&!replySending;
    const unchanged=()=>replyEditor.value===original&&replyMatchLabel.textContent===originalLabel&&replyLanguage.value===originalLanguage;
    const request={id};manualParentFormRequest=request;syncManualParentFormButton();
    try{
      if(original.trim()&&!await showChangeDialog('Replace unsent reply?','Create a parent form link and replace the current unsent reply with the form message.',false,'Create Form'))return;
      if(!valid()||!unchanged()||manualParentFormRequest!==request)return;
      const branch=typeof franchises!=='undefined'&&Array.isArray(franchises)?franchises.find(f=>Number(f.id)===franchiseId):null;
      const formType=branch?.parent_visit_type==='free_trial'?'trial':branch?.parent_visit_type==='visit'?'visit':'';
      if(!formType)throw Error('The branch form type could not be verified. Check franchise.parent_visit_type.');
      const response=await fetch(API+'/ad_parent_form_link',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify({ad_inquiry_id:inquiryId,ad_journey_id:id,schedule_type:formType})});
      const data=await response.json().catch(()=>({})),ticket=String(data.token||'');
      if(!response.ok||data.success!==true||!/^[A-Za-z0-9_-]{24,160}$/.test(ticket))throw Error('Unable to prepare a private form link. Please try again.');
      if(!valid()||manualParentFormRequest!==request)return;
      if(!unchanged()){await showChangeDialog('Reply changed','Your reply was not replaced. Create the form again when ready.',false,'Close',true);return;}
      const url=new URL('https://forms.thelittle-nest.com/');url.searchParams.set('t',ticket);
      const kind=formType==='trial'?'free trial':'visit';
      ++replyMatchRequest;++replyPreviewRequest;setAiBusy(false);
      replyManualMode=true;replyAiDraftActive=false;replyQuestionId=0;replyTemplateId=0;replyMasterIntentId=0;replySavedSuggestion=null;replyMatches=[];replyQuickFormActive=true;
      replyQuickFormDrafts={taglish:'Hi po! 😊 As discussed, kindly fill out po this short form para makuha namin ang details ni little one for the upcoming '+kind+':\n\n'+url.href+'\n\nSalamat po! ❤️',english:'Hi! 😊 Please fill out this short form with your little one’s details for the upcoming '+kind+':\n\n'+url.href+'\n\nThank you! ❤️'};
      replyLanguage.value=originalLanguage==='english'?'english':'taglish';replyEditor.value=replyQuickFormDrafts[replyLanguage.value];
      replyMatchLabel.textContent='Parent form link · '+(formType==='trial'?'Free Trial':'Visit');replyStatus.textContent='Form link ready. Review before sending.';resetReplyTimestamp();renderReplyLanguageButton();showReplyMode();renderReplyOptions();setJourneyRightView('conversation');replyDrawer.open=true;refreshMessengerPostAvailability();updateReplyButton();replyEditor.focus();
    }catch(error){if(valid()&&manualParentFormRequest===request)await showChangeDialog('Unable to create parent form',error.message||'Please try again.',false,'Close',true);}
    finally{if(manualParentFormRequest===request){manualParentFormRequest=null;syncManualParentFormButton();}}
  });
  function createReplyChoice(question){
    const button=document.createElement('button');button.type='button';button.className='journey-reply-choice';button.textContent=question.question_label||('Reply #'+question.id);
    if(Number(question.id)===replyQuestionId)button.classList.add('selected');
    button.addEventListener('click',()=>selectReplyQuestion(question));return button;
  }
  function renderReplyOptions(){
    replyAlternatives.replaceChildren();
    const alternatives=replyMatches.filter(q=>Number(q.id)!==replyQuestionId).slice(0,3);
    if(!alternatives.length)return;
    alternatives.forEach(q=>replyAlternatives.appendChild(createReplyChoice(q)));
  }
  async function loadReplyPreview(question){
    replyEmojiRange=null;closeReplyEmojiMenu();
    const id=Number(question?.id)||0,journeyId=Number(demo.journeyId)||0,inquiryId=conversationInquiryId,request=++replyPreviewRequest;
    replyMatchRequest++;
    replyManualMode=false;replyAiDraftActive=false;renderReplyLanguageButton();replyQuickFormActive=false;replyQuickFormDrafts={taglish:'',english:''};replySavedSuggestion=null;replyTemplateId=0;replyMasterIntentId=0;showReplyMode();replyQuestionId=id;replyEditor.value='';replyMatchLabel.textContent=question?.question_label||('Reply #'+id);replyStatus.textContent='Preparing reply…';updateReplyButton();renderReplyOptions();
    if(!id||!demo.franchiseId){replyStatus.textContent='Branch information is required to prepare this reply';return;}
    try{
      const response=await fetch(API+'/nf_response_preview',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify({question_id:id,franchise_id:Number(demo.franchiseId),language:replyLanguage.value})});
      const data=await response.json().catch(()=>({}));
      if(request!==replyPreviewRequest||journeyId!==Number(demo.journeyId)||inquiryId!==conversationInquiryId)return;
      if(!response.ok||!data.response_text)throw new Error(data.message||data.error||'Unable to prepare this reply');
      replyEditor.value=replyPlainText(data.response_text);replyStatus.textContent='Review and edit before copying';updateReplyButton();
    }catch(error){if(request===replyPreviewRequest){replyStatus.textContent=error.message||'Unable to prepare reply';updateReplyButton();}}
  }
  function selectReplyQuestion(question){if(!question?.id)return;loadReplyPreview(question);}
  function applyResponseMatches(data,legacyData){
    replyEmojiRange=null;closeReplyEmojiMenu();
    const newTemplate=Boolean(data?.selected_template?.id&&data?.preferred_intent?.id&&data?.response_text);
    replySession++;replyPreviewRequest++;replyMasterIntentId=0;replyManualMode=false;replyAiDraftActive=false;replyQuickFormActive=false;replyQuickFormDrafts={taglish:'',english:''};replySavedSuggestion=null;showReplyMode();
    replyMatches=Array.isArray(legacyData?.matches)?legacyData.matches:(newTemplate?[]:(Array.isArray(data?.matches)?data.matches:[]));
    const preferred=newTemplate?data.preferred_intent:data?.preferred_match;
    if(preferred?.id){
      replyTemplateId=newTemplate?Number(data.selected_template.id):0;replyQuestionId=newTemplate?0:Number(preferred.id);
      replyLanguage.value='taglish';renderReplyLanguageButton();
      replyMatchLabel.textContent=newTemplate?(data.selected_template.template_name||preferred.intent_name||('Template #'+replyTemplateId)):(preferred.question_label||('Reply #'+preferred.id));
      replyEditor.value=replyPlainText(data.response_text);replyTaglishDraft=replyEditor.value;replyEnglishDraft=newTemplate?replyEnglishFromTemplate(data.selected_template,data.response_text):replyEnglishFromTemplate({taglish_text:preferred.taglish_format,english_text:preferred.english_format},data.response_text);
      replyStatus.textContent=(newTemplate?'New response library':'Saved reply library')+' · Review and edit before copying';
    }else{
      replyQuestionId=0;replyTemplateId=0;replyEditor.value='';
      replyMatchLabel.textContent='No automatic match · Choose an approved reply or write your own';replyStatus.textContent='';
    }
    renderReplyOptions();updateReplyButton();
  }
  /*   Exact matching uses only the newly saved parent message, not previous conversation or journey history*/
  function approvedSalesReply(html){
    const branch=String(demo.location||'').trim().replace(/\s+branch$/i,'').trim();
    if(/%branch_name%/i.test(String(html||''))&&!branch)return '';
    return replyPlainText(String(html||'').replace(/%branch_name%/gi,branch));
  }
  function applyApprovedSalesIntent(intent){
    replyEmojiRange=null;closeReplyEmojiMenu();replySession++;replyPreviewRequest++;
    replyQuestionId=0;replyTemplateId=0;replyMasterIntentId=Number(intent.id)||0;
    replyManualMode=false;replyAiDraftActive=false;replyQuickFormActive=false;replyQuickFormDrafts={taglish:'',english:''};replySavedSuggestion=null;replyMatches=[];
    replyTaglishDraft=approvedSalesReply(intent.taglish_format);replyEnglishDraft=approvedSalesReply(intent.english_format);
    replyLanguage.value=replyTaglishDraft?'taglish':'english';renderReplyLanguageButton();
    replyEditor.value=replyLanguage.value==='english'?replyEnglishDraft:replyTaglishDraft;
    replyMatchLabel.textContent=(intent.question_label||'Approved reply')+' · Approved sales response';
    replyStatus.textContent=replyEditor.value?'Exact approved match · Review and edit before copying':'This reply needs branch details before it can be used.';
    showReplyMode();renderReplyOptions();updateReplyButton();
  }
  function showNoApprovedSalesIntent(){
    replyEmojiRange=null;closeReplyEmojiMenu();replySession++;replyPreviewRequest++;
    replyQuestionId=0;replyTemplateId=0;replyMasterIntentId=0;replyManualMode=false;replyAiDraftActive=false;replySavedSuggestion=null;replyMatches=[];
    replyEditor.value='';replyTaglishDraft='';replyEnglishDraft='';replyMatchLabel.textContent='No exact approved reply found';
    replyStatus.textContent='Write your own reply if needed.';showReplyMode();renderReplyOptions();updateReplyButton();
  }
  async function loadApprovedReplyForMessage(message,journeyId,inquiryId,legacyMaster=null,legacyV2=null){
    const request=++replyMatchRequest,session=replySession;
    replyQuestionId=0;replyTemplateId=0;replyMasterIntentId=0;replySavedSuggestion=null;replyMatches=[];
    replyEditor.value='';replyTaglishDraft='';replyEnglishDraft='';replyMatchLabel.textContent='';
    renderReplyOptions();updateReplyButton();replyStatus.textContent='Checking approved replies…';
    try{
      const response=await fetch(AI_MATCH_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify({message_text:message})});
      const intent=await response.json().catch(()=>null);
      if(request!==replyMatchRequest||session!==replySession||Number(demo.journeyId)!==journeyId||conversationInquiryId!==inquiryId||!panel.classList.contains('open')||replyManualMode||replyQuickFormActive)return;
      if(!response.ok)throw Error('HTTP '+response.status);
      if(intent?.id&&intent.is_active!==false&&(intent.taglish_format||intent.english_format))applyApprovedSalesIntent(intent);
      else showNoApprovedSalesIntent();
    }catch(error){
      if(request!==replyMatchRequest||session!==replySession||Number(demo.journeyId)!==journeyId||conversationInquiryId!==inquiryId)return;
      const hasLegacyMaster=Boolean(legacyMaster?.preferred_match?.id&&legacyMaster?.response_text);
      const hasLegacyV2=Boolean(legacyV2?.selected_template?.id&&legacyV2?.preferred_intent?.id&&legacyV2?.response_text);
      if(hasLegacyMaster||hasLegacyV2){
        applyResponseMatches(hasLegacyMaster?legacyMaster:legacyV2,legacyMaster);
        replyStatus.textContent='New master-intent lookup unavailable ('+(error.message||'network error')+'). Existing reply library shown instead.';
      }else{
        replyMatchLabel.textContent='Approved reply lookup unavailable';
        replyStatus.textContent='Unable to check approved replies ('+(error.message||'network error')+'). You can write your own reply.';
        updateReplyButton();
      }
    }
  }
  /*   Parent message is saved first; then Luna and Terra analyze that exact journey and return a draft here */
  async function loadAiReplyForMessage(message,journeyId,inquiryId,messageId,legacyMaster=null,legacyV2=null){
    if(panel.dataset.messageRoute==='service')return;
    const endpoint=AI_PROCESS_ENDPOINT;
    const request=++replyMatchRequest,session=replySession;
    replyAiDraftActive=false;replyManualMode=false;replyQuickFormActive=false;replySavedSuggestion=null;replyQuickFormDrafts={taglish:'',english:''};
    replyQuestionId=0;replyTemplateId=0;replyMasterIntentId=0;replyMatches=[];replyEditor.value='';replyTaglishDraft='';replyEnglishDraft='';
    replyMatchLabel.textContent='Luna–Terra · analyzing the parent message';replyStatus.textContent='Preparing an AI suggested reply…';renderReplyLanguageButton();showReplyMode();renderReplyOptions();updateReplyButton();setAiBusy(true);
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify({ad_journey_id:journeyId})});
      const envelope=await response.json().catch(()=>({})),data=envelope?.api_response||envelope;
      if(!response.ok||!data||!String(data.suggested_reply||'').trim()){
        const error=typeof data?.message==='string'?data.message:(typeof data?.error==='string'?data.error:'No suggested reply returned');
        throw Error('AI request failed (HTTP '+response.status+'): '+error);
      }
      if(Number(data.trigger_message_id)!==Number(messageId))throw Error('The AI processed a different message. Review the conversation before trying again.');
      if(request!==replyMatchRequest||session!==replySession||Number(demo.journeyId)!==journeyId||conversationInquiryId!==inquiryId||!panel.classList.contains('open'))return;
      replyAiDraftActive=true;replyEditor.value=String(data.suggested_reply).trim();
      replyMatchLabel.textContent='Luna–Terra · '+(data.status==='already_processed'?'previously generated reply':'AI suggested reply');
      replyStatus.textContent='Review and edit this suggestion, then copy and record only after sending it through Messenger.';
      renderReplyLanguageButton();showReplyMode();updateReplyButton();
    }catch(error){
      if(request!==replyMatchRequest||session!==replySession||Number(demo.journeyId)!==journeyId||conversationInquiryId!==inquiryId)return;
      replyAiDraftActive=false;replyMatchLabel.textContent='Luna–Terra · unable to prepare reply';
      replyStatus.textContent=error.message||'The AI reply could not be generated.';
      renderReplyLanguageButton();showReplyMode();updateReplyButton();
    }finally{if(request===replyMatchRequest&&session===replySession)setAiBusy(false);}
  }
  replyWriteOwn.addEventListener('click',()=>{
    if(replySending)return;
    replyMatchRequest++;
    replyEmojiRange=null;closeReplyEmojiMenu();
    ++replyPreviewRequest;
    replyQuickFormActive=false;replyQuickFormDrafts={taglish:'',english:''};
    if(!replyManualMode){
      replySavedSuggestion=(replyQuestionId||replyTemplateId||replyMasterIntentId||replyAiDraftActive)?{id:replyQuestionId,templateId:replyTemplateId,masterIntentId:replyMasterIntentId,aiDraft:replyAiDraftActive,text:replyEditor.value,label:replyMatchLabel.textContent,language:replyLanguage.value,taglishDraft:replyTaglishDraft,englishDraft:replyEnglishDraft}:null;
      replyManualMode=true;replyAiDraftActive=false;renderReplyLanguageButton();replyQuestionId=0;replyTemplateId=0;replyMasterIntentId=0;replyEditor.value='';replyMatchLabel.textContent='Write a personal reply in your own words';replyStatus.textContent='';
    }else{
      replyManualMode=false;
      if(replySavedSuggestion){
        replyQuestionId=replySavedSuggestion.id;replyTemplateId=replySavedSuggestion.templateId||0;replyMasterIntentId=replySavedSuggestion.masterIntentId||0;replyAiDraftActive=Boolean(replySavedSuggestion.aiDraft);replyTaglishDraft=replySavedSuggestion.taglishDraft||'';replyEnglishDraft=replySavedSuggestion.englishDraft||'';replyEditor.value=replySavedSuggestion.text;replyMatchLabel.textContent=replySavedSuggestion.label;replyLanguage.value=replySavedSuggestion.language;renderReplyLanguageButton();replyStatus.textContent='Review and edit before copying';
      }else{replyQuestionId=0;replyTemplateId=0;replyMasterIntentId=0;replyEditor.value='';replyMatchLabel.textContent='';replyStatus.textContent='';}
      replySavedSuggestion=null;
    }
    renderReplyLanguageButton();showReplyMode();renderReplyOptions();updateReplyButton();replyEditor.focus();
  });
  /*   insert selected emoji at the last caret position inside the editable reply*/
  let replyEmojiRange=null;
  function closeReplyEmojiMenu(){replyEmojiMenu.hidden=true;replyEmojiToggle.setAttribute('aria-expanded','false');}
  function rememberReplyEmojiRange(){replyEmojiRange={start:replyEditor.selectionStart,end:replyEditor.selectionEnd};}
  replyEditor.addEventListener('select',rememberReplyEmojiRange);
  replyEditor.addEventListener('click',rememberReplyEmojiRange);
  replyEditor.addEventListener('keyup',rememberReplyEmojiRange);
  replyEmojiToggle.addEventListener('click',()=>{
    const shouldOpen=replyEmojiMenu.hidden;
    replyEmojiMenu.hidden=!shouldOpen;
    replyEmojiToggle.setAttribute('aria-expanded',String(shouldOpen));
  });
  replyEmojiMenu.addEventListener('click',event=>{
    const choice=event.target.closest('button[data-emoji]');
    if(!choice)return;
    const emoji=choice.dataset.emoji,range=replyEmojiRange||{start:replyEditor.value.length,end:replyEditor.value.length};
    const start=Math.min(range.start,replyEditor.value.length),end=Math.min(range.end,replyEditor.value.length);
    if(replyEditor.value.length-(end-start)+emoji.length>replyEditor.maxLength){replyStatus.textContent='Reply is at its character limit';closeReplyEmojiMenu();return;}
    replyEditor.focus();
    replyEditor.setRangeText(emoji,start,end,'end');
    rememberReplyEmojiRange();
    replyEditor.dispatchEvent(new Event('input',{bubbles:true}));
    closeReplyEmojiMenu();
  });
  document.addEventListener('click',event=>{if(!replyEmojiMenu.hidden&&!event.target.closest('.journey-reply-emoji-wrap'))closeReplyEmojiMenu();});
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!replyEmojiMenu.hidden){event.stopPropagation();closeReplyEmojiMenu();replyEmojiToggle.focus();}});
  replyEditor.addEventListener('input',()=>{if(replyQuickFormActive)replyQuickFormDrafts[replyLanguage.value]=replyEditor.value;if((replyTemplateId||replyQuestionId||replyMasterIntentId)&&!replyManualMode){if(replyLanguage.value==='english')replyEnglishDraft=replyEditor.value;else replyTaglishDraft=replyEditor.value;}updateReplyButton();});
  replyLanguage.addEventListener('click',()=>{
    if(replySending)return;
    const before=replyLanguage.value,after=before==='english'?'taglish':'english';
    if(replyManualMode){if(replyQuickFormActive){replyQuickFormDrafts[before]=replyEditor.value;replyEditor.value=replyQuickFormDrafts[after];updateReplyButton();}replyLanguage.value=after;renderReplyLanguageButton();return;}
    if(replyTemplateId||replyMasterIntentId){
      if(before==='english')replyEnglishDraft=replyEditor.value;else replyTaglishDraft=replyEditor.value;
      const translation=after==='english'?replyEnglishDraft:replyTaglishDraft;
      if(!translation){replyStatus.textContent='This translation is not ready. Choose a saved reply or write your own.';return;}
      replyLanguage.value=after;renderReplyLanguageButton();replyEditor.value=translation;replyStatus.textContent='Review and edit before copying';updateReplyButton();return;
    }
    replyLanguage.value=after;renderReplyLanguageButton();
    if(replyQuestionId){const translation=after==='english'?replyEnglishDraft:replyTaglishDraft;if(translation){replyEditor.value=translation;replyStatus.textContent='Review and edit before copying';updateReplyButton();}else{const chosen=replyMatches.concat(replyQuestions).find(q=>Number(q.id)===replyQuestionId)||{id:replyQuestionId,question_label:replyMatchLabel.textContent};loadReplyPreview(chosen);}}
  });
  /*   Direct Service send; never record a message as sent until Meta confirms delivery*/
  async function sendServiceReply(){
    const route=panel.dataset.messageRoute,formDraft=isManualParentFormDraft();
    const message=replyEditor.value.trim(),journeyId=Number(demo.journeyId)||0,inquiryId=Number(conversationInquiryId)||0;
    if(replySending||!message||!journeyId||!inquiryId||(!formDraft&&route!=='service')||!canPostToMessenger())return;
    if(!lockOwned||lockPending||lockJourneyId!==journeyId){replyStatus.textContent='Take Control before sending a reply.';return;}
    if(!await window.adsJourneyConfirmReplyPost())return;
    if(!canPostToMessenger()){refreshMessengerPostAvailability();return;}
    if(Number(demo.journeyId)!==journeyId||Number(conversationInquiryId)!==inquiryId||panel.dataset.messageRoute!==route||(formDraft&&!isManualParentFormDraft())||replyEditor.value.trim()!==message||!lockOwned||lockPending||lockJourneyId!==journeyId)return;
    const session=++replySession;replySending=true;replyCopyRecord.textContent='Sending…';replyStatus.textContent='Sending directly to Messenger…';updateReplyButton();
    try{
      const response=await fetch(API+'/ad_messenger_send',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify({journey_id:journeyId,message_text:message})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||data.success!==true||!data.outgoing_message?.id)throw Error(typeof data.message==='string'?data.message:(typeof data.error==='string'?data.error:'Meta did not confirm the message.'));
      if(session!==replySession||Number(demo.journeyId)!==journeyId||Number(conversationInquiryId)!==inquiryId)return;
      replyEditor.value='';if(formDraft){replyQuickFormActive=false;replyQuickFormDrafts={taglish:'',english:''};replyMatchLabel.textContent='Parent form sent';showReplyMode();}replyStatus.textContent='Message sent through Messenger.';conversationFingerprint='';window.dispatchEvent(new Event('ads-reply-attention-refresh-request'));await loadMessengerConversation(inquiryId,false,data.outgoing_message.id);
    }catch(error){if(session===replySession)replyStatus.textContent='Send not confirmed. Check Messenger before retrying. '+(error.message||'');}
    finally{if(session===replySession){replySending=false;replyCopyRecord.textContent=(panel.dataset.messageRoute==='service'||isManualParentFormDraft())&&canPostToMessenger()?'Send to Messenger':'Copy & Record Sent';updateReplyButton();}}
  }
  replyCopyRecord.addEventListener('click',async()=>{
    if((panel.dataset.messageRoute==='service'||isManualParentFormDraft())&&canPostToMessenger()){await sendServiceReply();return;}
    const message=replyEditor.value.trim(),questionId=replyQuestionId,templateId=replyTemplateId,masterIntentId=replyMasterIntentId,language=replyLanguage.value,journeyId=Number(demo.journeyId)||0,inquiryId=conversationInquiryId;
    const isConfirmation=replyQuickFormActive&&replyMatchLabel.textContent.startsWith('Appointment confirmation');
    if(replySending||!message||(!replyManualMode&&!replyAiDraftActive&&!questionId&&!templateId&&!masterIntentId)||!journeyId||!inquiryId)return;
    if(!lockOwned||lockPending||lockJourneyId!==journeyId){replyStatus.textContent='Take Control before recording replies';return;}
    let messageTimestamp=null;
    try{validateTimeEntry('journeyReplyOriginal',replyOriginalDate);messageTimestamp=originalMessageTimestamp(replyOriginalDate,replyOriginalTime);}catch(error){replyStatus.textContent=error.message;return;}
    if(messageTimestamp!==null&&!outgoingTimestampEnabled){replyStatus.textContent='Outgoing date/time needs one Xano endpoint change first (ad_reply_record_sent). Nothing has been recorded.';return;}
    const session=++replySession;replySending=true;replyCopyRecord.textContent='Copying…';replyStatus.textContent='';updateReplyButton();
    try{
      /*   clipboard write must happen during the user click, before network requests*/
      if(navigator.clipboard?.writeText)await navigator.clipboard.writeText(message);
      else{replyEditor.focus();replyEditor.select();if(!document.execCommand('copy'))throw new Error('Clipboard access is unavailable');}
    }catch(error){if(session===replySession){replyStatus.textContent='Could not copy. Allow clipboard access and try again';replySending=false;replyCopyRecord.textContent='Copy & Record Sent';updateReplyButton();}return;}
    try{
      if(session!==replySession||journeyId!==Number(demo.journeyId)||inquiryId!==conversationInquiryId)return;
      replyCopyRecord.textContent='Recording…';
      const response=await fetch(API+'/ad_reply_record_sent',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify({ad_journey_id:journeyId,ad_inquiry_id:inquiryId,response_text:message,question_id:templateId?0:questionId,language,reply_source:replyQuickFormActive&&replyMatchLabel.textContent.startsWith('Appointment confirmation')?'parent_appointment_confirmation':templateId?'ad_response_template_'+templateId:(questionId?'reply_assistant_manual':'admin_composed'),...(messageTimestamp===null?{}:{message_timestamp:messageTimestamp})})});
      const result=await response.json().catch(()=>({}));
      if(!response.ok||!result.message?.id){
        const details=typeof result.message==='string'?result.message:(typeof result.error==='string'?result.error:(typeof result.error?.message==='string'?result.error.message:(typeof result.code==='string'?result.code:'Server did not return a saved message')));
        console.warn('Reply recording failed:',response.status,result.code||'',details);
        throw new Error('Recording failed (HTTP '+response.status+'): '+details);
      }
      let confirmationSaveFailed=false,confirmationError='';
      if(isConfirmation&&stage2State){
        const scheduledAt=stage2State.scheduledFor;
        rememberConfirmationRef(journeyId,scheduledAt,result.message.id);
        try{
          await saveConfirmationReference(journeyId,scheduledAt,result.message.id);
          parentConfirmationState=true;clearConfirmationRef(journeyId);showParentConfirmationGate();window.dispatchEvent(new Event('parent-confirmation-recorded'));
        }catch(error){
          confirmationError=error.message||'Unknown confirmation error';
          console.warn('Parent confirmation status save failed:',confirmationError);
          try{
            if(await readConfirmationStatus(journeyId,scheduledAt)){
              parentConfirmationState=true;clearConfirmationRef(journeyId);showParentConfirmationGate();window.dispatchEvent(new Event('parent-confirmation-recorded'));confirmationError='';
            }else confirmationSaveFailed=true;
          }catch(_){confirmationSaveFailed=true;}
        }
      }
      if(session===replySession&&journeyId===Number(demo.journeyId)&&inquiryId===conversationInquiryId){
        replyEditor.value='';resetReplyTimestamp();replyQuestionId=0;replyTemplateId=0;replyMasterIntentId=0;replyAiDraftActive=false;renderReplyLanguageButton();replyQuickFormActive=false;replyQuickFormDrafts={taglish:'',english:''};replySavedSuggestion=null;replyMatchLabel.textContent=replyManualMode?'Write another message when needed':'Reply recorded · Select another approved reply when needed';replyStatus.textContent=confirmationSaveFailed?'Message recorded, but confirmation status could not be verified. Do NOT record the message again. Use Retry Saving Confirmation in the appointment panel. '+confirmationError:'Copied & recorded. Paste and send it in Facebook Messenger';showReplyMode();renderReplyOptions();updateReplyButton();
        conversationFingerprint='';window.dispatchEvent(new Event('ads-reply-attention-refresh-request'));await loadMessengerConversation(inquiryId,false,result.message.id);
      }
    }catch(error){if(session===replySession)replyStatus.textContent='Copied, but recording was not confirmed. Check Conversation before retrying. '+(error.message||'');}
    finally{if(session===replySession){replySending=false;replyCopyRecord.textContent='Copy & Record Sent';updateReplyButton();}}
  });
  function conversationNotice(message){
    const notice=document.createElement('p');notice.className='journey-conversation-notice';notice.textContent=message;conversationList.replaceChildren(notice);
  }
  function conversationDate(value){
    if(value===null||value===undefined||value==='')return '';
    const stamp=typeof value==='number'?value:Number(value);
    const date=new Date(Number.isFinite(stamp)?stamp:value);
    return Number.isNaN(date.getTime())?'':date.toLocaleString([],{month:'short',day:'numeric',hour:'numeric',minute:'2-digit',timeZone:'Asia/Manila'});
  }
  function stopConversationRefresh(){
    setMessengerLastParentAt(0);
    firstSalesAiPending=null;
    if(conversationTimer!==null){clearInterval(conversationTimer);conversationTimer=null;}
    conversationInquiryId=0;conversationFingerprint='';conversationFocusMessageId=0;conversationRequest++;
    inlineAiDraft={turnId:0,text:'',editing:false,posting:false,busy:false,notice:''};inlineAiHiddenTurns.clear();inlineAiSentKeys.clear();conversationReloadQueued=false;
  }
  function startConversationRefresh(inquiryId){
    stopConversationRefresh();conversationInquiryId=inquiryId;
    loadMessengerConversation(inquiryId,true);
    if(inquiryId)conversationTimer=setInterval(()=>{
      if(!document.hidden&&panel.classList.contains('open')&&conversationInquiryId===inquiryId&&!conversationLoading)loadMessengerConversation(inquiryId,false);
    },CONVERSATION_REFRESH_MS);
  }
  /*   A submitted website form fills the editable appointment fields; only admin Save Schedule creates a booking. */
  function prepareScheduleFromParentForm(item){
    if(!item||!['inquiry','inquiry-followup'].includes(panel.dataset.stage))return;
    if(item.ad_journey_id&&Number(item.ad_journey_id)!==Number(demo.journeyId))return;
    if(schedulePrepared||autoScheduleFormId)return;
    const formId=Number(item.id)||0;if(!formId)return;
    const direct={parent:item.parent_name,child:item.child_name,ageYears:item.age_years,ageMonths:item.age_months};
    for(const [key,value] of Object.entries(direct)){
      const field=document.getElementById({parent:'scheduleParent',child:'scheduleChild',ageYears:'scheduleAgeYears',ageMonths:'scheduleAgeMonths'}[key]);
      field.value=value===null||value===undefined?'':String(value);
    }
    const rawDate=String(item.preferred_date||'').trim();
    const validDate=/^\d{4}-\d{2}-\d{2}$/.test(rawDate)&&!Number.isNaN(new Date(rawDate+'T12:00:00').getTime());
    document.getElementById('scheduleDate').value=validDate?rawDate:'';
    const rawTime=String(item.preferred_time||'').trim();
    const match24=rawTime.match(/^(1\d|2[0-3]|0?\d):([0-5]\d)(?::[0-5]\d)?(?:\s|$)/);
    const match12=rawTime.match(/^(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)\b/i);
    let selectedTime='';
    if(match12){const h=Number(match12[1])%12+(match12[3].toLowerCase()==='pm'?12:0);selectedTime=String(h).padStart(2,'0')+':'+(match12[2]||'00');}
    else if(match24)selectedTime=match24[1].padStart(2,'0')+':'+match24[2];
    const hour=document.getElementById('scheduleHour'),minute=document.getElementById('scheduleMinute'),period=document.getElementById('schedulePeriod');
    if(selectedTime&&Number(selectedTime.slice(3))%5===0){
      const h=Number(selectedTime.slice(0,2));hour.value=String(h%12||12);minute.value=selectedTime.slice(3);period.value=h>=12?'PM':'AM';
    }else{hour.value='';minute.value='00';period.value='AM';}
    /*   Keep location and preferred time in their parent-form fields, not appointment notes*/
    const noteParts=[];
    if(item.contact_number)noteParts.push('Contact number: '+item.contact_number);
    if(item.notes)noteParts.push(String(item.notes));
    document.getElementById('scheduleNotes').value=noteParts.join('\n');
    const kind=String(item.schedule_type||'').toLowerCase()==='visit'?'visit':'trial';
    const choice=document.querySelector('input[name="visitType"][value="'+kind+'"]');
    choice.checked=true;setScheduleMode(kind);
    autoScheduleFormId=formId;
    autoScheduleFormData={...item};
    setSchedulePrepared(true);
    showScheduleFeedback('');
  }
  /*   Parent website submissions share the Conversation timeline but are not Messenger messages*/
  function showParentSubmissionReview(item){
    openCaptureReview('');
    if(captureOverlay.hidden)return;
    const fields={parent:item.parent_name,child:item.child_name,ageYears:item.age_years,ageMonths:item.age_months,date:item.preferred_date};
    Object.entries(fields).forEach(([key,value])=>captureField(key).value=value===null||value===undefined?'':String(value));
    const address=[item.address,item.city].filter(Boolean).join(', ');
    captureField('address').value=address;
    const notes=[];
    if(item.contact_number)notes.push('Contact number: '+item.contact_number);
    if(item.preferred_time)notes.push('Preferred visit/trial time: '+item.preferred_time);
    if(item.notes)notes.push(String(item.notes));
    captureField('notes').value=notes.join('\n');
    captureSource.hidden=true;captureSource.open=false;captureRaw.value='';
    const submittedTime=String(item.preferred_time||'').trim();
    const time24=submittedTime.match(/^([01]\d|2[0-3]):([0-5]\d)(?::[0-5]\d)?$/),time12=submittedTime.match(/^(1[0-2]|0?[1-9])(?::([0-5]\d))?\s*(am|pm)$/i);
    if(time24)captureField('time').value=time24[1]+':'+time24[2];
    else if(time12){const hour=(Number(time12[1])%12)+(time12[3].toLowerCase()==='pm'?12:0);captureField('time').value=String(hour).padStart(2,'0')+':'+(time12[2]||'00');}
    captureNotice.textContent='Submitted online by the parent. Review and confirm the appointment time before applying; no schedule has been saved.';
    const submittedType=String(item.schedule_type||'').toLowerCase();
    if(submittedType==='trial'||submittedType==='visit')captureNotice.textContent+=' Requested appointment: '+(submittedType==='trial'?'Free Trial':'Visit')+'.';
  }
  function renderParentSubmission(item){
    const line=document.createElement('div');line.className='journey-message-row incoming journey-submission-row';
    const bubble=document.createElement('div');bubble.className='journey-submission-bubble';
    const heading=document.createElement('strong');heading.textContent='★ Parent Information Received';
    const origin=document.createElement('small');origin.textContent='Website form submission · '+conversationDate(item.submitted_at||item.created_at);
    bubble.append(heading,origin);
    const details=[
      ['Parent',item.parent_name],['Child',item.child_name],
      ['Age',Number.isFinite(Number(item.age_years))&&item.age_years!==null?String(item.age_years)+' years'+(Number(item.age_months)>0?', '+item.age_months+' months':''):''],
      ['City',item.city],['Address',item.address],['Contact',item.contact_number],
      ['Requested date',item.preferred_date],['Requested time',item.preferred_time],['Notes',item.notes]
    ];
    const grid=document.createElement('dl');grid.className='journey-submission-details';
    details.forEach(([label,value])=>{if(value===null||value===undefined||String(value).trim()==='')return;const dt=document.createElement('dt');dt.textContent=label;const dd=document.createElement('dd');dd.textContent=String(value);grid.append(dt,dd);});
    bubble.appendChild(grid);
    const scheduledFromSubmission=panel.dataset.stage==='scheduled'&&(!item.ad_journey_id||Number(item.ad_journey_id)===Number(demo.journeyId))&&Number(stage2State?.scheduleRecordedAt)>0&&Number(stage2State.scheduleRecordedAt)>=Number(item.submitted_at||item.created_at||0);
    if(item.status==='awaiting_schedule'&&!scheduledFromSubmission){
      const info=document.createElement('p');info.className='journey-submission-handled';info.textContent='Schedule fields are ready for admin review on the left. Nothing is booked until Save Schedule is approved.';bubble.appendChild(info);
    }else{const done=document.createElement('p');done.className='journey-submission-handled';done.textContent='✓ Schedule Saved · submission retained for history';bubble.appendChild(done);}
    line.appendChild(bubble);return line;
  }
  function showNewlySavedConversationMessage(){
    if(!conversationFocusMessageId)return;
    const id=String(conversationFocusMessageId);
    const match=Array.from(conversationList.querySelectorAll('[data-conversation-message-id]')).find(node=>node.dataset.conversationMessageId===id);
    if(!match)return;
    const viewport=conversationList.getBoundingClientRect(),row=match.getBoundingClientRect();
    conversationList.scrollTop+=row.top-viewport.top-(conversationList.clientHeight-row.height)/2;
    match.classList.add('journey-message-just-saved');
    conversationFocusMessageId=0;
  }
  /*   Pending Luna–Terra replies are drafts, never Messenger messages until admin confirms sending.*/
  function currentInlineAttention(){return window.adsReplyAttentionByJourney?.get(Number(demo.journeyId))||null;}
  /*   The AI turn owns the secure form URL; attention only carries its related read-only data.*/
  function aiParentFormUrl(item){
    const raw=String(item?.ai_turn_data?.parent_form_url||item?.parent_form_url||item?._ai_conversation_turn?.parent_form_url||'').trim();
    if(!raw)return '';
    try{const url=new URL(raw);return url.protocol==='https:'&&url.hostname==='forms.thelittle-nest.com'&&url.searchParams.has('t')?raw:'';}catch(_){return '';}
  }
  function aiMessageForSending(text,item){const message=String(text||'').trim(),url=aiParentFormUrl(item);return url&&!message.includes(url)?message+'\n\n'+url:message;}
  /*   Stage 1B follow-ups are new outreach, not unanswered parent messages.*/
  function isStage1bFollowupAttention(attention){return Number(attention?.ai_trigger_event_id)>0;}
  function currentAiSuggestion(attention){
    if(panel.dataset.stage==='inquiry-follow-up-pending'&&stage1bFollowupSentAt&&isStage1bFollowupAttention(attention))return false;
    if(!attention||Number(attention.unanswered_count)<1||attention.ai_discarded)return false;
    const turnId=Number(attention.ai_turn_id)||0;
    return turnId>0&&(isStage1bFollowupAttention(attention)||Number(attention.ai_trigger_message_id)===Number(attention.last_parent_message_id))&&String(attention.ai_processing_status)==='completed'&&Boolean(String(attention.suggested_reply||'').trim())&&!inlineAiHiddenTurns.has(turnId);
  }
  /*   An appointment confirmation is a reviewable draft until the admin sends or records it. */
  function appointmentConfirmationText(x){
    const d=new Date(Number(x?.scheduledFor)||0);if(!Number.isFinite(d.getTime()))return '';
    const rows=['👩 Parent: '+x.parent,'👧 Child: '+x.child,'🎂 Age: '+x.age,'📅 Date: '+d.toLocaleDateString([],{month:'long',day:'numeric',year:'numeric'}),'🕘 Time: '+d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})].join('\n');
    return 'Hi po! ❤️ Thank you for sending your details.\n\nConfirmed na po ang '+x.typeLabel.toLowerCase()+' schedule ng little one ninyo! 🌷\n\n'+rows+'\n\nSee you po! 💕';
  }
  function activeAppointmentDraft(){
    const x=stage2State,id=Number(demo.journeyId)||0,scheduledAt=Number(x?.scheduledFor)||0;
    if(!id||!scheduledAt||panel.dataset.stage!=='scheduled'||x?.cancelled||parentConfirmationState!==false||pendingConfirmationRef(id,scheduledAt))return null;
    if(appointmentDraft.journeyId!==id||appointmentDraft.scheduledAt!==scheduledAt)appointmentDraft={journeyId:id,scheduledAt,text:appointmentConfirmationText(x),editing:false,busy:false,deleted:false,delivered:false,notice:''};
    return appointmentDraft.deleted||appointmentDraft.delivered?null:appointmentDraft;
  }
  function appointmentDraftRow(){
    const draft=activeAppointmentDraft();if(!draft)return null;
    const row=document.createElement('div');row.className='journey-message-row outgoing ai-draft-row appointment-draft-row';
    const bubble=document.createElement('div');bubble.className='journey-message-bubble ai-draft-bubble';
    const title=document.createElement('div');title.className='ai-draft-title';title.textContent='✦ Appointment Confirmation · NOT SENT';bubble.appendChild(title);
    if(draft.editing){const editor=document.createElement('textarea');editor.className='ai-draft-editor';editor.value=draft.text;editor.maxLength=5000;editor.setAttribute('aria-label','Edit appointment confirmation before sending');editor.addEventListener('input',()=>{draft.text=editor.value;});bubble.appendChild(editor);}
    else{const body=document.createElement('div');body.className='journey-message-text ai-draft-text';body.textContent=draft.text;bubble.appendChild(body);}
    const actions=document.createElement('div');actions.className='ai-draft-actions';
    [['edit',draft.editing?'Done Editing':'Edit'],['delete','Delete'],['copy','Copy'],['post','Post']].forEach(([action,label])=>{const button=document.createElement('button');button.type='button';button.dataset.appointmentAction=action;button.textContent=label;button.disabled=draft.busy;button.hidden=action==='post'&&!canPostToMessenger();if(button.hidden)button.style.display='none';actions.appendChild(button);});
    const status=document.createElement('div');status.className='ai-draft-status';status.setAttribute('role','status');status.textContent=draft.notice;
    bubble.append(actions,status);row.appendChild(bubble);return row;
  }
  function refreshAppointmentDraftRow(){const row=conversationList.querySelector('.appointment-draft-row'),draft=activeAppointmentDraft();if(row&&draft)row.replaceWith(appointmentDraftRow());}
  function appointmentDraftNotice(message){appointmentDraft.notice=String(message||'');const node=conversationList.querySelector('.appointment-draft-row .ai-draft-status');if(node)node.textContent=appointmentDraft.notice;}
  /*   Admin-written Stage 4 follow-up: share the existing inline draft and confirmed sending workflow, with no AI call. */
  function stage4ManualDraftRow(){
    const draft=stage4Draft;if(!draft||draft.delivered||panel.dataset.stage!=='followup'||Number(draft.journeyId)!==Number(demo.journeyId))return null;
    const row=document.createElement('div');row.className='journey-message-row outgoing ai-draft-row stage4-manual-draft-row';
    const bubble=document.createElement('div');bubble.className='journey-message-bubble ai-draft-bubble';
    const title=document.createElement('div');title.className='ai-draft-title';title.textContent=(draft.number===1?'First':'Final')+' Stage 4 Follow-up · MANUAL DRAFT · NOT SENT';bubble.appendChild(title);
    if(draft.editing){const editor=document.createElement('textarea');editor.className='ai-draft-editor';editor.value=draft.text;editor.maxLength=5000;editor.placeholder='Enter response here to send to parent';editor.setAttribute('aria-label','Write the Stage 4 follow-up message');editor.addEventListener('input',()=>{if(stage4Draft===draft)draft.text=editor.value;});bubble.appendChild(editor);}
    else{const body=document.createElement('div');body.className='journey-message-text ai-draft-text';body.textContent=draft.text.trim()||'Enter response here to send to parent';if(!draft.text.trim())body.classList.add('stage4-draft-placeholder');bubble.appendChild(body);}
    const actions=document.createElement('div');actions.className='ai-draft-actions';
    [['edit',draft.editing?'Done Editing':'Edit'],['copy','Copy'],['post','Post']].forEach(([action,label])=>{const button=document.createElement('button');button.type='button';button.dataset.stage4DraftAction=action;button.textContent=label;button.disabled=draft.busy||(action!=='edit'&&!draft.text.trim());button.hidden=action==='post'&&!canPostToMessenger();if(button.hidden)button.style.display='none';actions.appendChild(button);});
    const status=document.createElement('div');status.className='ai-draft-status';status.setAttribute('role','status');status.textContent=draft.notice;bubble.append(actions,status);row.appendChild(bubble);return row;
  }
  function refreshStage4DraftRow(){const row=conversationList.querySelector('.stage4-manual-draft-row');if(row&&stage4Draft)row.replaceWith(stage4ManualDraftRow());}
  function stage4DraftNotice(message){if(!stage4Draft)return;stage4Draft.notice=String(message||'');const status=conversationList.querySelector('.stage4-manual-draft-row .ai-draft-status');if(status)status.textContent=stage4Draft.notice;}
  function updateStage4ManualDraft(journey){
    const number=Number(document.getElementById('stage4FollowUpSentButton').dataset.followUpNumber)||0,dueAt=Number(journey.next_action_at)||0,waiting=journey.current_status==='parent_deciding'&&String(journey.next_action_type||'none')==='none';
    const active=panel.dataset.stage==='followup'&&number>0&&dueAt>0&&dueAt<=Date.now()&&!waiting&&!journey.is_closed&&!journey.is_dormant;
    const old=stage4Draft;
    if(!active)stage4Draft=null;
    else if(!old||old.journeyId!==Number(demo.journeyId)||old.number!==number||old.dueAt!==dueAt)stage4Draft={journeyId:Number(demo.journeyId),number,dueAt,text:'',editing:false,busy:false,delivered:false,notice:''};
    if(old!==stage4Draft){conversationFingerprint='';if(conversationLoading)conversationReloadQueued=true;else if(conversationInquiryId)void loadMessengerConversation(conversationInquiryId,false);}
  }
  function inlineAiRow(attention,waiting=false){
    const row=document.createElement('div');row.className='journey-message-row outgoing ai-draft-row';row.dataset.aiTurnId=String(attention.ai_turn_id||0);
    const bubble=document.createElement('div');bubble.className='journey-message-bubble ai-draft-bubble';
    if(waiting&&aiBirdStages.has(panel.dataset.stage)&&!attention.ai_discarded&&['pending','processing'].includes(String(attention.ai_processing_status||'pending'))){const bird=aiBusyOverlay.querySelector('.journey-ai-bird-stage')?.cloneNode(true);if(bird){bird.classList.add('ai-draft-bird');bubble.appendChild(bird);}}
    const aiFailed=String(attention.ai_processing_status||'').toLowerCase()==='failed';
    const title=document.createElement('div');title.className='ai-draft-title';title.textContent=waiting?(attention.ai_discarded?'AI suggestion deleted · Parent still needs a reply':aiFailed?'Luna–Terra · Unable to prepare suggestion':attention.local_first_message?'Luna–Terra · Preparing your suggested reply…':'Luna–Terra · Preparing updated suggestion…'):'✦ Luna–Terra Suggested Reply · NOT SENT';bubble.appendChild(title);
    if(!waiting){
      const id=Number(attention.ai_turn_id)||0;
      if(inlineAiDraft.turnId!==id)inlineAiDraft={turnId:id,text:String(attention.suggested_reply||'').trim(),editing:false,posting:false,busy:false,notice:''};
      if(inlineAiDraft.editing){const editor=document.createElement('textarea');editor.className='ai-draft-editor';editor.value=inlineAiDraft.text;editor.maxLength=5000;editor.setAttribute('aria-label','Edit pending AI reply');editor.addEventListener('input',()=>{if(inlineAiDraft.turnId===id)inlineAiDraft.text=editor.value;});bubble.appendChild(editor);}
      else{const text=document.createElement('div');text.className='journey-message-text ai-draft-text';text.textContent=inlineAiDraft.text;bubble.appendChild(text);}
      const formUrl=aiParentFormUrl(attention);
      if(formUrl&&!inlineAiDraft.text.includes(formUrl)){const form=document.createElement('div');form.className='journey-message-text ai-draft-form-link';form.style.overflowWrap='anywhere';const link=document.createElement('a');link.href=formUrl;link.textContent=formUrl;link.target='_blank';link.rel='noopener noreferrer';form.appendChild(link);bubble.appendChild(form);}
      const actions=document.createElement('div');actions.className='ai-draft-actions';
      const buttons=[['edit',inlineAiDraft.editing?'Done Editing':'Edit'],['delete','Delete'],['copy','Copy'],['post','Post']];
      buttons.forEach(([action,label])=>{const button=document.createElement('button');button.type='button';button.dataset.inlineAiAction=action;button.textContent=label;button.disabled=inlineAiDraft.busy;button.hidden=action==='post'&&!canPostToMessenger();if(button.hidden)button.style.display='none';actions.appendChild(button);});
      bubble.appendChild(actions);
    }
    const status=document.createElement('div');status.className='ai-draft-status';status.setAttribute('role','status');status.textContent=waiting?(aiFailed&&!attention.ai_discarded?'Parent still needs a reply. Use Manual reply below.':''):inlineAiDraft.notice;bubble.appendChild(status);row.appendChild(bubble);return row;
  }
  function refreshInlineAiRow(){const old=conversationList.querySelector('.ai-draft-row:not(.appointment-draft-row)');const attention=currentInlineAttention();if(!old||!attention)return;const waiting=!currentAiSuggestion(attention);old.replaceWith(inlineAiRow(attention,waiting));}
  function inlineAiNotice(message){inlineAiDraft.notice=String(message||'');const status=conversationList.querySelector('.ai-draft-row:not(.appointment-draft-row) .ai-draft-status');if(status)status.textContent=inlineAiDraft.notice;}
  async function verifyInlineAiCurrent(id,lastParentMessageId,expectedFormUrl){
    const response=await fetch(AI_REPLY_ATTENTION_ENDPOINT,{headers:{Authorization:'Bearer '+journeyToken},cache:'no-store'});
    if(!response.ok)throw Error('Could not verify latest parent messages. Nothing was recorded.');
    const data=await response.json(),items=Array.isArray(data.replies)?data.replies:[];
    const found=items.find(item=>Number(item.ad_journey_id)===Number(demo.journeyId));
    if(!found||Number(found.ai_turn_id)!==id||Number(found.last_parent_message_id)!==lastParentMessageId||!currentAiSuggestion(found)||aiParentFormUrl(found)!==expectedFormUrl)throw Error('The parent conversation or form link has changed. Review the updated suggestion.');
  }
  conversationList.addEventListener('click',async event=>{
    const button=event.target.closest('button[data-inline-ai-action]');if(!button)return;
    const action=button.dataset.inlineAiAction,attention=currentInlineAttention(),turnId=Number(attention?.ai_turn_id)||0;
    if(!turnId||!currentAiSuggestion(attention)||inlineAiDraft.turnId!==turnId)return;
    if(!lockOwned||lockPending||lockJourneyId!==Number(demo.journeyId)){inlineAiNotice('Take Control before changing or posting this reply.');return;}
    if(inlineAiDraft.busy)return;
    if(action==='edit'){inlineAiDraft.editing=!inlineAiDraft.editing;inlineAiDraft.notice='';refreshInlineAiRow();return;}
    if(action==='delete'){
      if(!window.confirm('Delete this AI suggestion? The parent will remain marked as needing a reply.'))return;
      inlineAiDraft.busy=true;refreshInlineAiRow();
      try{
        const response=await fetch(AI_REPLY_DISCARD_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify({ad_journey_id:Number(demo.journeyId),ai_turn_id:turnId})});
        const data=await response.json().catch(()=>({}));
        if(!response.ok||data.ai_discarded!==true)throw Error(data.message||data.error||'Could not discard the AI suggestion.');
        inlineAiHiddenTurns.add(turnId);inlineAiDraft={turnId:0,text:'',editing:false,posting:false,busy:false,notice:''};conversationFingerprint='';window.dispatchEvent(new Event('ads-reply-attention-refresh-request'));void loadMessengerConversation(conversationInquiryId,false);
      }catch(error){inlineAiDraft.busy=false;inlineAiNotice(error.message||'Could not delete the suggestion.');refreshInlineAiRow();}
      return;
    }
    if(action==='copy'||action==='post'){
      const journeyId=Number(demo.journeyId),inquiryId=Number(conversationInquiryId),message=aiMessageForSending(inlineAiDraft.text,attention),lastParentId=Number(attention.last_parent_message_id);
      if(!message){inlineAiNotice('Write a reply before sending.');return;}
      if(action==='post'&&!canPostToMessenger())return;
    if(action==='post'&&!await window.adsJourneyConfirmReplyPost())return;
    if(action==='post'&&!canPostToMessenger()){refreshMessengerPostAvailability();return;}
      const progressRun=showReplyProgress(action==='copy'?'Copying message…':'Sending to Messenger…');
      /*   Copy stays the production workflow: copy immediately, then record through Xano. */
      if(action==='copy'){
        try{if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable.');await navigator.clipboard.writeText(message);}
        catch(error){hideReplyProgress(progressRun);inlineAiNotice('Could not copy. Allow clipboard access and try again.');return;}
      }
      updateReplyProgress(progressRun,action==='copy'?'Recording copied reply…':'Sending to Messenger…');
      inlineAiDraft.busy=true;inlineAiDraft.editing=false;inlineAiDraft.notice=action==='copy'?'Copied. Recording the reply…':'Sending directly to Messenger…';refreshInlineAiRow();
      try{
        await verifyInlineAiCurrent(turnId,lastParentId,aiParentFormUrl(attention));
        const endpoint=action==='copy'?'ad_reply_record_sent':'ad_messenger_send';
        const payload=action==='copy'?{ad_journey_id:journeyId,ad_inquiry_id:inquiryId,response_text:message,question_id:0,language:replyLanguage.value,reply_source:'admin_composed',ai_turn_id:turnId}:{journey_id:journeyId,message_text:message};
        const response=await fetch(API+'/'+endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify(payload)});
        const data=await response.json().catch(()=>({}));
        const saved=action==='copy'?data.message:data.outgoing_message;
        if(!response.ok||data.success===false||!saved?.id||(action==='post'&&!String(saved.message_id||'').trim())){
          const explanation=typeof data.message==='string'?data.message:(typeof data.error==='string'?data.error:(data.error?.message||data.code||'No confirmed outgoing message returned'));
          throw Error(action==='post'?'Meta send not confirmed: '+explanation:'Copy recorded failed: '+explanation);
        }
        inlineAiHiddenTurns.add(turnId);inlineAiSentKeys.add(turnId+':'+lastParentId);inlineAiDraft={turnId:0,text:'',editing:false,posting:false,busy:false,notice:''};conversationFingerprint='';
        if(replyAiDraftActive&&!replyManualMode){replyEditor.value='';replyAiDraftActive=false;replyMatchLabel.textContent='Reply sent and recorded';replyStatus.textContent='';updateReplyButton();}
        window.dispatchEvent(new Event('ads-reply-attention-refresh-request'));
        void loadMessengerConversation(inquiryId,false,saved.id);
      }catch(error){
        inlineAiDraft.busy=false;
        inlineAiNotice(action==='copy'?'Message copied, but Xano did not confirm recording: '+(error.message||'Please check the conversation before copying again.'):'Send not confirmed. Check Messenger before retrying. '+(error.message||''));
        refreshInlineAiRow();
      }finally{hideReplyProgress(progressRun);}
      return;
    }
  });
  /*   Copy & Record or Post: a real outgoing message must succeed before the Stage 4 waiting timer starts. */
  conversationList.addEventListener('click',async event=>{
    const button=event.target.closest('button[data-stage4-draft-action]');if(!button)return;
    const draft=stage4Draft,action=button.dataset.stage4DraftAction;
    if(!draft||draft.busy||draft.delivered||Number(draft.journeyId)!==Number(demo.journeyId)||panel.dataset.stage!=='followup')return;
    const journeyId=Number(demo.journeyId),inquiryId=Number(conversationInquiryId);
    if(!lockOwned||lockPending||lockJourneyId!==journeyId){stage4DraftNotice('Take Control before editing or sending this follow-up.');return;}
    if(action==='edit'){draft.editing=!draft.editing;draft.notice='';refreshStage4DraftRow();if(draft.editing)conversationList.querySelector('.stage4-manual-draft-row .ai-draft-editor')?.focus();return;}
    if(action!=='copy'&&action!=='post')return;
    const message=draft.text.trim();if(!message){stage4DraftNotice('Write a follow-up message before sending.');return;}
    if(action==='post'&&!canPostToMessenger())return;
    if(action==='post'&&!await window.adsJourneyConfirmReplyPost())return;
    if(action==='post'&&!canPostToMessenger()){refreshMessengerPostAvailability();return;}
    const progressRun=showReplyProgress(action==='copy'?'Copying follow-up…':'Sending follow-up to Messenger…');
    if(action==='copy'){try{if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable');await navigator.clipboard.writeText(message);}catch(error){hideReplyProgress(progressRun);stage4DraftNotice('Could not copy the message. Check clipboard permissions.');return;}}
    draft.busy=true;draft.editing=false;draft.notice=action==='copy'?'Copied. Recording sent message…':'Posting to Messenger…';refreshStage4DraftRow();
    try{
      if(Number(demo.journeyId)!==journeyId||stage4Draft!==draft)throw Error('The journey changed. Review it again before sending.');
      const endpoint=action==='copy'?'ad_reply_record_sent':'ad_messenger_send';
      const payload=action==='copy'?{ad_journey_id:journeyId,ad_inquiry_id:inquiryId,response_text:message,question_id:0,language:'taglish',reply_source:'admin_composed'}:{journey_id:journeyId,message_text:message};
      const response=await fetch(API+'/'+endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify(payload)});
      const data=await response.json().catch(()=>({})),saved=action==='copy'?data.message:data.outgoing_message;
      if(!response.ok||data.success===false||!saved?.id||(action==='post'&&!String(saved.message_id||'').trim()))throw Error(typeof data.message==='string'?data.message:(data.error?.message||data.error||data.code||'No confirmed outgoing message returned'));
      draft.delivered=true;draft.busy=false;updateReplyProgress(progressRun,'Recording Stage 4 follow-up…');
      let confirmed=false,confirmError='';
      try{
        const note=draft.number===1?'Initial Stage 4 follow-up sent to parent.':'Final Stage 4 follow-up sent to parent.';
        const result=await fetch(API+'/ad_journey_stage4_followup_sent',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify({journey_id:journeyId,note})});
        const savedResult=await result.json().catch(()=>({}));
        if(!result.ok||savedResult.success!==true)throw Error(typeof savedResult.message==='string'?savedResult.message:(typeof savedResult.error==='string'?savedResult.error:'Follow-up confirmation could not be saved.'));
        confirmed=true;usageEvent('stage4_follow_up_sent',{module:'journey_panel',action:action,target:'journey',journey_id:journeyId,franchise_id:demo.franchiseId||0,follow_up_number:draft.number});
      }catch(error){confirmError=error.message||'Follow-up confirmation could not be saved.';}
      if(Number(demo.journeyId)!==journeyId)return;
      conversationFingerprint='';await loadMessengerConversation(inquiryId,false,saved.id);
      if(confirmed){await loadFollowUpDetail();if(typeof loadBoard==='function')await loadBoard();}
      else document.getElementById('stage4FollowUpFeedback').textContent='Message saved as sent, but the follow-up timer was not updated. Use Confirm Follow-up Sent here; do not send again. '+confirmError;
    }catch(error){
      if(stage4Draft===draft&&!draft.delivered){draft.busy=false;stage4DraftNotice(action==='copy'?'Message copied, but recording was not confirmed. Check Conversation before trying again. '+(error.message||''):'Send not confirmed. Check Messenger before trying again. '+(error.message||''));refreshStage4DraftRow();}
    }finally{hideReplyProgress(progressRun);}
  });
  /*   Confirmation actions share the live message endpoints; never auto-send or auto-record. */
  conversationList.addEventListener('click',async event=>{
    const button=event.target.closest('button[data-appointment-action]');if(!button)return;
    const action=button.dataset.appointmentAction,draft=activeAppointmentDraft();
    if(!draft||draft.busy)return;
    const journeyId=Number(demo.journeyId),inquiryId=Number(conversationInquiryId),scheduledAt=Number(stage2State?.scheduledFor);
    if(!lockOwned||lockPending||lockJourneyId!==journeyId){appointmentDraftNotice('Take Control before sending this confirmation.');return;}
    if(action==='edit'){draft.editing=!draft.editing;draft.notice='';refreshAppointmentDraftRow();return;}
    if(action==='delete'){
      if(!window.confirm('Remove this unsent appointment confirmation draft? No message will be sent.'))return;
      draft.deleted=true;conversationFingerprint='';void loadMessengerConversation(inquiryId,false);return;
    }
    if(action!=='copy'&&action!=='post')return;
    const message=draft.text.trim();
    if(!message){appointmentDraftNotice('Write a confirmation before sending.');return;}
    if(action==='post'&&!canPostToMessenger())return;
    if(action==='post'&&!await window.adsJourneyConfirmReplyPost())return;
    if(action==='post'&&!canPostToMessenger()){refreshMessengerPostAvailability();return;}
    if(action==='copy'){
      try{if(!navigator.clipboard?.writeText)throw Error('Clipboard unavailable.');await navigator.clipboard.writeText(message);}
      catch(_){appointmentDraftNotice('Could not copy. Allow clipboard access and try again.');return;}
    }
    draft.busy=true;draft.editing=false;draft.notice=action==='copy'?'Copied. Recording the confirmation…':'Sending confirmation through Messenger…';refreshAppointmentDraftRow();
    try{
      if(Number(demo.journeyId)!==journeyId||Number(stage2State?.scheduledFor)!==scheduledAt)throw Error('Appointment changed. Reopen the journey.');
      const endpoint=action==='copy'?'ad_reply_record_sent':'ad_messenger_send';
      const payload=action==='copy'?{ad_journey_id:journeyId,ad_inquiry_id:inquiryId,response_text:message,question_id:0,language:'taglish',reply_source:'parent_appointment_confirmation'}:{journey_id:journeyId,message_text:message};
      const response=await fetch(API+'/'+endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify(payload)});
      const data=await response.json().catch(()=>({}));
      const saved=action==='copy'?data.message:data.outgoing_message;
      if(!response.ok||data.success===false||!saved?.id||(action==='post'&&!String(saved.message_id||'').trim()))throw Error(typeof data.message==='string'?data.message:(data.error?.message||data.error||data.code||'No confirmed outgoing message returned'));
      draft.delivered=true;draft.busy=false;
      rememberConfirmationRef(journeyId,scheduledAt,saved.id);
      let confirmed=false;
      try{await saveConfirmationReference(journeyId,scheduledAt,saved.id);confirmed=true;}
      catch(error){confirmed=await readConfirmationStatus(journeyId,scheduledAt).catch(()=>false);if(!confirmed)console.warn('Confirmation recorded, but its schedule status needs verification:',error);}
      if(Number(demo.journeyId)!==journeyId||Number(stage2State?.scheduledFor)!==scheduledAt)return;
      parentConfirmationState=confirmed?true:null;
      if(confirmed){clearConfirmationRef(journeyId);window.dispatchEvent(new Event('parent-confirmation-recorded'));}
      else document.getElementById('scheduleSavedHelp').textContent='Confirmation was recorded, but its status needs verification. Use Retry Saving Confirmation Status; do not send again.';
      showParentConfirmationGate();
      conversationFingerprint='';window.dispatchEvent(new Event('ads-reply-attention-refresh-request'));
      await loadMessengerConversation(inquiryId,false,saved.id);
    }catch(error){
      draft.busy=false;
      appointmentDraftNotice(action==='copy'?'Message copied, but recording was not confirmed. Check Conversation before retrying. '+(error.message||''):'Send not confirmed. Check Messenger before trying again. '+(error.message||''));
      refreshAppointmentDraftRow();
    }
  });
  window.addEventListener('ads-reply-attention-changed',()=>{if(!panel.classList.contains('open')||!conversationInquiryId)return;if(conversationLoading){conversationReloadQueued=true;return;}void loadMessengerConversation(conversationInquiryId,false);});
  async function loadMessengerConversation(inquiryId,initial=false,focusMessageId=0){
    if(focusMessageId)conversationFocusMessageId=Number(focusMessageId)||0;
    if(conversationLoading)return;
    const request=++conversationRequest;conversationLoading=true;
    if(initial){setJourneyRightView('conversation');conversationNotice('Loading conversation…');}
    if(!inquiryId){conversationNotice('This journey has no linked inquiry.');conversationLoading=false;return;}
    try{
      const [response,formsResponse]=await Promise.all([
        fetch(API+'/ad_messenger_conversation?ad_inquiry_id='+encodeURIComponent(inquiryId),{headers:{Authorization:'Bearer '+journeyToken}}),
        fetch(API+'/ad_parent_form_submissions?ad_inquiry_id='+encodeURIComponent(inquiryId),{headers:{Authorization:'Bearer '+journeyToken},cache:'no-store'}).catch(()=>null)
      ]);
      if(request!==conversationRequest)return;
      if(!response.ok)throw Error('Conversation request failed ('+response.status+').');
      const data=await response.json();
      const fdata=formsResponse?.ok?await formsResponse.json().catch(()=>({})):{};
      if(request!==conversationRequest)return;
      const messages=Array.isArray(data.messages)?data.messages:(Array.isArray(data.messages?.items)?data.messages.items:(Array.isArray(data.messages?.records)?data.messages.records:[]));
      const forms=Array.isArray(fdata.submissions)?fdata.submissions:[];
      setMessengerLastParentAt(messages.filter(item=>item.direction==='inbound'||item.direction==='incoming').reduce((latest,item)=>Math.max(latest,Number(item.message_timestamp)||0),0));
      if(panel.dataset.stage==='inquiry-follow-up-pending'){
        stage1bLastMessageAt=messengerLastParentAt;
        updateStage1bTiming();
      }
      if(formsResponse?.ok&&['inquiry','inquiry-followup'].includes(panel.dataset.stage)){
        const received=forms.some(item=>item.status==='awaiting_schedule'&&(!item.ad_journey_id||Number(item.ad_journey_id)===Number(demo.journeyId)));
        if(scheduleFormReceived!==received){scheduleFormReceived=received;syncScheduleAction(document.querySelector('input[name="visitType"]:checked')?.value||'trial');}
        const pending=forms.filter(item=>item.status==='awaiting_schedule'&&(!item.ad_journey_id||Number(item.ad_journey_id)===Number(demo.journeyId))).sort((a,b)=>(Number(b.submitted_at||b.created_at)||0)-(Number(a.submitted_at||a.created_at)||0));
        if(pending.length)prepareScheduleFromParentForm(pending[0]);
      }
      /*   A sent reply newer than the last parent message closes that pending reply, even if attention polling is stale.*/
       const attention=currentInlineAttention(),sentKey=Number(attention?.ai_turn_id)+':'+Number(attention?.last_parent_message_id);
       const latestOutgoingAt=messages.filter(item=>item.direction==='outbound'||item.direction==='outgoing').reduce((max,item)=>Math.max(max,Number(item.message_timestamp||item.created_at)||0),0);
       const lastParentAt=Number(attention?.last_parent_at)||0;
       const alreadyReplied=lastParentAt>0&&latestOutgoingAt>=lastParentAt;
       const hasUnanswered=attention&&!(panel.dataset.stage==='inquiry-follow-up-pending'&&stage1bFollowupSentAt&&isStage1bFollowupAttention(attention))&&Number(attention.unanswered_count)>0&&!inlineAiSentKeys.has(sentKey)&&(!alreadyReplied||isStage1bFollowupAttention(attention));
      const aiKind=['service','unclassified','loading'].includes(panel.dataset.messageRoute)?null:(hasUnanswered?(currentAiSuggestion(attention)?'ai':'ai-waiting'):null);
      const localAiPending=firstSalesAiPending&&Number(firstSalesAiPending.journeyId)===Number(demo.journeyId)&&Number(firstSalesAiPending.inquiryId)===Number(inquiryId)&&Date.now()-firstSalesAiPending.startedAt<60000&&!currentAiSuggestion(attention);
      if(firstSalesAiPending&&Number(firstSalesAiPending.journeyId)===Number(demo.journeyId)&&!localAiPending)firstSalesAiPending=null;
      const timeline=[
        ...messages.map(item=>({kind:'message',item,timestamp:Number(item.message_timestamp||item.created_at)||0})),
        ...forms.map(item=>({kind:'form',item,timestamp:Number(item.submitted_at||item.created_at)||0})),
        ...(aiKind?[{kind:aiKind,item:attention,timestamp:Math.max(Number(attention.last_parent_at)||0,...messages.map(m=>Number(m.message_timestamp||m.created_at)||0))+1}]:[]),
        ...(localAiPending&&!aiKind?[{kind:'ai-local-pending',item:{ai_turn_id:0,ai_processing_status:'processing',local_first_message:true},timestamp:Math.max(0,...messages.map(m=>Number(m.message_timestamp||m.created_at)||0))+1}]:[]),
        ...(activeAppointmentDraft()?[{kind:'appointment-draft',item:appointmentDraft,timestamp:Math.max(Number(stage2State?.scheduleRecordedAt)||0,...messages.map(m=>Number(m.message_timestamp||m.created_at)||0),...forms.map(f=>Number(f.submitted_at||f.created_at)||0))+2}]:[]),
        ...(stage4ManualDraftRow()?[{kind:'stage4-draft',item:stage4Draft,timestamp:Math.max(...messages.map(m=>Number(m.message_timestamp||m.created_at)||0),...forms.map(f=>Number(f.submitted_at||f.created_at)||0),0)+3}]:[])
      ].sort((a,b)=>a.timestamp-b.timestamp);
      const fingerprint=JSON.stringify(timeline.map(({kind,item,timestamp})=>kind==='form'?[kind,item.id,item.status,timestamp]:kind==='ai'||kind==='ai-waiting'||kind==='ai-local-pending'?[kind,item.ai_turn_id,item.last_parent_message_id,item.ai_trigger_message_id,item.ai_trigger_event_id,aiParentFormUrl(item),item.suggested_reply,item.ai_discarded,item.ai_processing_status,timestamp]:kind==='appointment-draft'?[kind,item.journeyId,item.scheduledAt,timestamp]:kind==='stage4-draft'?[kind,item.journeyId,item.number,item.dueAt,timestamp]:[kind,item.id,item.message_id,item.message_text,item.direction,timestamp]));
      if(fingerprint===conversationFingerprint){showNewlySavedConversationMessage();return;}
      conversationFingerprint=fingerprint;
      if(!timeline.length){conversationNotice('No conversation messages or parent forms recorded yet.');return;}
      const nearBottom=conversationList.scrollHeight-conversationList.scrollTop-conversationList.clientHeight<70,previousScroll=conversationList.scrollTop;
      const fragment=document.createDocumentFragment();
      /*   Sender attribution must come from the saved message, never the admin viewing it. */
      const outgoingSenderName=item=>{
        const adminId=Number(item.ad_user_id)||0;
        const admin=item._ad_user||{};
        const storedName=String(admin.name||admin.full_name||item.ad_user_name||'').trim();
        if(adminId)return storedName||'Admin #'+adminId;
        if(storedName)return storedName;
        if(item.actor_type==='system'||item.sender_type==='system'||item.message_origin==='meta'||item.source==='meta'||item.raw_payload?.entry?.[0]?.messaging?.[0]?.message?.is_echo===true)return 'System';
        return 'Sender not recorded';
      };
      let previousConversationDay='';
      timeline.forEach(({kind,item,timestamp})=>{
        /*   Only recorded messages and submitted forms receive date separators; AI drafts remain unsent.*/
        if((kind==='message'||kind==='form')&&timestamp>0){
          const date=new Date(timestamp);
          const day=date.toLocaleDateString('en-US',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'});
          if(day!==previousConversationDay){
            const divider=document.createElement('div');divider.className='journey-conversation-date-break';divider.setAttribute('role','separator');
            divider.textContent=date.toLocaleDateString('en-US',{timeZone:'Asia/Manila',month:'long',day:'numeric',year:'numeric'});
            fragment.appendChild(divider);previousConversationDay=day;
          }
        }
        if(kind==='form'){fragment.appendChild(renderParentSubmission(item));return;}
        if(kind==='appointment-draft'){const draftRow=appointmentDraftRow();if(draftRow)fragment.appendChild(draftRow);return;}
        if(kind==='stage4-draft'){const draftRow=stage4ManualDraftRow();if(draftRow)fragment.appendChild(draftRow);return;}
        if(kind==='ai'||kind==='ai-waiting'||kind==='ai-local-pending'){fragment.appendChild(inlineAiRow(item,kind!=='ai'));return;}
        const outgoing=item.direction==='outbound'||item.direction==='outgoing';
        const line=document.createElement('div');line.className='journey-message-row '+(outgoing?'outgoing':'incoming');line.dataset.conversationMessageId=String(item.id);line.dataset.recordCorrectable=String(!String(item.message_id||'').trim());
        const bubble=document.createElement('div');bubble.className='journey-message-bubble';
        const body=document.createElement('div');body.className='journey-message-text';body.textContent=item.message_text||'Message without text';
        const meta=document.createElement('div');meta.className='journey-message-meta';
        const occurredAt=Number(item.message_timestamp)||Number(item.created_at)||0,recordedAt=Number(item.created_at)||0;
        const originalTime=conversationDate(occurredAt),recordedTime=conversationDate(recordedAt);
        const outgoingName=outgoingSenderName(item);
        meta.textContent=(outgoing?outgoingName:'Parent')+(originalTime?' · Sent '+originalTime:'');
        /*   Show the audit entry time separately when an older Messenger message was added later */
        if(originalTime&&recordedTime&&Math.abs(recordedAt-occurredAt)>120000){
          const recorded=document.createElement('span');recorded.className='journey-message-recorded';recorded.textContent='Recorded '+recordedTime;meta.appendChild(recorded);
        }
        bubble.append(body,meta);line.appendChild(bubble);fragment.appendChild(line);
      });
      conversationList.replaceChildren(fragment);
      conversationList.scrollTop=initial||nearBottom?conversationList.scrollHeight:previousScroll;
      /*   Finish the initial scroll after the panel and conversation have laid out. */
      if(initial){
        const scrollToLatest=()=>{if(request===conversationRequest&&conversationInquiryId===inquiryId&&panel.classList.contains('open'))conversationList.scrollTop=conversationList.scrollHeight;};
        requestAnimationFrame(()=>requestAnimationFrame(scrollToLatest));
      }
      showNewlySavedConversationMessage();
    }catch(error){if(request===conversationRequest&&initial)conversationNotice('Unable to load Messenger conversation. Please reopen this inquiry.');}
    finally{conversationLoading=false;if(conversationReloadQueued&&panel.classList.contains('open')&&conversationInquiryId){conversationReloadQueued=false;void loadMessengerConversation(conversationInquiryId,false);}}
  }
  window.addEventListener('journey-conversation-corrected',()=>{conversationFingerprint='';if(conversationInquiryId)loadMessengerConversation(conversationInquiryId,false);});
  const panel=document.getElementById('journeyPanel'),backdrop=document.getElementById('journeyBackdrop');
  /*   admin control lease — one editor per journey*/
  const lockControls=document.createElement('div');lockControls.className='journey-lock-controls';
  lockControls.innerHTML='<span id="journeyLockStatus" class="journey-lock-status" role="status">View only</span><button id="journeyTakeControl" class="secondary-button" type="button">Take Control</button><button id="journeyReleaseControl" class="secondary-button" type="button" hidden>Release Lock</button>';
  document.querySelector('#journeyPanel .journey-panel-head-actions').prepend(lockControls);
  const lockStatus=document.getElementById('journeyLockStatus');
  const takeControlButton=document.getElementById('journeyTakeControl');
  const releaseControlButton=document.getElementById('journeyReleaseControl');
  let lockJourneyId=0,lockOwned=false,lockPending=false,lockTimer=null,lockGeneration=0,lockNeedsRecheck=false,lockRenewGeneration=0,lockRecoveryTimer=null,lockRecoveryAttempt=0;
  const LOCK_RENEW_MS=20000,LOCK_TIMEOUT_MS=8000,LOCK_RETRY_DELAYS_MS=[1500,3000,5000,8000];
  function lockMessage(message){lockStatus.textContent=message;}
  function updateLockControls(){
    takeControlButton.hidden=lockOwned;releaseControlButton.hidden=!lockOwned;
    takeControlButton.disabled=lockPending||!demo.journeyId;releaseControlButton.disabled=lockPending;
    panel.dataset.lockOwned=lockOwned?'true':'false';syncServiceResolveButton();
  }
  async function lockApi(endpoint,journeyId){
    const controller=new AbortController(),timeout=setTimeout(()=>controller.abort(),LOCK_TIMEOUT_MS);
    try{
      const response=await fetch(API+'/'+endpoint,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify({ad_journey_id:journeyId}),signal:controller.signal});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||data.success!==true)throw new Error(data.message||data.error||'Unable to change inquiry lock.');
      return data;
    }catch(error){
      if(error?.name==='AbortError')throw new Error('Lock request timed out. Use Take Control to retry.');
      throw error;
    }finally{clearTimeout(timeout);}
  }
  function stopLockRenewal(){if(lockTimer!==null){clearInterval(lockTimer);lockTimer=null;}}
  function stopLockRecovery(){if(lockRecoveryTimer!==null){clearTimeout(lockRecoveryTimer);lockRecoveryTimer=null;}lockRecoveryAttempt=0;}
  function queueLockRecovery(journeyId){
    if(lockRecoveryTimer!==null||document.hidden||!panel.classList.contains('open')||Number(demo.journeyId)!==journeyId||lockOwned||lockPending)return;
    if(lockRecoveryAttempt>=LOCK_RETRY_DELAYS_MS.length){lockMessage('Control unavailable — use Take Control to retry.');return;}
    const delay=LOCK_RETRY_DELAYS_MS[lockRecoveryAttempt++];
    lockMessage('Reconnecting control…');
    lockRecoveryTimer=setTimeout(()=>{
      lockRecoveryTimer=null;
      if(!document.hidden&&panel.classList.contains('open')&&Number(demo.journeyId)===journeyId&&!lockOwned&&!lockPending)takeControlButton.click();
    },delay);
  }
  function loseLock(message){
    ++lockGeneration;stopLockRenewal();lockNeedsRecheck=false;lockOwned=false;lockPending=false;lockJourneyId=0;lockMessage(message||'View only');updateLockControls();queueLockRecovery(Number(demo.journeyId)||0);
  }
  async function releaseHeldLock(){
    stopLockRecovery();
    const journeyId=lockOwned?lockJourneyId:0;
    ++lockGeneration;stopLockRenewal();lockNeedsRecheck=false;lockOwned=false;lockJourneyId=0;lockPending=false;lockMessage('View only');updateLockControls();
    if(!journeyId)return;
    try{await lockApi('ad_journey_lock_release',journeyId);}
    catch(error){if(panel.classList.contains('open'))lockMessage('Release could not be confirmed; the lease will expire automatically.');}
  }
  async function renewHeldLock(generation){
    if(generation!==lockGeneration||lockRenewGeneration===generation||!lockOwned||lockPending||!lockJourneyId||document.hidden)return;
    const id=lockJourneyId;lockRenewGeneration=generation;
    try{
      await lockApi('ad_journey_lock_acquire',id);
      if(generation===lockGeneration&&lockOwned&&lockJourneyId===id)lockMessage('You have control');
    }catch(error){if(generation===lockGeneration)loseLock('Control could not be verified — take control again to edit.');}
    finally{if(lockRenewGeneration===generation)lockRenewGeneration=0;}
  }
  takeControlButton.addEventListener('click',async event=>{
    if(event.isTrusted)stopLockRecovery();
    const id=Number(demo.journeyId)||0;
    if(!id||lockPending||lockOwned)return;
    lockNeedsRecheck=false;lockPending=true;updateLockControls();lockMessage('Taking control…');
    const generation=++lockGeneration;
    try{
      await lockApi('ad_journey_lock_acquire',id);
      if(generation!==lockGeneration||!panel.classList.contains('open')||Number(demo.journeyId)!==id){
        /*   Do not release a newer acquisition of the same card from a stale response. */
        if(!panel.classList.contains('open')||Number(demo.journeyId)!==id){
          try{await lockApi('ad_journey_lock_release',id);}catch(_error){}
        }
        return;
      }
      lockJourneyId=id;lockOwned=true;lockMessage('You have control');stopLockRecovery();
      stopLockRenewal();lockTimer=setInterval(()=>renewHeldLock(generation),LOCK_RENEW_MS);
      if(panel.dataset.stage==='scheduled'&&stage2State&&parentConfirmationState!==true)void loadParentConfirmation(stage2State.scheduledFor);
    }catch(error){if(generation===lockGeneration)lockMessage('View only — '+(error.message||'Unable to take control.'));}
    finally{if(generation===lockGeneration){lockPending=false;updateLockControls();if(!lockOwned)queueLockRecovery(id);}}
  });
  releaseControlButton.addEventListener('click',()=>{if(!lockPending)releaseHeldLock();});
  /*   Revalidate only after a hidden tab returns, never on ordinary focus while owned. */
  async function revalidateVisibleLock(){
    if(!lockNeedsRecheck||document.hidden||!panel.classList.contains('open')||!demo.journeyId||lockPending||lockOwned)return;
    const id=Number(demo.journeyId),generation=++lockGeneration;
    lockNeedsRecheck=false;stopLockRenewal();lockPending=true;
    lockMessage('Checking control…');updateLockControls();
    try{
      await lockApi('ad_journey_lock_acquire',id);
      if(generation!==lockGeneration||!panel.classList.contains('open')||Number(demo.journeyId)!==id){
        if(!panel.classList.contains('open')||Number(demo.journeyId)!==id){
          try{await lockApi('ad_journey_lock_release',id);}catch(_error){}
        }
        return;
      }
      lockJourneyId=id;lockOwned=true;lockMessage('You have control');stopLockRecovery();
      lockTimer=setInterval(()=>renewHeldLock(generation),LOCK_RENEW_MS);
    }catch(error){if(generation===lockGeneration)lockMessage('View only — '+(error.message||'Unable to confirm control.'));}
    finally{if(generation===lockGeneration){lockPending=false;updateLockControls();if(!lockOwned)queueLockRecovery(id);}}
  }
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){
      if(!panel.classList.contains('open')||(!lockOwned&&!lockPending))return;
      lockNeedsRecheck=true;++lockGeneration;stopLockRenewal();lockOwned=false;lockJourneyId=0;lockPending=false;
      lockMessage('Control will be checked when you return');updateLockControls();
    }else{revalidateVisibleLock();if(!lockOwned&&!lockPending&&!lockNeedsRecheck)queueLockRecovery(Number(demo.journeyId)||0);}
  });
  window.addEventListener('focus',()=>{if(!document.hidden)revalidateVisibleLock();});
  ['click','submit'].forEach(type=>panel.addEventListener(type,event=>{
    if(lockOwned)return;
    if(!event.target.closest('.journey-panel-main, .journey-action-dock'))return;
    if(type==='click'&&!event.target.closest('button,input,select,textarea,label'))return;
    event.preventDefault();event.stopImmediatePropagation();
    lockMessage('Take Control to edit this journey.');
  },true));

  /*   ask permission before submitting any parent-facing or stage-changing action*/
  const confirmedEvents=new WeakSet();
  const actionClicks={
    confirmUndoEnrollment:'ad_journey_undo_enrollment',stage4FollowUpSentButton:'ad_journey_stage4_followup_sent'
  };
  const actionForms={
    scheduleForm:()=>document.querySelector('input[name="visitType"]:checked')?.value==='enroll'?'ad_journey_enrolled_stage1':document.querySelector('input[name="visitType"]:checked')?.value==='message'?'ad_journey_parent_message':'ad_journey_schedule',
    enrolledForm:()=> 'ad_journey_enrolled_stage4',
    rescheduleForm:()=> 'ad_journey_reschedule',
    cancelAppointmentForm:()=> 'ad_journey_cancel',
    followUpLaterForm:()=> 'ad_journey_parent_deciding',
    notInterestedForm:()=> 'ad_journey_not_interested',
    stage1NotInterestedForm:()=> 'ad_journey_not_interested',
    stage3RescheduleForm:()=> 'ad_journey_reschedule'
  };
  panel.addEventListener('click',event=>{
    const target=event.target.closest('button');
    if(!target||confirmedEvents.has(target))return;
    let action=actionClicks[target.id];
    if(target.classList.contains('franchise-result-button'))action=target.dataset.result==='enrolled'?'ad_journey_enrolled_stage4':'ad_journey_result_stage';
    if(target.classList.contains('stage3-result-button'))action=target.dataset.result==='enrolled'?'ad_journey_enrolled_stage4':'ad_journey_result_stage';
    if(!action||!JOURNEY_MUTATIONS[action]||target.disabled)return;
    event.preventDefault();event.stopImmediatePropagation();
    const [title,description]=JOURNEY_MUTATIONS[action];
    showChangeDialog(title,description).then(approved=>{
      if(!approved||!target.isConnected)return;
      confirmedEvents.add(target);target.click();confirmedEvents.delete(target);
    });
  },true);
  panel.addEventListener('submit',event=>{
    const form=event.target;
    if(confirmedEvents.has(form)||!actionForms[form.id])return;
    const action=actionForms[form.id]();
    if(!JOURNEY_MUTATIONS[action])return;
    event.preventDefault();event.stopImmediatePropagation();
    const submitter=event.submitter,[title,description]=JOURNEY_MUTATIONS[action];
    if(action==='ad_journey_schedule'&&scheduleVerificationPending){showScheduleFeedback('The last save needs verification. Reopen this journey before attempting another save.');return;}
    const journeyId=Number(demo.journeyId),kind=document.querySelector('input[name="visitType"]:checked')?.value,date=document.getElementById('scheduleDate').value,time=getSelectedTime();
    showChangeDialog(title,description).then(approved=>{
      if(!approved||!form.isConnected||Number(demo.journeyId)!==journeyId)return;
      if(action==='ad_journey_schedule'&&(document.querySelector('input[name="visitType"]:checked')?.value!==kind||document.getElementById('scheduleDate').value!==date||getSelectedTime()!==time)){showScheduleFeedback('Appointment details changed. Please save again.');return;}
      confirmedEvents.add(form);
      try{form.requestSubmit(submitter&&submitter.isConnected?submitter:undefined);}finally{confirmedEvents.delete(form);}
    });
  },true);
  const actionDock=document.getElementById('journeyActionDock');
  setupActionDock();
  /*   Stage 4 managed follow-up uses confirmed sends, not ordinary outgoing replies*/
  const stage4FollowUpBlock=document.createElement('div');
  stage4FollowUpBlock.id='stage4FollowUpBlock';stage4FollowUpBlock.className='waiting-block';stage4FollowUpBlock.hidden=true;
  stage4FollowUpBlock.innerHTML='<span>Managed parent follow-up</span><div><strong id="stage4FollowUpHeadline"></strong><p id="stage4FollowUpExplanation"></p></div><div id="stage4FinalFollowUp" class="waiting-block" hidden><strong id="stage4FinalFollowUpHeadline">Final follow-up</strong><p id="stage4FinalFollowUpExplanation"></p></div><div class="handoff-actions"><button id="stage4FollowUpSentButton" class="journey-primary" type="button" hidden>Confirm Follow-up Sent</button></div><p id="stage4FollowUpFeedback" role="status"></p>';
  document.getElementById('handoffCard').insertBefore(stage4FollowUpBlock,document.getElementById('parentConfirmationBlock'));
  /*   NestHub delivery is separate from the parent confirmation and manual franchise Messenger send. */
  let nestHubDeliveryPayload=null,nestHubDeliveryBusy=false;const nestHubDeliveryInFlight=new Set();
  const nestHubConfirmedKeys=new Set();
  const nestHubKeyPrefix='ads_nesthub_action_confirmed_';
  const nestHubDelivery=document.createElement('div');
  nestHubDelivery.id='journeyNestHubDelivery';nestHubDelivery.className='journey-nesthub-delivery';nestHubDelivery.hidden=true;
  nestHubDelivery.innerHTML='<strong id="journeyNestHubDeliveryLabel">NestHub</strong><span id="journeyNestHubDeliveryText"></span><button id="journeyNestHubDeliveryRetry" type="button" hidden>Retry NestHub delivery</button>';
  document.getElementById('scheduleSavedNotice').after(nestHubDelivery);
  function showNestHubDelivery(state,text){
    const label=document.getElementById('journeyNestHubDeliveryLabel'),message=document.getElementById('journeyNestHubDeliveryText'),retry=document.getElementById('journeyNestHubDeliveryRetry');
    nestHubDelivery.hidden=false;nestHubDelivery.dataset.state=state;
    label.textContent=state==='sent'?'✓ NestHub notified':state==='sending'?'Sending to NestHub…':state==='failed'?'NestHub delivery needs attention':'NestHub notification';
    message.textContent=text||'';
    retry.hidden=state!=='failed'||!nestHubDeliveryPayload;retry.disabled=nestHubDeliveryBusy;
  }
  function nestHubActionPayload({journeyId,franchiseId,eventId,type,scheduledFor,parent,child,ageYears,ageMonths,session,notes,facebook,form}){
    if(!journeyId||!franchiseId||!eventId||!scheduledFor)throw Error('The saved schedule is missing a journey, franchise, or schedule event identifier.');
    const parentInfo=form&&typeof form==='object'?form:{};
    return {
      franchise_id:Number(franchiseId),
      source_journey_id:Number(journeyId),
      source_event_id:Number(eventId),
      request_key:'ads-journey-'+Number(journeyId)+'-schedule-event-'+Number(eventId),
      request_type:type==='visit'?'visit_outcome':'free_trial_outcome',
      title:(type==='visit'?'Visit':'Free Trial')+' — '+(child||'Child'),
      request_data:{
        parent_name:String(parent||''),
        child_name:String(child||''),
        age_years:ageYears===''||ageYears===null||ageYears===undefined?null:Number(ageYears),
        age_months:ageMonths===''||ageMonths===null||ageMonths===undefined?null:Number(ageMonths),
        facebook_name:String(facebook||''),
        contact_number:String(parentInfo.contact_number||''),
        address:String(parentInfo.address||''),
        city:String(parentInfo.city||''),
        preferred_date:String(parentInfo.preferred_date||''),
        preferred_time:String(parentInfo.preferred_time||''),
        session_name:String(session||''),
        schedule_type:type,
        notes:String(notes||'')
      },
      scheduled_at:Number(scheduledFor)
    };
  }
  async function deliverNestHubAction(payload){
    if(!payload)return;
    nestHubDeliveryPayload=payload;
    const key=payload.request_key,contextId=Number(demo.journeyId);
    if(nestHubDeliveryInFlight.has(key))return;
    const stored=sessionStorage.getItem(nestHubKeyPrefix+key);
    if(nestHubConfirmedKeys.has(key)||stored==='sent'){
      nestHubConfirmedKeys.add(key);
      if(Number(demo.journeyId)===contextId)showNestHubDelivery('sent','The request is recorded for the franchise Main account. Manual Messenger copying is still available.');
      return;
    }
    nestHubDeliveryInFlight.add(key);nestHubDeliveryBusy=true;
    if(Number(demo.journeyId)===contextId)showNestHubDelivery('sending','Saving the actionable request for this franchise…');
    try{
      const response=await window.fetch(NESTHUB_ACTION_ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify(payload)});
      const data=await response.json().catch(()=>({}));
      if(!response.ok){
        const msg=String(data.message||data.error?.message||data.error||'');
        if(/already (been )?created|already exists|duplicate/i.test(msg)){
          nestHubConfirmedKeys.add(key);sessionStorage.setItem(nestHubKeyPrefix+key,'sent');
          if(Number(demo.journeyId)===contextId&&nestHubDeliveryPayload?.request_key===key)showNestHubDelivery('sent','The notification already exists in NestHub. No duplicate was created.');
          return;
        }
        throw Error(msg||'NestHub rejected the request (HTTP '+response.status+').');
      }
      const saved=data.action_request;
      if(!saved||Number(saved.id)<=0||Number(saved.franchise_id)!==payload.franchise_id||String(saved.request_key)!==key||Number(saved.recipient_user_id)<=0)throw Error('The API did not confirm a correctly assigned franchise request.');
      nestHubConfirmedKeys.add(key);sessionStorage.setItem(nestHubKeyPrefix+key,'sent');
      if(Number(demo.journeyId)===contextId&&nestHubDeliveryPayload?.request_key===key)showNestHubDelivery('sent','Sent to the franchise Main account in NestHub. Copy to Messenger separately while the transition is active.');
    }catch(error){
      if(Number(demo.journeyId)===contextId&&nestHubDeliveryPayload?.request_key===key)showNestHubDelivery('failed',(error?.message||'Delivery could not be verified.')+' The saved booking is unchanged; retry this notification only.');
    }finally{nestHubDeliveryInFlight.delete(key);nestHubDeliveryBusy=nestHubDeliveryInFlight.size>0;document.getElementById('journeyNestHubDeliveryRetry').disabled=false;}
  }
  /*   The existing ad_journey_reschedule stack updates the franchise action in Xano. */
  document.getElementById('journeyNestHubDeliveryRetry').addEventListener('click',()=>{
    if(nestHubDeliveryPayload&&!nestHubDeliveryBusy)void deliverNestHubAction(nestHubDeliveryPayload);
  });
  function restoreNestHubDelivery(data,appointment,baseSchedule,details,scheduledFor){
    const journey=data.journey||{},inquiry=data.inquiry||{};
    if(appointment.event_type==='rescheduled'){
      nestHubDeliveryPayload=null;
      showNestHubDelivery('pending','Reschedule saved in Ads Journey. Check that NestHub shows the new appointment time. The franchise Messenger copy remains available.');
      return;
    }
    const eventId=Number(baseSchedule.id)||0;
    if(!eventId){showNestHubDelivery('failed','Cannot identify the saved schedule event for NestHub delivery.');return}
    const type=details.schedule_type==='visit'||baseSchedule.event_type==='visit_scheduled'?'visit':'trial';
    const payload=nestHubActionPayload({
      journeyId:Number(journey.id)||Number(demo.journeyId),franchiseId:Number(journey.franchise_id),
      eventId,type,scheduledFor,
      parent:details.parent_name||inquiry.facebook_name||'',child:details.child_name||'',
      ageYears:details.age_years,ageMonths:details.age_months,
      session:details.session_name||'',notes:appointment.note||baseSchedule.note||'',
      facebook:inquiry.facebook_name||'',form:null
    });
    void deliverNestHubAction(payload);
  }

  function setupActionDock(){
    document.getElementById('stage1DockActions').appendChild(document.getElementById('saveScheduleButton'));
    document.getElementById('scheduleActionCard').appendChild(document.getElementById('stage1DockActions'));
    document.getElementById('stage2DockCopy').appendChild(document.getElementById('copyFranchiseMessage'));
    document.getElementById('stage2DockSend').appendChild(document.getElementById('markFranchiseSent'));
    document.getElementById('stage2DockReschedule').appendChild(document.getElementById('rescheduleAppointment'));
    document.getElementById('stage2DockCancel').appendChild(document.getElementById('cancelAppointment'));
    document.getElementById('stage2DockReschedule').appendChild(document.getElementById('backCancelAppointment'));
    document.getElementById('stage2DockCancel').appendChild(document.getElementById('confirmCancelAppointment'));
    setCancelAppointmentDock(false);
    document.getElementById('stage4DockActions').appendChild(document.getElementById('notInterestedAction'));
    document.getElementById('stage5DockUndo').appendChild(document.getElementById('undoEnrollmentButton'));
  }
  function setCancelAppointmentDock(active){
    for(const [id,visible] of [['rescheduleAppointment',!active],['cancelAppointment',!active],['backCancelAppointment',active],['confirmCancelAppointment',active]]){
      const button=document.getElementById(id);button.hidden=!visible;button.style.display=visible?'':'none';
    }
  }
  /*   A copy alone never marks franchise notification as sent */
  function refreshFranchiseNextAction(){
    const box=document.getElementById('journeyFranchiseNextAction'),button=document.getElementById('journeySendToFranchise'),hint=document.getElementById('journeyFranchiseNextInstruction');
    const active=panel.dataset.stage==='scheduled'&&stage2State&&!stage2State.cancelled;
    box.hidden=!active;if(!active){box.classList.remove('is-sent');return;}
    const sent=Boolean(stage2State.franchiseSent);
    box.classList.toggle('is-sent',sent);
    document.getElementById('journeyFranchiseSentDetail').hidden=!sent;
    if(sent)return;
    const ready=parentConfirmationState===true,key=String(demo.journeyId)+':'+String(stage2State.scheduledFor),copied=franchiseCopyKey===key;
    button.disabled=!ready;button.textContent=copied?'Confirm Sent to Franchise':'Send to Franchise';
    hint.textContent=!ready?'The parent confirmation must be recorded first.':copied?'Message copied. Paste it into the franchise chat and send it. Then click Confirm Sent to Franchise.':'Copy the booking details to your clipboard, then paste them into the franchise chat.';
  }
  document.getElementById('journeySendToFranchise').addEventListener('click',async()=>{
    const button=document.getElementById('journeySendToFranchise'),hint=document.getElementById('journeyFranchiseNextInstruction'),id=Number(demo.journeyId),scheduledAt=Number(stage2State?.scheduledFor);
    if(button.disabled||!id||!scheduledAt||panel.dataset.stage!=='scheduled'||parentConfirmationState!==true||stage2State?.franchiseSent)return;
    if(!lockOwned||lockPending||lockJourneyId!==id){hint.textContent='Take control of this journey before notifying the franchise.';return;}
    const key=id+':'+scheduledAt;
    if(franchiseCopyKey===key){
      const mark=document.getElementById('markFranchiseSent');
      if(!mark.hidden&&!mark.disabled)mark.click();
      return;
    }
    button.disabled=true;
    try{
      const message=document.getElementById('franchiseMessage').textContent;
      if(!message.trim())throw Error('The franchise message is empty.');
      await navigator.clipboard.writeText(message);
      if(Number(demo.journeyId)!==id||Number(stage2State?.scheduledFor)!==scheduledAt)return;
      franchiseCopyKey=key;
      refreshFranchiseNextAction();
    }catch(error){hint.textContent='Unable to copy the franchise message. Check clipboard permissions and try again.';}
    finally{if(Number(demo.journeyId)===id)button.disabled=parentConfirmationState!==true;}
  });
  document.getElementById('journeyFranchiseCopyAgain').addEventListener('click',async()=>{
    const button=document.getElementById('journeyFranchiseCopyAgain'),info=document.getElementById('journeyFranchiseSentInfo');
    if(panel.dataset.stage!=='scheduled'||!stage2State?.franchiseSent||stage2State.cancelled)return;
    const id=Number(demo.journeyId),scheduledAt=Number(stage2State.scheduledFor);
    button.disabled=true;
    try{
      const message=document.getElementById('franchiseMessage').textContent;
      if(!message.trim())throw Error('No franchise message is available to copy.');
      await navigator.clipboard.writeText(message);
      if(Number(demo.journeyId)!==id||Number(stage2State?.scheduledFor)!==scheduledAt)return;
      button.textContent='Copied ✓';
      info.textContent='The franchise notification is recorded. The message has been copied again.';
    }catch(error){info.textContent='Could not copy the message. Check your clipboard permissions.';}
    finally{button.disabled=false;}
  });
  function setActionDockStage(stage){
    const dockStage=stage==='inquiry-followup'?'inquiry':stage;
    actionDock.querySelectorAll('.journey-dock-group').forEach(group=>group.hidden=group.dataset.stage!==dockStage);syncManualParentFormButton();
  }
  function setStage4DockDisabled(disabled){
    ['stage4EnrolledButton','stage4RescheduleButton','followUpLaterButton','notInterestedButton','stage4FollowUpSentButton'].forEach(id=>{const button=document.getElementById(id);if(button)button.disabled=disabled;});
  }
  function friendlyStage(value){const key=String(value||'inquiry').toLowerCase().replace(/\s*\/\s*/g,'_').replace(/[ -]+/g,'_');const map={inquiry:'New Inquiry',inquiry_followup:'Continue Conversation',inquiry_follow_up:'Continue Conversation',inquiry_follow_up_pending:'Re-engagement',scheduled:'Appointment Scheduled',awaiting_outcome:'Awaiting Franchise Update',follow_up_decision:'Parent Follow-up',follow_up:'Parent Follow-up',enrollment:'Enrolled'};return map[key]||String(value||'New Inquiry');}
  function friendlyStatus(value){const key=String(value||'new').toLowerCase().replace(/[ -]+/g,'_');const map={new:'New Inquiry',awaiting_parent_reply:'Awaiting Parent Reply',parent_deciding:'Parent Deciding',visit_planned:'Visit Planned',ready_to_send:'Ready to Send to Franchise',sent_to_franchise:'Details Sent to Franchise',awaiting_result:'Waiting for Franchise Result',follow_up_due:'Follow-up Due',no_show:'No Show',cancelled:'Appointment Cancelled',not_interested:'No Longer Interested',enrolled:'Enrolled'};return map[key]||String(value||'').replace(/_/g,' ').replace(/\b\w/g,char=>char.toUpperCase());}
  function friendlyNext(value,stage=''){const key=String(value||'none').toLowerCase().replace(/[ -]+/g,'_');const stageKey=String(stage||'').toLowerCase();if(key==='wait_parent_reply')return'Continue Conversation';if(key==='contact_franchise')return'Get Result From Franchise';if(key==='follow_up_parent')return'Follow Up With Parent';if(key==='none'&&stageKey.includes('enrollment'))return'No Action Needed';if(key==='none')return'No Action Needed';const map={send_details_to_franchise:'Send Details to Franchise',send_to_franchise:'Send Details to Franchise',wait_for_scheduled_visit_trial:'Wait for Visit / Free Trial'};return map[key]||String(value||'').replace(/_/g,' ').replace(/\b\w/g,char=>char.toUpperCase());}
  const quickGuides={
    en:{
      inquiry:{title:'Stage 1 — Inquiry',items:['<strong>Free Trial</strong> — use when the parent agrees to a free trial.','<strong>Visit</strong> — use when the parent agrees to visit the playschool.','<strong>Enroll</strong> — use when the parent enrolls without a visit or free trial. This includes walk-ins, online payment, parents who cannot come down first, or enrollments for a new location that is not open yet.','<strong>No Longer Interested</strong> — use when the parent clearly decides not to continue.'],note:'Choose what actually happened with the parent. They do not need to go through every stage.'},
      'inquiry-follow-up-pending':{title:'Stage 1B — Re-engagement',items:['<strong>Conversation</strong> — review the parent history and prepared Luna–Terra follow-ups.','<strong>Edit, Delete, Copy, Post</strong> — use the shared Conversation controls to review and send messages.'],note:'The system prepares follow-ups when due. Admins send them.'},'inquiry-followup':{title:'Stage 1A — Continue Conversation',items:['<strong>Continue Conversation</strong> — keep using this while the parent conversation is still active and ongoing.','<strong>Free Trial</strong> or <strong>Visit</strong> — use once an appointment is actually agreed.','<strong>Enroll</strong> — use if the parent enrolls directly without a visit or free trial.','<strong>No Longer Interested</strong> — use when the parent clearly decides not to continue.'],note:'Stage 1A simply means the conversation is already underway. Move the Journey when the real situation changes.'},
      scheduled:{title:'Stage 2 — Scheduled',items:['<strong>Copy Message</strong> — copies the appointment details for the franchise.','<strong>Mark as Sent</strong> — use only after the details were actually sent to the franchise.','<strong>Reschedule</strong> — use when a new appointment date and time have been agreed.','<strong>Cancel Appointment</strong> — use when the current appointment is cancelled.'],note:'Once the franchise has been notified, the Journey waits for the visit or free trial to happen.'},
      'awaiting-outcome':{title:'Stage 3 — Awaiting Outcome',items:['<strong>Enroll</strong> — the parent enrolled.','<strong>Interested</strong> — still interested, but not enrolled yet.','<strong>No Show</strong> — the parent did not attend.','<strong>Cancelled</strong> — the appointment was cancelled.','<strong>Not Interested</strong> — the parent will not continue.','<strong>Reschedule</strong> — another appointment has already been agreed.'],note:'Record what the franchise actually reports. A note is required for the result.'},
      followup:{title:'Stage 4 — Follow-up / Decision',items:['<strong>Enrolled</strong> — the parent completed enrollment.','<strong>Reschedule</strong> — another visit or free trial has been confirmed.','<strong>Follow Up Later</strong> — the parent is still considering and needs more time; set the real next contact date.','<strong>No Longer Interested</strong> — the parent clearly decides not to continue.'],note:'This stage is for the next decision after the visit, trial, no-show, cancellation, or continued interest.'},
      enrollment:{title:'Stage 5 — Enrollment',items:['<strong>Enrolled</strong> — the Journey is complete when the enrollment is correct.','<strong>Undo Enrollment</strong> — use only when the enrollment was recorded by mistake. The reason and correction stay in the Timeline.'],note:'If the enrollment is correct, no further Journey action is needed.'}
    },
    tl:{
      inquiry:{title:'Stage 1 — Inquiry',items:['<strong>Free Trial</strong> — gamitin kapag pumayag ang parent sa free trial.','<strong>Visit</strong> — gamitin kapag pumayag ang parent na bumisita sa playschool.','<strong>Enroll</strong> — gamitin kapag nag-enroll ang parent nang walang visit o free trial. Kasama rito ang walk-in, online payment, parent na walang oras bumisita muna, o enrollment sa bagong location na hindi pa open.','<strong>No Longer Interested</strong> — gamitin kapag malinaw na ayaw nang magpatuloy ng parent.'],note:'Piliin kung ano talaga ang nangyari sa parent. Hindi nila kailangang dumaan sa bawat stage.'},
      'inquiry-follow-up-pending':{title:'Stage 1B — Re-engagement',items:['<strong>Conversation</strong> — tingnan ang history at mga handang AI follow-up.','<strong>Edit, Delete, Copy, Post</strong> — suriin at ipadala ang follow-up sa Conversation.'],note:'Inihahanda ng system ang follow-up kapag due; admin ang magpapadala.'},'inquiry-followup':{title:'Stage 1A — Continue Conversation',items:['<strong>Continue Conversation</strong> — gamitin habang active at tuloy pa ang parent conversation.','<strong>Free Trial</strong> o <strong>Visit</strong> — gamitin kapag may napagkasunduang appointment na.','<strong>Enroll</strong> — gamitin kung direktang nag-enroll nang walang visit o free trial.','<strong>No Longer Interested</strong> — gamitin kapag malinaw na hindi na magpapatuloy ang parent.'],note:'Ang Stage 1A ay ibig sabihin ongoing na ang conversation. Ilipat ang Journey kapag nagbago na ang totoong situation.'},
      scheduled:{title:'Stage 2 — Scheduled',items:['<strong>Copy Message</strong> — kino-copy ang appointment details para sa franchise.','<strong>Mark as Sent</strong> — gamitin lang pagkatapos talagang maipadala ang details sa franchise.','<strong>Reschedule</strong> — gamitin kapag may bagong napagkasunduang date at time.','<strong>Cancel Appointment</strong> — gamitin kapag cancelled ang current appointment.'],note:'Kapag na-notify na ang franchise, hinihintay na lang ng Journey ang visit o free trial.'},
      'awaiting-outcome':{title:'Stage 3 — Awaiting Outcome',items:['<strong>Enroll</strong> — nag-enroll ang parent.','<strong>Interested</strong> — interested pa pero hindi pa enrolled.','<strong>No Show</strong> — hindi dumating ang parent.','<strong>Cancelled</strong> — cancelled ang appointment.','<strong>Not Interested</strong> — hindi na magpapatuloy ang parent.','<strong>Reschedule</strong> — may bago nang napagkasunduang appointment.'],note:'I-record kung ano talaga ang ni-report ng franchise. Required ang note sa result.'},
      followup:{title:'Stage 4 — Follow-up / Decision',items:['<strong>Enrolled</strong> — completed na ang enrollment.','<strong>Reschedule</strong> — confirmed na ang panibagong visit o free trial.','<strong>Follow Up Later</strong> — nag-iisip pa ang parent at kailangan ng oras; ilagay ang totoong next contact date.','<strong>No Longer Interested</strong> — malinaw na ayaw nang magpatuloy ng parent.'],note:'Ito ang stage para sa next decision pagkatapos ng visit, trial, no-show, cancellation, o continued interest.'},
      enrollment:{title:'Stage 5 — Enrollment',items:['<strong>Enrolled</strong> — complete na ang Journey kapag tama ang enrollment.','<strong>Undo Enrollment</strong> — gamitin lang kung maling na-record ang enrollment. Mananatili sa Timeline ang reason at correction.'],note:'Kung tama ang enrollment, wala nang kailangang Journey action.'}
    }
  };
  function quickGuideStage(stage){const value=String(stage||'inquiry').toLowerCase();if(value==='inquiry_followup'||value==='inquiry_follow_up')return'inquiry-followup';if(value==='inquiry_follow_up_pending')return'inquiry-follow-up-pending';if(value==='awaiting_outcome')return'awaiting-outcome';if(value==='follow_up'||value==='follow_up_decision')return'followup';return value;}
  function setQuickGuide(stage,collapse=true){const key=quickGuideStage(stage),lang=localStorage.getItem('ads_journey_help_language')==='tl'?'tl':'en',guide=quickGuides[lang][key]||quickGuides[lang].inquiry;document.getElementById('journeyQuickGuideTitle').textContent=guide.title;document.getElementById('journeyQuickGuideBody').innerHTML=`<ul>${guide.items.map(item=>`<li>${item}</li>`).join('')}</ul><p>${guide.note}</p>`;const languageButton=document.getElementById('journeyQuickGuideLanguage');if(languageButton){languageButton.textContent=lang==='tl'?'English':'Tagalog';languageButton.setAttribute('aria-label',lang==='tl'?'Switch quick guide to English':'Switch quick guide to Tagalog');}if(collapse){document.getElementById('journeyQuickGuide').hidden=true;document.getElementById('journeyQuickGuideButton').setAttribute('aria-expanded','false');}}
  function toggleQuickGuide(force){const guide=document.getElementById('journeyQuickGuide'),button=document.getElementById('journeyQuickGuideButton');const show=typeof force==='boolean'?force:guide.hidden;guide.hidden=!show;button.setAttribute('aria-expanded',show?'true':'false');}function switchQuickGuideLanguage(){const next=localStorage.getItem('ads_journey_help_language')==='tl'?'en':'tl';localStorage.setItem('ads_journey_help_language',next);setQuickGuide(panel.dataset.stage||'inquiry',false);}
  buildTimeSelectors();buildRescheduleTimeSelectors();buildFollowUpTimeSelectors();
  document.querySelectorAll('input[name="visitType"]').forEach(input=>input.addEventListener('change',()=>setScheduleMode(input.value)));

  /*   Fill Schedule: drag selected parent text into an editable preview; never save automatically*/
  const captureOverlay=document.createElement('div');
  captureOverlay.id='journeyCaptureOverlay';captureOverlay.className='journey-capture-overlay';captureOverlay.hidden=true;
  captureOverlay.innerHTML=[
    '<section class="journey-capture-dialog" role="dialog" aria-modal="false" aria-labelledby="journeyCaptureTitle">',
    '<div class="journey-capture-head"><div><small>PARENT INFORMATION</small><h3 id="journeyCaptureTitle">Review Schedule Details</h3></div><button id="journeyCaptureClose" class="journey-capture-close" type="button" aria-label="Close review">×</button></div>',
    '<p class="journey-capture-intro">Review the details, then choose Fill Free Trial or Fill Visit. You will confirm before the appointment is saved.</p>',
    '<details id="journeyCaptureSource" hidden><summary>Source message — view or edit</summary><textarea id="journeyCaptureRaw" rows="4" placeholder="Paste the completed parent form or message here"></textarea><button type="button" id="journeyCaptureExtract" class="journey-capture-extract">Extract details again</button></details>',
    '<div id="journeyCaptureNotice" class="journey-capture-notice" role="status"></div>',
    '<div class="journey-capture-fields">',
    '<label>Parent name<input id="journeyCaptureParent" type="text" autocomplete="off" placeholder="Not provided"></label>',
    '<label>Child name<input id="journeyCaptureChild" type="text" autocomplete="off" placeholder="Not provided"></label>',
    '<label>Age — years<input id="journeyCaptureAgeYears" type="number" min="0" max="12" placeholder="—"></label>',
    '<label>Age — months<input id="journeyCaptureAgeMonths" type="number" min="0" max="11" placeholder="—"></label>',
    '<label class="journey-capture-wide">Address<input id="journeyCaptureAddress" type="text" placeholder="Not provided"></label>',
    '<label>Visit / trial date<input id="journeyCaptureDate" type="date"></label>',
    '<label>Visit / trial time<input id="journeyCaptureTime" type="time" step="300"></label>',
    '<label class="journey-capture-wide">Additional notes<textarea id="journeyCaptureNotes" rows="2" placeholder="Optional"></textarea></label>',
    '</div>',
    '<div class="journey-capture-actions"><button type="button" id="journeyCaptureCancel" class="journey-capture-cancel">Cancel</button><button type="button" id="journeyCaptureApplyVisit" class="journey-capture-apply">Fill Visit</button><button type="button" id="journeyCaptureApplyTrial" class="journey-capture-apply">Fill Free Trial</button></div>',
    '</section>'
  ].join('');
  document.body.appendChild(captureOverlay);
  const captureButton=document.getElementById('journeyFillSchedule'),captureRaw=document.getElementById('journeyCaptureRaw'),captureSource=document.getElementById('journeyCaptureSource'),captureNotice=document.getElementById('journeyCaptureNotice');
  const captureFields={parent:'journeyCaptureParent',child:'journeyCaptureChild',ageYears:'journeyCaptureAgeYears',ageMonths:'journeyCaptureAgeMonths',address:'journeyCaptureAddress',date:'journeyCaptureDate',time:'journeyCaptureTime',notes:'journeyCaptureNotes'};
  let captureJourneyId=0,captureLastFocus=null,captureDraggedText='';
  /*   Anchor review to the left Visit / Free Trial form, leaving Conversation usable*/
  const captureDialog=captureOverlay.querySelector('.journey-capture-dialog');
  function positionCaptureReview(){
    if(captureOverlay.hidden)return;
    const card=document.getElementById('scheduleActionCard');
    const rect=card.getBoundingClientRect(),margin=9;
    const width=Math.max(240,Math.min(rect.width,window.innerWidth-margin*2));
    const left=Math.max(margin,Math.min(rect.left,window.innerWidth-margin-width));
    const top=Math.max(margin,Math.min(rect.top,window.innerHeight-margin-180));
    const maxHeight=Math.max(180,Math.min(rect.bottom-top,window.innerHeight-top-margin));
    captureDialog.style.left=left+'px';
    captureDialog.style.top=top+'px';
    captureDialog.style.width=width+'px';
    captureDialog.style.maxHeight=maxHeight+'px';
  }
  window.addEventListener('resize',positionCaptureReview);
  document.querySelector('#journeyPanel .journey-panel-main')?.addEventListener('scroll',positionCaptureReview,{passive:true});
  function captureField(key){return document.getElementById(captureFields[key]);}
  function closeCaptureReview(){captureOverlay.hidden=true;captureButton.classList.remove('is-drag-over');captureDraggedText='';captureJourneyId=0;if(captureLastFocus?.isConnected)captureLastFocus.focus({preventScroll:true});}
  function cleanCapturedValue(value){return String(value||'').trim().replace(/^[\s:–—\-]+/,'').replace(/[\s.!;]+$/,'').slice(0,180);}
  function extractCaptureDetails(source){
    const text=String(source||'').replace(/\r/g,'').trim(),out={parent:'',child:'',ageYears:'',ageMonths:'',address:'',classPreference:'',date:'',time:'',notes:''},warnings=[];
    if(!text)return {out,warnings};
    function labeled(pattern){const expression=new RegExp('(?:^|\\n)\\s*(?:[-•*]\\s*)?(?:\\d+[.)]\\s*)?(?:'+pattern+')\\s*[:\\-–]\\s*([^\\n]+)','im');const m=text.match(expression);return m?cleanCapturedValue(m[1]):'';}
    function natural(pattern){const m=text.match(pattern);return m?cleanCapturedValue(m[1].split(/\s+(?:and|pero|but|then|at|when|who)\s+/i)[0].split(/[.!?](?:\s|$)/)[0]):'';}
    out.parent=labeled("parent(?:'s)?\\s*(?:full\\s*)?name|name\\s*of\\s*parent|mother(?:'s)?\\s*name|father(?:'s)?\\s*name|parent|name")||natural(/\b(?:my name is|i am|i'm|ako po si|ako si)\s+([a-zÀ-ÿ][a-zÀ-ÿ' .-]{1,65})/i);
    out.child=labeled("child(?:'?s)?\\s*(?:full\\s*)?name|name\\s*of\\s*child|student(?:'s)?\\s*name|kid(?:'s)?\\s*name|child")||natural(/\b(?:my (?:son|daughter|child|baby|little one)(?:'s name)? is|my (?:son|daughter|child) is named|anak ko(?: po)? (?:si|ay si)|his name is|her name is)\s+([a-zÀ-ÿ][a-zÀ-ÿ' .-]{1,65})/i);
    const ageText=labeled("child(?:'s)?\\s*age|age(?:\\s*of\\s*child)?")||text;
    const both=ageText.match(/\b(\d{1,2})\s*(?:years?|yrs?|yo|taon)\s*(?:and\s*)?(\d{1,2})\s*(?:months?|mos?|buwan)\b/i);
    const years=ageText.match(/\b(\d{1,2})\s*(?:years?|yrs?|yo|taon)(?:\s*old)?\b/i),months=ageText.match(/\b(\d{1,2})\s*(?:months?|mos?|buwan)(?:\s*old)?\b/i);
    if(both){out.ageYears=both[1];out.ageMonths=both[2];}
    else if(years){out.ageYears=years[1];out.ageMonths='0';}
    else if(months){const n=Number(months[1]);out.ageYears=String(Math.floor(n/12));out.ageMonths=String(n%12);}
    else if(ageText!==text&&/^\d{1,2}$/.test(ageText.trim())){out.ageYears=ageText.trim();out.ageMonths='0';}
    if(out.ageYears&&Number(out.ageYears)>12){out.ageYears='';out.ageMonths='';warnings.push('Child age needs checking');}
    out.address=labeled("address|home\\s*address|location\\s*of\\s*parent|residential\\s*address")||natural(/\b(?:we (?:live|are living) (?:in|at)|we(?:'re| are) from|taga(?:\\s+po)?(?:\\s+kami)?(?:\\s+sa)?)\s+([^\n.!?]{3,110})/i);
    const city=labeled("city|town|municipality");
    if(city&&!out.address.toLowerCase().includes(city.toLowerCase()))out.address=out.address?out.address+', '+city:city;
    out.classPreference=labeled("preferred\\s*(?:class\\s*)?(?:schedule|session|time)|class\\s*preference|preferred\\s*class|session\\s*interested\\s*in|class\\s*schedule|schedule")||natural(/\b((?:morning|afternoon|evening)\s*(?:classes?|sessions?|sana)?)\b/i);
    /*   short Messenger answers may have no labels; infer only a known 4–8 line layout*/
    const lines=text.split('\n').map(x=>x.trim().replace(/^(?:\d+\s*[.):]\s*|[•*]\s*)/,'').trim()).filter(Boolean);
    const hasLabels=lines.some(x=>/^(?:parent|name|child|kid|student|age|address|city|preferred|visit|trial|appointment|schedule|session|notes)\b[^:\n]{0,26}[:\-–]/i.test(x));
    const isAge=x=>/^\d{1,2}(?:\s*(?:years?|yrs?|months?|mos?|yo))?$/i.test(x||'');
    let positionalDate='';
    if(!hasLabels&&lines.length>=4&&lines.length<=8){
      let ageIndex=-1,citySeparate=false;
      if(lines.length>=5&&isAge(lines[4])&&/(\d|street|st\b|road|rd\b|barangay|brgy|subdivision|village)/i.test(lines[1])){ageIndex=4;citySeparate=true;}
      else if(isAge(lines[3]))ageIndex=3;
      if(ageIndex>=0){
        if(!out.parent)out.parent=cleanCapturedValue(lines[0]);
        if(!out.child)out.child=cleanCapturedValue(lines[ageIndex-1]);
        if(!out.address)out.address=cleanCapturedValue(lines[1]+(citySeparate?', '+lines[2]:''));
        const age=lines[ageIndex].match(/^(\d{1,2})\s*(months?|mos?|years?|yrs?|yo)?$/i);
        if(age){const n=Number(age[1]);if(/^(?:months?|mos?)$/i.test(age[2]||'')){out.ageYears=String(Math.floor(n/12));out.ageMonths=String(n%12);}else if(n<=12){out.ageYears=String(n);out.ageMonths='0';}else warnings.push('Check child age');}
        const extra=lines.slice(ageIndex+1);
        const dated=extra.find(x=>/\b(?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|oct|nov|dec)\b|\b20\d{2}-\d{1,2}-\d{1,2}\b|\b\d{1,2}[\/\-]\d{1,2}[\/\-]20\d{2}\b/i.test(x));
        if(dated)positionalDate=dated;
        if(!out.classPreference){const preference=extra.find(x=>/\b(?:morning|afternoon|evening)\b/i.test(x));if(preference)out.classPreference=cleanCapturedValue(preference);}
        warnings.push('Matched answers by line order — please verify');
      }
    }
    let dateText=labeled("(?:preferred\\s*)?(?:visit|trial|appointment)\\s*date|date\\s*(?:of\\s*)?(?:visit|trial)|preferred\\s*date"),timeText=labeled("(?:preferred\\s*)?(?:visit|trial|appointment)\\s*time|time\\s*(?:of\\s*)?(?:visit|trial)|preferred\\s*time");
    if(!dateText)dateText=positionalDate||text;
    if(!timeText)timeText=positionalDate||text;
    const iso=dateText.match(/\b(20\d{2})-(\d{1,2})-(\d{1,2})\b/);
    let stamp=null;
    if(iso){stamp=new Date(Number(iso[1]),Number(iso[2])-1,Number(iso[3]));if(stamp.getMonth()!==Number(iso[2])-1||stamp.getDate()!==Number(iso[3]))stamp=null;}
    if(!stamp){
      const mn=dateText.match(/\b(january|february|march|april|may|june|july|august|september|october|november|december|jan|feb|mar|apr|jun|jul|aug|sep|sept|oct|nov|dec)\.?\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s+(20\d{2}))?\b/i);
      if(mn){const monthsList=['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec'];const mi=monthsList.indexOf(mn[1].slice(0,3).toLowerCase());const now=new Date(new Date().toLocaleString('en-US',{timeZone:'Asia/Manila'}));let y=mn[3]?Number(mn[3]):now.getFullYear();stamp=new Date(y,mi,Number(mn[2]));if(stamp.getMonth()!==mi||stamp.getDate()!==Number(mn[2]))stamp=null;else if(!mn[3]){if(stamp<new Date(now.getFullYear(),now.getMonth(),now.getDate()))stamp.setFullYear(y+1);warnings.push('Year inferred from '+mn[1]+' '+mn[2]+' — please confirm');}}
    }
    if(!stamp){
      const numeric=dateText.match(/\b(\d{1,2})[\/\-](\d{1,2})[\/\-](20\d{2})\b/);
      if(numeric){const a=Number(numeric[1]),b=Number(numeric[2]);if(a>12&&b<=12){stamp=new Date(Number(numeric[3]),b-1,a);}else{warnings.push('Numeric date is ambiguous — choose date manually');}}
    }
    if(!stamp&&(positionalDate||/\b(?:visit|trial|appointment|date)\b/i.test(text))){
      const day=dateText.match(/\b(monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
      if(day){const names=['sunday','monday','tuesday','wednesday','thursday','friday','saturday'],today=new Date(new Date().toLocaleString('en-US',{timeZone:'Asia/Manila'})),delta=(names.indexOf(day[1].toLowerCase())-today.getDay()+7)%7||7;stamp=new Date(today.getFullYear(),today.getMonth(),today.getDate()+delta);warnings.push('Date interpreted as next '+day[1]+' — please confirm');}
    }
    if(stamp&&Number.isFinite(stamp.getTime())){out.date=[stamp.getFullYear(),String(stamp.getMonth()+1).padStart(2,'0'),String(stamp.getDate()).padStart(2,'0')].join('-');}
    const tm=timeText.match(/\b(1[0-2]|0?[1-9])(?::(\d{2}))?\s*(am|pm)\b/i);
    if(tm){let h=Number(tm[1])%12;if(tm[3].toLowerCase()==='pm')h+=12;const minute=Number(tm[2]||0);if(minute<60){out.time=String(h).padStart(2,'0')+':'+String(minute).padStart(2,'0');if(minute%5!==0)warnings.push('Time is not on a 5-minute interval — adjust in review');}}
    out.notes=labeled("notes|other\\s*details|additional\\s*information|remarks");
    return {out,warnings};
  }
  function extractIntoCapture(){
    const parsed=extractCaptureDetails(captureRaw.value);
    Object.keys(captureFields).forEach(key=>{captureField(key).value=parsed.out[key]||'';});
    const found=Object.values(parsed.out).filter(Boolean).length;
    captureNotice.textContent=found?found+' details found. Review and correct before applying.':'No details recognized. You can fill the fields yourself.';
    if(parsed.warnings.length)captureNotice.textContent+=' '+parsed.warnings.join('. ');
  }
  function openCaptureReview(source){
    if(!demo.journeyId||!['inquiry','inquiry-followup'].includes(panel.dataset.stage))return;
    captureLastFocus=document.activeElement;
    captureJourneyId=Number(demo.journeyId);
    captureOverlay.hidden=false;
    positionCaptureReview();
    captureRaw.value=String(source||'').trim();
    captureSource.hidden=true;captureSource.open=false;
    Object.keys(captureFields).forEach(key=>{captureField(key).value='';});
    captureNotice.textContent='Enter the details shown in Conversation, then choose Visit or Free Trial.';
    captureField('parent').focus();
  }
  function mergeCapturedNotes(original,addition){
    const rows=String(original||'').split('\n').map(x=>x.trim()).filter(Boolean);
    String(addition||'').split('\n').map(x=>x.trim()).filter(Boolean).forEach(line=>{if(!rows.some(existing=>existing.toLowerCase()===line.toLowerCase()))rows.push(line);});
    return rows.join('\n');
  }
  function applyCapturedSchedule(kind){
    if(captureOverlay.hidden||Number(demo.journeyId)!==captureJourneyId)return;
    if(!lockOwned||lockPending||lockJourneyId!==captureJourneyId){captureNotice.textContent='You need control of this journey before applying details';return;}
    const values=Object.fromEntries(Object.keys(captureFields).map(k=>[k,captureField(k).value.trim()]));
    if(!values.parent||!values.child||!values.date||!values.time){captureNotice.textContent='Parent, child, appointment date and time are required before scheduling.';return;}
    const proposed=new Date(values.date+'T'+values.time+':00');
    if(!/^\d{4}-\d{2}-\d{2}$/.test(values.date)||!/^([01]\d|2[0-3]):[0-5]\d$/.test(values.time)||!Number.isFinite(proposed.getTime())){captureNotice.textContent='Enter a valid appointment date and time.';return;}
    if(values.ageYears!==''&&(!/^\d+$/.test(values.ageYears)||Number(values.ageYears)>12)){captureNotice.textContent='Check the age in years';return;}
    if(values.ageMonths!==''&&(!/^\d+$/.test(values.ageMonths)||Number(values.ageMonths)>11)){captureNotice.textContent='Check the age in months';return;}
    if(values.time&&Number(values.time.slice(3))%5!==0){captureNotice.textContent='Choose a time in 5-minute intervals';return;}
    const fieldMap={parent:'scheduleParent',child:'scheduleChild',ageYears:'scheduleAgeYears',ageMonths:'scheduleAgeMonths',date:'scheduleDate'};
    Object.entries(fieldMap).forEach(([key,id])=>{document.getElementById(id).value=values[key];});
    const hour=document.getElementById('scheduleHour'),minute=document.getElementById('scheduleMinute'),period=document.getElementById('schedulePeriod');
    if(!hour.querySelector('option[value=""]')){const blank=new Option('—','');hour.prepend(blank);}
    if(values.time){const h=Number(values.time.slice(0,2));hour.value=String(h%12||12);minute.value=values.time.slice(3);period.value=h>=12?'PM':'AM';}
    else{hour.value='';minute.value='00';period.value='AM';}
    /*   The admin decides the available session; do not change that selection*/
    let note=values.notes;
    if(values.address)note=mergeCapturedNotes(note,'Address: '+values.address);
    document.getElementById('scheduleNotes').value=mergeCapturedNotes(document.getElementById('scheduleNotes').value,note);
    const chosen=document.querySelector('input[name="visitType"][value="'+kind+'"]');chosen.checked=true;chosen.dispatchEvent(new Event('change',{bubbles:true}));
    setSchedulePrepared(true);
    if(document.getElementById('scheduleDate').value!==values.date||getSelectedTime()!==values.time){captureNotice.textContent='The appointment date or time could not be transferred. Recheck the selected values.';return;}
    closeCaptureReview();
    document.getElementById('scheduleForm').scrollIntoView({block:'nearest',behavior:'smooth'});
    /*   Leave the populated appointment editable; the admin explicitly approves Save Schedule. */
    showScheduleFeedback('Details transferred. Review and edit the schedule, then click Save Schedule to approve.');
  }
  captureButton.addEventListener('click',()=>openCaptureReview(''));
  captureButton.title='Enter parent details manually while reading the conversation';
  captureButton.addEventListener('dragenter',e=>{e.preventDefault();captureButton.classList.add('is-drag-over');});
  captureButton.addEventListener('dragover',e=>{e.preventDefault();e.dataTransfer.dropEffect='copy';captureButton.classList.add('is-drag-over');});
  captureButton.addEventListener('dragleave',e=>{if(!captureButton.contains(e.relatedTarget))captureButton.classList.remove('is-drag-over');});
  captureButton.addEventListener('drop',e=>{e.preventDefault();captureButton.classList.remove('is-drag-over');const text=e.dataTransfer.getData('text/plain')||captureDraggedText||String(window.getSelection()||'');captureDraggedText='';openCaptureReview(text);});
  conversationList.addEventListener('dragstart',e=>{const selection=window.getSelection(),origin=selection?.anchorNode?.parentElement||null;captureDraggedText=origin?.closest('.journey-message-row.incoming')&&selection?selection.toString().trim():'';if(captureDraggedText)e.dataTransfer.setData('text/plain',captureDraggedText);});
  captureOverlay.addEventListener('click',e=>{if(e.target===captureOverlay)closeCaptureReview();});
  document.getElementById('journeyCaptureCancel').addEventListener('click',closeCaptureReview);
  document.getElementById('journeyCaptureClose').addEventListener('click',closeCaptureReview);
  document.getElementById('journeyCaptureExtract').addEventListener('click',extractIntoCapture);
  document.getElementById('journeyCaptureApplyVisit').addEventListener('click',()=>applyCapturedSchedule('visit'));
  document.getElementById('journeyCaptureApplyTrial').addEventListener('click',()=>applyCapturedSchedule('trial'));
  captureOverlay.addEventListener('keydown',e=>{if(e.key==='Escape'){e.stopPropagation();closeCaptureReview();}});

  function showScheduleFeedback(message){const feedback=document.getElementById('scheduleFeedback');feedback.textContent=message||'';feedback.hidden=!message;}
  function setSchedulePrepared(value){schedulePrepared=Boolean(value);const mode=document.querySelector('input[name="visitType"]:checked')?.value||'trial';syncScheduleAction(mode);}
  function syncScheduleAction(mode){
    const isAppointment=mode==='trial'||mode==='visit',ready=isAppointment&&schedulePrepared;
    panel.dataset.scheduleReady=ready?'true':'false';
    const top=document.getElementById('journeySaveScheduleTop'),bottom=document.getElementById('saveScheduleButton');
    const appointment=document.getElementById('scheduleAppointmentFields'),waiting=document.getElementById('scheduleAwaitingParentForm');
    appointment.hidden=!ready;
    appointment.querySelectorAll('input,select,textarea').forEach(control=>control.disabled=!ready);
    waiting.hidden=!isAppointment||ready||!scheduleFormReceived;
    document.querySelector('#scheduleActionCard > .journey-action-head').hidden=isAppointment&&!ready&&!scheduleFormReceived;
    document.getElementById('scheduleAwaitingParentFormTitle').textContent='Parent Form Received';
    document.getElementById('scheduleAwaitingParentFormText').textContent='The parent form was received. Its details will populate the editable scheduling fields for your approval.';
    top.hidden=!ready;document.querySelector('input[name="visitType"][value="message"]').closest('label').hidden=ready;document.getElementById('journeyFillSchedule').hidden=ready||!scheduleFormReceived;
    bottom.hidden=isAppointment;
    top.textContent=mode==='visit'?'Book The Visit':'Book The Trial';top.disabled=scheduleVerificationPending;
    document.getElementById('scheduleActionHeading').textContent=ready?(mode==='visit'?'Review Visit Details':'Review Free Trial Details'):isAppointment?'Parent Form Received':'Choose the next step';
    if(ready)document.getElementById('journeyNextAction').textContent='Review and Book';
  }
  function setScheduleMode(mode){
    const isMessage=mode==='message',isEnroll=mode==='enroll',isAppointment=!isMessage&&!isEnroll;
    const appointment=document.getElementById('scheduleAppointmentFields');
    const message=document.getElementById('parentMessageFields');
    const enroll=document.getElementById('directEnrollFields');
    appointment.hidden=!isAppointment;message.hidden=!isMessage;enroll.hidden=!isEnroll;
    appointment.querySelectorAll('input,select,textarea').forEach(control=>control.disabled=!isAppointment);
    message.querySelectorAll('input,select,textarea').forEach(control=>control.disabled=!isMessage);
    enroll.querySelectorAll('input,select,textarea').forEach(control=>control.disabled=!isEnroll);
    document.getElementById('directEnrollError').hidden=true;
    const saveButton=document.getElementById('saveScheduleButton');saveButton.textContent=isMessage?'Record Message':isEnroll?'Confirm Enrolled':'Save Schedule';saveButton.dataset.action=isMessage?'saveParentMessageButton':isEnroll?'confirmEnrollmentButton':'saveScheduleButton';syncScheduleAction(mode);
  }
  /*   Continue Conversation remains within Stage 1 */
  document.querySelector('input[name="visitType"][value="message"]').addEventListener('change',()=>{
    const stage=panel.dataset.stage,trial=document.querySelector('input[name="visitType"][value="trial"]');
    if(!['inquiry','inquiry-followup'].includes(stage))return;
    if(!lockOwned||lockPending||lockJourneyId!==Number(demo.journeyId)){
      showScheduleFeedback('This journey is view only while another admin has control.');trial.checked=true;setScheduleMode('trial');return;
    }
    if(stage==='inquiry-followup'){setJourneyRightView('conversation');manualDrawer.open=true;manualText.focus();trial.checked=true;setScheduleMode('trial');return;}
    document.getElementById('scheduleForm').requestSubmit();
  });
  /*   A board refresh must not reopen a journey that has not changed */
  function journeyCardKey(row){
    if(!row)return '';
    const stage=row.closest('.journey-column')?.dataset.stage||'';
    return [stage,row.dataset.status||'',row.dataset.inquiryId||'',row.dataset.franchiseId||'',row.dataset.franchise||'',row.querySelector('.card-next')?.textContent||'',row.querySelector('.card-dates')?.textContent||'',row.querySelector('.card-top strong,.enrollment-card-name strong')?.textContent||''].join('|');
  }
  async function open(row){if(Number(demo.journeyId)!==Number(row.dataset.journeyId))stopLockRecovery();hideReplyProgress();panel.dataset.messageRoute='loading';manualParentFormRequest=null;syncServiceResolveButton();panel.dataset.facebookSenderId='';setMessengerLastParentAt(0);openJourneyCardKey=journeyCardKey(row);closeCaptureReview();if(lockPending&&Number(demo.journeyId)!==Number(row.dataset.journeyId)){++lockGeneration;lockPending=false;lockNeedsRecheck=false;}if(lockOwned&&lockJourneyId!==Number(row.dataset.journeyId))await releaseHeldLock();if(!lockOwned){lockMessage('Checking control…');updateLockControls();}resetReplyAssistance();resetManualComposer();appointmentDraft={journeyId:0,scheduledAt:0,text:'',editing:false,busy:false,deleted:false,delivered:false,notice:''};stage4Draft=null;renderConversationAiCost(null);demo.facebookName=row.querySelector('.card-top strong')?.textContent.trim()||'Parent';demo.location=row.dataset.franchise||'';demo.franchiseId=Number(row.dataset.franchiseId)||null;demo.journeyId=Number(row.dataset.journeyId)||null;panel.dataset.journeyId=String(demo.journeyId||'');panel.dataset.inquiryId=String(row.dataset.inquiryId||'');updateLockControls();demo.stage=row.closest('.journey-column')?.querySelector('h3')?.textContent.trim()||'Inquiry';panel.dataset.stage=row.closest('.journey-column')?.dataset.stage||'inquiry';replyDrawer.hidden=panel.dataset.stage==='enrollment';setCancelAppointmentDock(false);setActionDockStage(panel.dataset.stage);setQuickGuide(panel.dataset.stage);demo.status=row.dataset.status||row.querySelector('.priority')?.textContent.trim()||'Active';demo.next=row.querySelector('.card-next span')?.textContent.trim()||'None';stage2State=null;parentConfirmationState=null;franchiseCopyKey='';nestHubDeliveryPayload=null;nestHubDelivery.hidden=true;scheduleFormReceived=false;autoScheduleFormId=0;autoScheduleFormData=null;document.getElementById('journeyFranchiseNextAction').hidden=true;document.getElementById('journeyParentName').textContent=demo.facebookName;document.getElementById('journeyLocation').textContent=demo.location;document.getElementById('journeyChildName').textContent='Child: —';document.getElementById('journeyChildName').hidden=false;document.getElementById('journeyFacebookId').textContent='Facebook ID: —';document.getElementById('journeyStage').textContent=friendlyStage(panel.dataset.stage||demo.stage);document.getElementById('journeyStatus').textContent=friendlyStatus(demo.status);document.getElementById('journeyNextAction').textContent=friendlyNext(demo.next,panel.dataset.stage||demo.stage);document.getElementById('scheduledWhere').textContent=demo.location;document.getElementById('scheduleActionCard').hidden=!['inquiry','inquiry-followup'].includes(panel.dataset.stage);document.getElementById('handoffCard').hidden=true;stage4FollowUpBlock.hidden=true;document.getElementById('enrollmentActionCard').hidden=true;document.getElementById('undoEnrollmentConfirm').hidden=true;document.getElementById('undoEnrollmentConfirm').style.display='none';document.getElementById('undoEnrollmentError').hidden=true;document.getElementById('undoEnrollmentNote').value='';document.getElementById('undoEnrollmentButton').hidden=false;document.getElementById('undoEnrollmentButton').disabled=false;document.getElementById('waitingBlock').hidden=true;document.getElementById('franchiseResultBlock').hidden=true;document.getElementById('franchiseResultNote').value='';document.getElementById('franchiseResultError').hidden=true;document.getElementById('stage2UpdateBlock').hidden=true;document.getElementById('rescheduleForm').hidden=true;document.getElementById('rescheduleForm').style.display='none';document.getElementById('cancelAppointmentForm').hidden=true;document.getElementById('cancelAppointmentForm').style.display='none';document.getElementById('cancelAppointmentNote').value='';setStage4DockDisabled(true);document.getElementById('enrolledForm').hidden=true;document.getElementById('enrolledForm').style.display='none';document.getElementById('enrolledNote').value='';document.getElementById('followUpLaterForm').hidden=true;document.getElementById('followUpLaterForm').style.display='none';document.getElementById('followUpNote').value='';document.getElementById('notInterestedForm').hidden=true;document.getElementById('notInterestedForm').style.display='none';document.getElementById('notInterestedNote').value='';setFollowUpDefaults();document.getElementById('markFranchiseSent').hidden=false;document.getElementById('cancelAppointment').hidden=false;document.getElementById('rescheduleAppointment').hidden=false;document.getElementById('cancelReschedule').hidden=false;document.querySelector('#rescheduleForm button[type="submit"]').textContent='Save New Schedule';document.getElementById('handoffDetailsToggle').hidden=true;document.getElementById('handoffDetailsToggle').setAttribute('aria-expanded','false');document.getElementById('copyMessageBlock').hidden=true;document.getElementById('franchiseHandoffActions').hidden=false;document.getElementById('copyFranchiseMessage').hidden=false;document.getElementById('handoffStatus').hidden=false;document.getElementById('handoffKicker').textContent='Franchise Handoff';document.getElementById('appointmentActionLabel').textContent='Update appointment';document.getElementById('handoffStatus').textContent='Ready to send';scheduleVerificationPending=false;showScheduleFeedback('');setSchedulePrepared(false);document.getElementById('scheduleForm').reset();document.getElementById('parentMessageNote').value='';document.getElementById('directEnrollNote').value='';document.getElementById('directEnrollError').hidden=true;setScheduleDefaults();setScheduleMode('trial');buildInitialTimeline(row);stage1bLastMessageAt=0;stage1bNextActionAt=0;stage1bFollowupSentAt=0;stage1bNextActionType='none';panel.classList.add('open');updateStage1bTiming();startConversationRefresh(Number(row.dataset.inquiryId)||0);panel.setAttribute('aria-hidden','false');backdrop.hidden=false;void loadMessageRouting(Number(row.dataset.inquiryId)||0,Number(demo.journeyId)||0);if(!lockOwned&&!lockPending)takeControlButton.click();if(['inquiry','inquiry-followup'].includes(panel.dataset.stage)){if(!demo.franchiseId)demo.franchiseId=await resolveFranchiseId(demo.location);if(demo.franchiseId)loadSessions(demo.franchiseId);else document.getElementById('scheduleSession').innerHTML='<option value="0">None</option>';await loadInquiryDetail(); }else if(panel.dataset.stage==='awaiting-outcome'){await loadAwaitingOutcomeDetail();}else if(panel.dataset.stage==='inquiry-follow-up-pending'){await loadReengagementDetail();}else if(demo.stage==='Scheduled'){await loadStage2Detail();}else if(demo.stage==='Follow-up / Decision'){await loadFollowUpDetail();}else if(demo.stage==='Enrollment'){await loadEnrollmentDetail();}usageEvent('journey_opened',{module:'journey_panel',action:'open',target:'journey',journey_id:demo.journeyId,franchise_id:demo.franchiseId||0,stage:demo.stage,status:demo.status});}
  function close(){manualParentFormRequest=null;manualParentFormButton.hidden=true;manualParentFormButton.style.display='none';stopLockRecovery();++routeRequest;routeOverlay.hidden=true;routeButton.hidden=true;serviceResolveButton.hidden=true;serviceResolveButton.style.display='none';stage4Draft=null;stage1bTiming.hidden=true;hideReplyProgress();setAiBusy(false);closeCaptureReview();if(lockOwned)releaseHeldLock();else {++lockGeneration;stopLockRenewal();lockNeedsRecheck=false;lockPending=false;updateLockControls();}stopConversationRefresh();panel.classList.remove('open');syncManualParentFormButton();panel.setAttribute('aria-hidden','true');backdrop.hidden=true;}
  function bindJourneyCard(row){if(!row||row.dataset.journeyBound==='true')return;row.dataset.journeyBound='true';row.style.cursor='pointer';row.addEventListener('click',event=>{if(event.target.closest('.journey-card-details'))return;void open(row);});}
  document.querySelectorAll('.work-row').forEach(bindJourneyCard);
  window.addEventListener('journey-card-added',event=>bindJourneyCard(event.detail?.row));
  /*   Shared 5-second board updates must not reset the open editor or its automatic control lease */
  window.addEventListener('journey-sync-refresh',()=>{void refreshOpenJourneyFromBoard();});
  /*   Stage 1B shares the conversation and history workspace. */
  async function loadReengagementDetail(){
    const id=Number(demo.journeyId)||0;if(!id)return;
    const response=await fetch(API+'/ad_journey_detail?journey_id='+encodeURIComponent(id),{headers:{Authorization:'Bearer '+journeyToken},cache:'no-store'});
    if(!response.ok)return;
    const data=await response.json().catch(()=>({}));if(Number(demo.journeyId)!==id||!panel.classList.contains('open'))return;
    const journey=data.journey||{};
    setJourneyHeaderDetails(data.inquiry||{});renderConversationAiCost(journey);
    stage1bNextActionAt=Number(journey.next_action_at)||0;stage1bFollowupSentAt=Math.max(Number(journey.stage1b_followup1_sent_at)||0,Number(journey.stage1b_followup2_sent_at)||0);stage1bNextActionType=String(journey.next_action_type||'none');updateStage1bTiming();
    document.getElementById('journeyStage').textContent='Re-engagement';
    document.getElementById('journeyStatus').textContent=friendlyStatus(journey.current_status||'active');
    document.getElementById('journeyNextAction').textContent=stage1bFollowupSentAt?'Wait for Parent · Dormancy':friendlyNext(journey.next_action_type||'none',journey.current_stage||'inquiry_follow_up_pending');
    conversationFingerprint='';if(conversationInquiryId&&!conversationLoading)void loadMessengerConversation(conversationInquiryId,false);
    renderRealTimeline(Array.isArray(data.ad_journey_events)?data.ad_journey_events:[]);
  }
  /*   Stage 3 loads the running AI cost when opened as well as during later refreshes. */
  async function loadAwaitingOutcomeDetail(){
    const id=Number(demo.journeyId)||0;if(!id)return;
    const response=await fetch(API+'/ad_journey_detail?journey_id='+encodeURIComponent(id),{headers:{Authorization:'Bearer '+journeyToken},cache:'no-store'});
    if(!response.ok)return;
    const data=await response.json();if(Number(demo.journeyId)!==id||!panel.classList.contains('open'))return;
    const journey=data.journey||{};
    const events=Array.isArray(data.ad_journey_events)?data.ad_journey_events:[];
    const child=events.find(e=>e.event_data?.child_name)?.event_data.child_name;
    setJourneyHeaderDetails(data.inquiry||{},child);
    renderConversationAiCost(journey);
    document.getElementById('journeyStage').textContent=friendlyStage(journey.current_stage||'awaiting_outcome');
    document.getElementById('journeyStatus').textContent=friendlyStatus(journey.current_status);
    document.getElementById('journeyNextAction').textContent=friendlyNext(journey.next_action_type,journey.current_stage);
    renderRealTimeline(Array.isArray(data.ad_journey_events)?data.ad_journey_events:[]);
  }
  async function refreshOpenJourneyFromBoard(){
    if(journeySyncRefreshBusy){journeySyncRefreshQueued=true;return;}
    journeySyncRefreshBusy=true;
    try{
      do{
        journeySyncRefreshQueued=false;
        if(!panel.classList.contains('open')||!demo.journeyId)break;
        const id=Number(demo.journeyId);
        const row=document.querySelector('.journey-card[data-journey-id="'+String(id)+'"]');
        if(!row){close();break;}
        const key=journeyCardKey(row);
        if(key===openJourneyCardKey)continue;
        const nextStage=row.closest('.journey-column')?.dataset.stage||'';
        if(nextStage!==panel.dataset.stage){
          /*   Actual stage transitions require the existing stage-specific setup */
          await open(row);
        }else{
          /*   Only this journey changed: update its data, not the whole panel or lock */
          if(nextStage==='scheduled')await loadStage2Detail();
          else if(nextStage==='inquiry'||nextStage==='inquiry-followup')await loadInquiryDetail();
          else if(nextStage==='followup')await loadFollowUpDetail();
          else if(nextStage==='enrollment')await loadEnrollmentDetail();
          else if(nextStage==='awaiting-outcome')await loadAwaitingOutcomeDetail();
          else if(nextStage==='inquiry-follow-up-pending')await loadReengagementDetail();
          if(Number(demo.journeyId)===id)openJourneyCardKey=key;
        }
      }while(journeySyncRefreshQueued);
    }catch(error){console.warn('Could not refresh the open journey:',error);}
    finally{journeySyncRefreshBusy=false;}
  }
  document.getElementById('closeJourneyPanel').addEventListener('click',close);backdrop.addEventListener('click',close);document.getElementById('journeyQuickGuideButton').addEventListener('click',()=>toggleQuickGuide());document.getElementById('journeyQuickGuideLanguage').addEventListener('click',switchQuickGuideLanguage);document.getElementById('closeJourneyQuickGuide').addEventListener('click',()=>toggleQuickGuide(false));
  document.getElementById('handoffDetailsToggle').addEventListener('click',()=>{const toggle=document.getElementById('handoffDetailsToggle');const block=document.getElementById('copyMessageBlock');const expanded=toggle.getAttribute('aria-expanded')==='true';toggle.setAttribute('aria-expanded',expanded?'false':'true');block.hidden=expanded;});
  document.getElementById('undoEnrollmentButton').addEventListener('click',()=>{const confirmBox=document.getElementById('undoEnrollmentConfirm');document.getElementById('undoEnrollmentError').hidden=true;confirmBox.hidden=false;confirmBox.style.display='';document.getElementById('undoEnrollmentButton').disabled=true;confirmBox.scrollIntoView({behavior:'smooth',block:'nearest'});});
  document.getElementById('cancelUndoEnrollment').addEventListener('click',()=>{document.getElementById('undoEnrollmentConfirm').hidden=true;document.getElementById('undoEnrollmentConfirm').style.display='none';document.getElementById('undoEnrollmentError').hidden=true;document.getElementById('undoEnrollmentNote').value='';document.getElementById('undoEnrollmentButton').disabled=false;});
  document.getElementById('confirmUndoEnrollment').addEventListener('click',async()=>{if(!demo.journeyId)return;const button=document.getElementById('confirmUndoEnrollment');const errorBox=document.getElementById('undoEnrollmentError');const note=document.getElementById('undoEnrollmentNote').value.trim();if(!note){errorBox.textContent='Please enter the reason for undoing this enrollment.';errorBox.hidden=false;return;}button.disabled=true;button.textContent='Undoing...';errorBox.hidden=true;try{const response=await fetch(`${API}/ad_journey_undo_enrollment`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${journeyToken}`},body:JSON.stringify({journey_id:demo.journeyId,note})});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.message||data.error||data.detail||'Unable to undo enrollment.');const updatedJourney=data.updated_journey||data.ad_journey||data.journey||null;if(!updatedJourney||String(updatedJourney.current_stage||'').toLowerCase()==='enrollment'||updatedJourney.enrolled===true)throw new Error('Enrollment history was updated, but the journey did not return to its previous stage.');usageEvent('enrollment_reverted',{module:'journey_panel',action:'undo',target:'journey',journey_id:demo.journeyId,franchise_id:Number(updatedJourney.franchise_id)||demo.franchiseId||0});if(typeof loadBoard==='function')await loadBoard();close();}catch(error){errorBox.textContent=error.message;errorBox.hidden=false;}finally{button.disabled=false;button.textContent='Confirm Undo';}});
  document.getElementById('scheduleForm').addEventListener('submit',async e=>{
    e.preventDefault();
    const type=document.querySelector('input[name="visitType"]:checked').value;
    const saveButton=document.getElementById('saveScheduleButton');
    if(type==='message'){
      if(!demo.journeyId)return;
      const note=document.getElementById('parentMessageNote').value.trim()||'Follow-up message sent to parent.';
      saveButton.disabled=true;saveButton.textContent='Saving...';
      try{
        const response=await fetch(`${API}/ad_journey_parent_message`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${journeyToken}`},body:JSON.stringify({journey_id:demo.journeyId,note})});
        const data=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(data.message||data.error||data.detail||'Unable to record parent message.');
        panel.dataset.stage='inquiry';setActionDockStage('inquiry');setQuickGuide('inquiry');
        document.getElementById('journeyStage').textContent='Active Conversation';
        document.getElementById('journeyStatus').textContent='Active Conversation';
        document.getElementById('journeyNextAction').textContent='Continue Conversation';
        document.getElementById('parentMessageNote').value='';
        addTimeline('Message sent to parent',note);
        usageEvent('parent_message_sent',{module:'journey_panel',action:'message',target:'journey',journey_id:demo.journeyId,franchise_id:demo.franchiseId||0});
        if(typeof loadBoard==='function')await loadBoard();
        await loadInquiryDetail();
        setScheduleMode('message');
      }catch(error){alert(error.message);}
      finally{saveButton.disabled=false;saveButton.textContent='Record Message';const trial=document.querySelector('input[name="visitType"][value="trial"]');trial.checked=true;setScheduleMode('trial');}
      return;
    }
    if(type==='enroll'){
      if(!demo.journeyId)return;
      const note=document.getElementById('directEnrollNote').value.trim()||'Enrollment reported directly from inquiry.';
      const errorBox=document.getElementById('directEnrollError');
      saveButton.disabled=true;saveButton.textContent='Saving...';errorBox.hidden=true;
      try{
        const response=await fetch(`${API}/ad_journey_enrolled_stage1`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${journeyToken}`},body:JSON.stringify({journey_id:demo.journeyId,note})});
        const data=await response.json().catch(()=>({}));
        if(!response.ok)throw new Error(data.message||data.error||data.detail||'Unable to record enrollment.');
        usageEvent('enrollment_reported',{module:'journey_panel',action:'enrolled_from_inquiry',target:'journey',journey_id:demo.journeyId,franchise_id:demo.franchiseId||0});
        if(typeof loadBoard==='function')await loadBoard();
        close();
      }catch(error){errorBox.textContent=error.message;errorBox.hidden=false;}
      finally{saveButton.disabled=false;saveButton.textContent='Confirm Enrolled';}
      return;
    }
    if(!schedulePrepared){showScheduleFeedback('Wait for the parent form to load into the schedule, then review and approve the details.');return;}
    const parent=document.getElementById('scheduleParent').value.trim();
    const session=type==='visit'?'Visit — no class session':'Free Trial — no class session';
    const date=document.getElementById('scheduleDate').value;
    const time=getSelectedTime();
    const child=document.getElementById('scheduleChild').value.trim();
    const ageYears=document.getElementById('scheduleAgeYears').value;
    const ageMonths=document.getElementById('scheduleAgeMonths').value;
    const notes=document.getElementById('scheduleNotes').value.trim();
    if(!parent||!date||!time||!child||!demo.journeyId){showScheduleFeedback('Please complete the parent, child, date and time before saving.');return;}
    const typeLabel=type==='trial'?'Free Trial':'Visit';
    const age=formatAge(ageYears,ageMonths);
    const scheduledFor=new Date(`${date}T${time}:00`).getTime();
    saveButton.disabled=true;saveButton.textContent='Saving...';const topSave=document.getElementById('journeySaveScheduleTop');topSave.disabled=true;topSave.textContent='Saving...';showScheduleFeedback('');
    try{
      const response=await fetch(`${API}/ad_journey_schedule`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${journeyToken}`},body:JSON.stringify({journey_id:demo.journeyId,schedule_type:type,scheduled_for:scheduledFor,session_id:0,note:notes,parent_name:parent,child_name:child,age_years:ageYears===''?0:Number(ageYears),age_months:ageMonths===''?0:Number(ageMonths),session_name:session})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||data.success===false||data.error||data.code)throw new Error(data.message||data.error||data.detail||'Unable to save schedule.');
      /*   Confirm the stage change and schedule event actually exist before displaying Saved */
      const checkResponse=await fetch(`${API}/ad_journey_detail?journey_id=${encodeURIComponent(demo.journeyId)}`,{headers:{Authorization:`Bearer ${journeyToken}`},cache:'no-store'});
      const check=await checkResponse.json().catch(()=>({}));
      const scheduleEvents=Array.isArray(check.ad_journey_events)?check.ad_journey_events:[];
      const confirmedEvent=scheduleEvents.find(event=>['trial_scheduled','visit_scheduled'].includes(event.event_type)&&Math.abs(Number(event.scheduled_for)-scheduledFor)<60000);
      if(!checkResponse.ok||String(check.journey?.current_stage||'').toLowerCase()!=='scheduled'||!confirmedEvent){
        scheduleVerificationPending=true;
        showScheduleFeedback('The save request was accepted, but the schedule could not be verified yet. Reopen this journey to check before trying again.');
        return;
      }
      /*   The confirmation is recorded in Conversation after the schedule is verified */
      stage2State={appointmentEventId:Number(confirmedEvent.id)||0,scheduledFor,typeLabel,parent,child,age,franchiseSent:false,cancelled:false,scheduleRecordedAt:Number(confirmedEvent.event_at)||Number(confirmedEvent.created_at)||0};parentConfirmationState=false;
      window.dispatchEvent(new CustomEvent('ad-parent-form-scheduled',{detail:{ad_journey_id:Number(demo.journeyId)}}));
      document.getElementById('journeyParentName').textContent=parent;setJourneyHeaderDetails({},child);panel.dataset.stage='scheduled';setActionDockStage('scheduled');setQuickGuide('scheduled');
      document.getElementById('journeyStage').textContent='Appointment Scheduled';
      document.getElementById('journeyStatus').textContent=type==='trial'?'Free Trial Scheduled':'Visit Scheduled';
      document.getElementById('journeyNextAction').textContent='Send Details to Franchise';
      document.getElementById('handoffTitle').textContent=`${typeLabel} Scheduled`;
      document.getElementById('handoffDetailsLabel').textContent=`${typeLabel} Details`;
      document.getElementById('handoffDetailsToggle').hidden=true;
      document.getElementById('handoffDetailsToggle').setAttribute('aria-expanded','true');
      document.getElementById('copyMessageBlock').hidden=false;
      document.getElementById('stage2DockSend').hidden=false;
      document.getElementById('stage2DockActions').style.gridTemplateColumns='repeat(4,minmax(0,1fr))';
      document.getElementById('scheduledWhen').textContent=`${formatDate(date)} · ${formatTime(time)}`;document.getElementById('scheduleSavedHelp').textContent='The appointment is recorded. Next, send the confirmation to the parent, then send the details to the franchise.';
      document.getElementById('franchiseMessage').textContent=buildFranchiseMessage({typeLabel,parent,facebook:demo.facebookName,child,age,session,scheduledFor,notes});
      document.getElementById('scheduleActionCard').hidden=true;
      document.getElementById('handoffCard').hidden=false;
      document.getElementById('stage2UpdateBlock').hidden=false;
      /*   Only the verified schedule approval triggers a NestHub action; never the form submission. */
      try{
        const verifiedFranchise=Number(check.journey?.franchise_id)||0;
        const verifiedEventId=Number(confirmedEvent.id)||0;
        const formInfo=autoScheduleFormData;
        const payload=nestHubActionPayload({journeyId:Number(demo.journeyId),franchiseId:verifiedFranchise,eventId:verifiedEventId,type,scheduledFor,parent,child,ageYears,ageMonths,session,notes,facebook:demo.facebookName,form:formInfo});
        void deliverNestHubAction(payload);
      }catch(error){showNestHubDelivery('failed',(error?.message||'Could not prepare franchise notification.')+' The schedule is saved; the parent confirmation and Messenger copy remain available.')}
      showParentConfirmationGate();
      await loadParentConfirmation(scheduledFor);
      addTimeline(`${typeLabel} scheduled`,`${formatDate(date)} · ${formatTime(time)} · ${session}`);
      usageEvent('schedule_saved',{module:'journey_panel',action:'save',target:'journey',journey_id:demo.journeyId,franchise_id:demo.franchiseId||0,schedule_type:type,session_id:0,scheduled_for:scheduledFor});
      conversationFingerprint='';if(conversationInquiryId)await loadMessengerConversation(conversationInquiryId,false);
      if(typeof loadBoard==='function')await loadBoard();
    }catch(error){showScheduleFeedback(error.message||'Unable to save schedule.');}
    finally{saveButton.disabled=scheduleVerificationPending;saveButton.textContent='Save Schedule';topSave.disabled=scheduleVerificationPending;topSave.textContent=type==='visit'?'Book The Visit':'Book The Trial';}
  });
  document.getElementById('copyFranchiseMessage').addEventListener('click',async()=>{await navigator.clipboard.writeText(document.getElementById('franchiseMessage').textContent);document.getElementById('copyFranchiseMessage').textContent='Copied';setTimeout(()=>document.getElementById('copyFranchiseMessage').textContent='Copy Message',1200);});
  document.getElementById('markFranchiseSent').addEventListener('click',async()=>{if(parentConfirmationState!==true)return;const button=document.getElementById('markFranchiseSent');if(!demo.journeyId)return;button.disabled=true;button.textContent='Saving...';try{const response=await fetch(`${API}/ad_journey_franchise_sent`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${journeyToken}`},body:JSON.stringify({journey_id:demo.journeyId,note:`Sent ${stage2State?.typeLabel||'appointment'} details to franchise`})});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.message||data.error||data.detail||'Unable to mark details as sent.');document.getElementById('journeyStage').textContent='Appointment Scheduled';document.getElementById('journeyStatus').textContent='Details Sent to Franchise';document.getElementById('journeyNextAction').textContent='Wait for Visit / Free Trial';document.getElementById('handoffStatus').textContent='Sent';document.getElementById('scheduleSavedHelp').textContent='The schedule is recorded and the franchise has been notified.';if(stage2State)stage2State.franchiseSent=true;refreshFranchiseNextAction();button.hidden=true;document.getElementById('stage2DockSend').hidden=true;document.getElementById('stage2DockActions').style.gridTemplateColumns='repeat(3,minmax(0,1fr))';const dueAt=Number(data.ad_journey_event?.due_at)||0;document.getElementById('expectedUpdateTime').textContent=formatDateTime(dueAt);document.getElementById('waitingBlock').hidden=false;addTimeline('Details sent to franchise',`Update expected ${formatDateTime(dueAt)}`);usageEvent('franchise_details_sent',{module:'journey_panel',action:'send',target:'journey',journey_id:demo.journeyId,franchise_id:Number(data.ad_journey?.franchise_id)||demo.franchiseId||0,scheduled_for:Number(data.ad_journey_event?.scheduled_for)||0,due_at:dueAt,status:'sent_to_franchise'});if(typeof loadBoard==='function')await loadBoard();}catch(error){alert(error.message);}finally{button.disabled=false;button.textContent='Mark as Sent';}});
  document.querySelectorAll('.franchise-result-button').forEach(button=>button.addEventListener('click',async()=>{if(!demo.journeyId)return;const note=document.getElementById('franchiseResultNote').value.trim();const errorBox=document.getElementById('franchiseResultError');if(!note){errorBox.textContent='Add the franchise result note first.';errorBox.hidden=false;return;}const resultType=button.dataset.result;const original=button.textContent;button.disabled=true;button.textContent='Saving...';errorBox.hidden=true;try{const endpoint=resultType==='enrolled'?'ad_journey_enrolled_stage4':'ad_journey_result_stage';const payload=resultType==='enrolled'?{journey_id:demo.journeyId,note}:{journey_id:demo.journeyId,result_type:resultType,note};const response=await fetch(`${API}/${endpoint}`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${journeyToken}`},body:JSON.stringify(payload)});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.message||data.error||data.detail||(resultType==='enrolled'?'Unable to record enrollment.':'Unable to save franchise result.'));if(resultType==='enrolled')usageEvent('enrollment_reported',{module:'journey_panel',action:'enrolled_from_franchise_result',target:'journey',journey_id:demo.journeyId,franchise_id:demo.franchiseId||0});else usageEvent('franchise_result_saved',{module:'journey_panel',action:'result',target:'journey',journey_id:demo.journeyId,franchise_id:demo.franchiseId||0,result_type:resultType});if(typeof loadBoard==='function')await loadBoard();close();}catch(error){errorBox.textContent=error.message;errorBox.hidden=false;}finally{button.disabled=false;button.textContent=original;}}));
  document.getElementById('rescheduleAppointment').addEventListener('click',()=>{if(!stage2State)return;document.getElementById('cancelAppointmentForm').hidden=true;document.getElementById('cancelAppointmentForm').style.display='none';const form=document.getElementById('rescheduleForm');form.hidden=false;form.style.display='';form.scrollIntoView({behavior:'smooth',block:'nearest'});});
  document.getElementById('cancelReschedule').addEventListener('click',()=>{const form=document.getElementById('rescheduleForm');form.hidden=true;form.style.display='none';if(demo.stage==='Follow-up / Decision')document.getElementById('notInterestedAction').hidden=false;setStage4DockDisabled(false);});
  document.getElementById('cancelAppointment').addEventListener('click',()=>{if(!stage2State)return;const rescheduleForm=document.getElementById('rescheduleForm');rescheduleForm.hidden=true;rescheduleForm.style.display='none';const form=document.getElementById('cancelAppointmentForm');form.hidden=false;form.style.display='';setCancelAppointmentDock(true);form.scrollIntoView({behavior:'smooth',block:'nearest'});});
  document.getElementById('backCancelAppointment').addEventListener('click',()=>{const form=document.getElementById('cancelAppointmentForm');form.hidden=true;form.style.display='none';setCancelAppointmentDock(false);});
  document.getElementById('cancelAppointmentForm').addEventListener('submit',async e=>{e.preventDefault();if(!demo.journeyId||!stage2State)return;const note=document.getElementById('cancelAppointmentNote').value.trim();if(!note)return;const button=document.getElementById('confirmCancelAppointment');button.disabled=true;button.textContent='Cancelling...';try{const response=await fetch(`${API}/ad_journey_cancel`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${journeyToken}`},body:JSON.stringify({journey_id:demo.journeyId,note})});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.message||data.error||data.detail||'Unable to cancel appointment.');usageEvent('appointment_cancelled',{module:'journey_panel',action:'cancel',target:'journey',journey_id:demo.journeyId,franchise_id:demo.franchiseId||0});document.getElementById('cancelAppointmentForm').hidden=true;document.getElementById('cancelAppointmentForm').style.display='none';setCancelAppointmentDock(false);if(typeof loadBoard==='function')await loadBoard();close();}catch(error){alert(error.message);}finally{button.disabled=false;button.textContent='Confirm Cancel';}});
  document.getElementById('stage4FollowUpSentButton').addEventListener('click',async()=>{
    const button=document.getElementById('stage4FollowUpSentButton'),feedback=document.getElementById('stage4FollowUpFeedback'),journeyId=Number(demo.journeyId)||0;
    if(!journeyId||!lockOwned||lockPending||lockJourneyId!==journeyId)return;
    const number=Number(button.dataset.followUpNumber)||0;if(number!==1&&number!==2)return;
    button.disabled=true;button.textContent='Recording…';feedback.textContent='';
    try{
      const note=number===1?'Initial Stage 4 follow-up sent to parent.':'Final Stage 4 follow-up sent to parent.';
      const response=await fetch(API+'/ad_journey_stage4_followup_sent',{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+journeyToken},body:JSON.stringify({journey_id:journeyId,note})});
      const data=await response.json().catch(()=>({}));
      if(!response.ok||data.success!==true)throw Error(typeof data.message==='string'?data.message:(typeof data.error==='string'?data.error:'Unable to confirm the follow-up.'));
      usageEvent('stage4_follow_up_sent',{module:'journey_panel',action:'confirm_sent',target:'journey',journey_id:journeyId,franchise_id:demo.franchiseId||0,follow_up_number:number});
      if(Number(demo.journeyId)===journeyId){await loadFollowUpDetail();if(typeof loadBoard==='function')await loadBoard();}
    }catch(error){if(Number(demo.journeyId)===journeyId)feedback.textContent=error.message||'Unable to record follow-up.';}
    finally{button.disabled=false;button.textContent=number===1?'Confirm First Follow-up Sent':'Confirm Final Follow-up Sent';}
  });
  document.getElementById('stage4EnrolledButton').addEventListener('click',()=>{setStage4DockDisabled(true);document.getElementById('rescheduleForm').hidden=true;document.getElementById('rescheduleForm').style.display='none';document.getElementById('followUpLaterForm').hidden=true;document.getElementById('followUpLaterForm').style.display='none';document.getElementById('notInterestedForm').hidden=true;document.getElementById('notInterestedForm').style.display='none';const form=document.getElementById('enrolledForm');form.hidden=false;form.style.display='';form.scrollIntoView({behavior:'smooth',block:'nearest'});});
  document.getElementById('backEnrolled').addEventListener('click',()=>{const form=document.getElementById('enrolledForm');form.hidden=true;form.style.display='none';document.getElementById('notInterestedAction').hidden=false;setStage4DockDisabled(false);});
  document.getElementById('enrolledForm').addEventListener('submit',async e=>{e.preventDefault();if(!demo.journeyId)return;const note=document.getElementById('enrolledNote').value.trim()||'Enrollment reported from Stage 4';const button=e.currentTarget.querySelector('button[type="submit"]');button.disabled=true;button.textContent='Saving...';try{const response=await fetch(`${API}/ad_journey_enrolled_stage4`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${journeyToken}`},body:JSON.stringify({journey_id:demo.journeyId,note})});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.message||data.error||data.detail||'Unable to record enrollment.');usageEvent('enrollment_reported',{module:'journey_panel',action:'enrolled',target:'journey',journey_id:demo.journeyId,franchise_id:demo.franchiseId||0});if(typeof loadBoard==='function')await loadBoard();close();}catch(error){alert(error.message);}finally{button.disabled=false;button.textContent='Confirm Enrolled';}});
  document.getElementById('stage4RescheduleButton').addEventListener('click',()=>{if(!stage2State)return;setStage4DockDisabled(true);document.getElementById('followUpLaterForm').hidden=true;document.getElementById('followUpLaterForm').style.display='none';document.getElementById('notInterestedForm').hidden=true;document.getElementById('notInterestedForm').style.display='none';const form=document.getElementById('rescheduleForm');form.hidden=false;form.style.display='';form.scrollIntoView({behavior:'smooth',block:'nearest'});});
  document.querySelectorAll('[data-follow-up-days]').forEach(button=>button.addEventListener('click',()=>{const days=Number(button.dataset.followUpDays);const date=new Date();date.setHours(12,0,0,0);date.setDate(date.getDate()+days);const dateInput=document.getElementById('followUpDate');dateInput.value=date.getFullYear()+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');document.querySelectorAll('[data-follow-up-days]').forEach(choice=>choice.classList.toggle('is-selected',choice===button));}));
  document.getElementById('followUpDate').addEventListener('input',()=>document.querySelectorAll('[data-follow-up-days]').forEach(button=>button.classList.remove('is-selected')));
  document.getElementById('followUpLaterButton').addEventListener('click',()=>{const rescheduleForm=document.getElementById('rescheduleForm');rescheduleForm.hidden=true;rescheduleForm.style.display='none';setStage4DockDisabled(true);const form=document.getElementById('followUpLaterForm');form.hidden=false;form.style.display='';form.scrollIntoView({behavior:'smooth',block:'nearest'});});
  document.getElementById('backFollowUpLater').addEventListener('click',()=>{const form=document.getElementById('followUpLaterForm');form.hidden=true;form.style.display='none';document.getElementById('notInterestedAction').hidden=false;setStage4DockDisabled(false);const rescheduleForm=document.getElementById('rescheduleForm');rescheduleForm.hidden=true;rescheduleForm.style.display='none';});
  document.getElementById('followUpLaterForm').addEventListener('submit',async e=>{e.preventDefault();if(!demo.journeyId)return;const date=document.getElementById('followUpDate').value;const time=getFollowUpTime();const note=document.getElementById('followUpNote').value.trim();if(!date||!time||!note)return;const followUpAt=new Date(`${date}T${time}:00`).getTime();const button=e.currentTarget.querySelector('button[type="submit"]');button.disabled=true;button.textContent='Saving...';try{const response=await fetch(`${API}/ad_journey_parent_deciding`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${journeyToken}`},body:JSON.stringify({journey_id:demo.journeyId,decision_status:document.getElementById('followUpDecisionStatus').value,follow_up_at:followUpAt,note})});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.message||data.error||data.detail||'Unable to schedule follow-up.');usageEvent('follow_up_scheduled',{module:'journey_panel',action:'schedule',target:'journey',journey_id:demo.journeyId,franchise_id:demo.franchiseId||0,follow_up_at:followUpAt});if(typeof loadBoard==='function')await loadBoard();close();}catch(error){alert(error.message);}finally{button.disabled=false;button.textContent='Save Follow-up';}});
  document.getElementById('notInterestedButton').addEventListener('click',()=>{const rescheduleForm=document.getElementById('rescheduleForm');rescheduleForm.hidden=true;rescheduleForm.style.display='none';setStage4DockDisabled(true);const form=document.getElementById('notInterestedForm');form.hidden=false;form.style.display='';form.scrollIntoView({behavior:'smooth',block:'nearest'});});
  document.getElementById('backNotInterested').addEventListener('click',()=>{const form=document.getElementById('notInterestedForm');form.hidden=true;form.style.display='none';document.getElementById('notInterestedAction').hidden=false;setStage4DockDisabled(false);const rescheduleForm=document.getElementById('rescheduleForm');rescheduleForm.hidden=true;rescheduleForm.style.display='none';});
  document.getElementById('notInterestedForm').addEventListener('submit',async e=>{e.preventDefault();if(!demo.journeyId)return;const note=document.getElementById('notInterestedNote').value.trim();if(!note)return;const button=e.currentTarget.querySelector('button[type="submit"]');button.disabled=true;button.textContent='Closing...';try{const response=await fetch(`${API}/ad_journey_not_interested`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${journeyToken}`},body:JSON.stringify({journey_id:demo.journeyId,note})});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.message||data.error||data.detail||'Unable to close journey.');usageEvent('parent_not_interested',{module:'journey_panel',action:'close',target:'journey',journey_id:demo.journeyId,franchise_id:demo.franchiseId||0});if(typeof loadBoard==='function')await loadBoard();close();}catch(error){alert(error.message);}finally{button.disabled=false;button.textContent='Confirm No Longer Interested';}});
  document.getElementById('rescheduleForm').addEventListener('submit',async e=>{e.preventDefault();if(!demo.journeyId||!stage2State)return;const sessionSelect=document.getElementById('rescheduleSession');const date=document.getElementById('rescheduleDate').value;const time=getRescheduleTime();const note=document.getElementById('rescheduleNote').value.trim();if(sessionSelect.value===''||!date||!time)return;const scheduledFor=new Date(`${date}T${time}:00`).getTime();const sessionName=sessionSelect.options[sessionSelect.selectedIndex]?.text||'None';const button=e.currentTarget.querySelector('button[type="submit"]');button.disabled=true;button.textContent='Saving...';try{const response=await fetch(`${API}/ad_journey_reschedule`,{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${journeyToken}`},body:JSON.stringify({journey_id:demo.journeyId,scheduled_for:scheduledFor,session_id:Number(sessionSelect.value),session_name:sessionName,note})});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.message||data.error||data.detail||'Unable to reschedule appointment.');usageEvent('appointment_rescheduled',{module:'journey_panel',action:'reschedule',target:'journey',journey_id:demo.journeyId,franchise_id:demo.franchiseId||0,session_id:Number(sessionSelect.value),scheduled_for:scheduledFor});document.getElementById('rescheduleForm').hidden=true;document.getElementById('rescheduleForm').style.display='none';if(typeof loadBoard==='function')await loadBoard();if(panel.dataset.stage==='scheduled'){await loadStage2Detail();}else{close();}}catch(error){alert(error.message);}finally{button.disabled=false;button.textContent=demo.stage==='Follow-up / Decision'?'Reschedule':'Save New Schedule';}});
  async function loadInquiryDetail(){
    if(!demo.journeyId)return null;
    try{
      const response=await fetch(`${API}/ad_journey_detail?journey_id=${encodeURIComponent(demo.journeyId)}`,{headers:{Authorization:`Bearer ${journeyToken}`}});
      const data=await response.json().catch(()=>({}));
      if(!response.ok)throw new Error(data.message||data.error||'Unable to load journey details.');
      const journey=data.journey||{},inquiry=data.inquiry||{};
      renderConversationAiCost(journey);
      const stageKey=String(journey.current_stage||'inquiry').toLowerCase()==='inquiry_follow_up'?'inquiry-followup':'inquiry';
      panel.dataset.stage=stageKey;setActionDockStage(stageKey);
      demo.stage=stageKey==='inquiry-followup'?'Awaiting Reply':'Inquiry';
      demo.status=journey.current_status||'new';
      demo.next=journey.next_action_type||'none';
      setJourneyHeaderDetails(inquiry);
      document.getElementById('journeyStage').textContent=friendlyStage(journey.current_stage||'inquiry');
      document.getElementById('journeyStatus').textContent=friendlyStatus(journey.current_status||'new');
      document.getElementById('journeyNextAction').textContent=friendlyNext(journey.next_action_type||'none',journey.current_stage||'inquiry');
      document.getElementById('scheduleActionCard').hidden=false;
      const events=Array.isArray(data.ad_journey_events)?[...data.ad_journey_events]:[];
      events.sort((a,b)=>(Number(b.event_at)||Number(b.created_at)||0)-(Number(a.event_at)||Number(a.created_at)||0));
      renderRealTimeline(events);
      return data;
    }catch(error){return null;}
  }
  async function loadStage2Detail(render=true){if(!demo.journeyId)return null;try{const response=await fetch(`${API}/ad_journey_detail?journey_id=${encodeURIComponent(demo.journeyId)}`,{headers:{Authorization:`Bearer ${journeyToken}`}});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.message||data.error||'Unable to load journey details.');setJourneyHeaderDetails(data.inquiry||{});renderConversationAiCost(data.journey||{});rebuildStage2(data,render);document.getElementById('scheduleSavedNotice').hidden=panel.dataset.stage==='followup';setRescheduleDefaults();document.getElementById('rescheduleNote').value=stage2State?.note||'';if(demo.franchiseId)await loadSessions(demo.franchiseId,'rescheduleSession',stage2State?.sessionId||0);else document.getElementById('rescheduleSession').innerHTML='<option value="0">None</option>';return data;}catch(error){document.getElementById('handoffCard').hidden=true;return null;}}
  function renderStage4FollowUp(journey,events){
    const block=stage4FollowUpBlock,button=document.getElementById('stage4FollowUpSentButton'),headline=document.getElementById('stage4FollowUpHeadline'),explanation=document.getElementById('stage4FollowUpExplanation'),finalStep=document.getElementById('stage4FinalFollowUp'),finalHeadline=document.getElementById('stage4FinalFollowUpHeadline'),finalExplanation=document.getElementById('stage4FinalFollowUpExplanation'),feedback=document.getElementById('stage4FollowUpFeedback');
    block.hidden=false;button.hidden=true;button.dataset.followUpNumber='';finalStep.hidden=true;feedback.textContent='';
    if(journey.is_closed||journey.is_dormant){headline.textContent='Follow-up unavailable';explanation.textContent='This journey is closed or Dormant. Reactivate it before confirming another follow-up.';return;}
    if(['no_show','cancelled','not_interested'].includes(journey.current_status)){headline.textContent='Manual follow-up';explanation.textContent='This outcome is not in the managed follow-up cycle. Use Update Parent Status to manage the next action.';return;}
    const managed=events.filter(event=>event.event_type==='follow_up_completed'&&event.event_data?.stage4_cycle==='managed');
    const firstEvent=managed.find(event=>Number(event.event_data?.follow_up_number)===1),finalEvent=managed.find(event=>Number(event.event_data?.follow_up_number)===2);
    const due=Number(journey.next_action_at)||0,waiting=journey.current_status==='awaiting_parent_reply';
    let number=0;
    if(!firstEvent&&!finalEvent){
      headline.textContent='First Stage 4 follow-up';
      explanation.textContent='Send the first follow-up through Messenger, record it in Conversation, then confirm it here. If already sent, confirm the existing message. This starts the 72-hour wait.';number=1;
    }else{
      const firstAt=Number(firstEvent?.event_at)||Number(firstEvent?.created_at)||0;
      headline.textContent='First Stage 4 follow-up · Sent'+(firstAt?' '+formatDateTime(firstAt):'');
      explanation.textContent='Confirmed sent. This step is complete.';
      finalStep.hidden=false;
      if(finalEvent){
        const finalAt=Number(finalEvent.event_at)||Number(finalEvent.created_at)||0;
        finalHeadline.textContent='Final follow-up · Sent'+(finalAt?' '+formatDateTime(finalAt):'');
        finalExplanation.textContent=waiting&&journey.next_action_type==='none'?(due?'No parent response: moves to Dormant after '+formatDateTime(due)+'.':'Waiting 36 hours for a parent response before Dormant.'):'Follow-up completed. The countdown is stopped because the parent replied or their status changed.';
      }else if(waiting&&journey.next_action_type==='follow_up_parent'){
        finalHeadline.textContent='Final follow-up';
        if(due&&due>Date.now())finalExplanation.textContent='Due '+formatDateTime(due)+'. Waiting for a parent reply; no follow-up needed yet.';
        else{finalExplanation.textContent='Due now. Send the final follow-up through Messenger, record it in Conversation, then confirm it here. The 36-hour wait begins after confirmation.';number=2;}
      }else{
        finalHeadline.textContent='Final follow-up · Paused';
        finalExplanation.textContent='The parent replied or their status changed. Continue the conversation; no automatic follow-up is due.';
      }
    }
    button.hidden=!number;button.disabled=!number;button.dataset.followUpNumber=String(number||'');
    if(number)button.textContent=number===1?'Confirm First Follow-up Sent':'Confirm Final Follow-up Sent';
  }
  async function loadFollowUpDetail(){const data=await loadStage2Detail(false);if(!stage2State||!data)return;const journey=data.journey||{};const status=journey.current_status||'';const cancelled=status==='cancelled';const noShow=status==='no_show';document.getElementById('handoffCard').hidden=false;document.getElementById('journeyStage').textContent='Parent Follow-up';document.getElementById('journeyStatus').textContent=cancelled?'Appointment Cancelled':noShow?'No Show':status==='follow_up_due'?'Follow-up Due':friendlyStatus(status||'follow_up_due');document.getElementById('journeyNextAction').textContent=status==='parent_deciding'&&journey.next_action_type==='none'?'Waiting for Parent Decision':journey.next_action_type==='follow_up_parent'?'Follow Up With Parent':friendlyNext(journey.next_action_type,'followup');document.getElementById('handoffKicker').textContent=cancelled?'Cancelled Appointment':noShow?'No Show':'Parent Follow-up';document.getElementById('handoffTitle').textContent=cancelled?'Appointment Cancelled':noShow?'Parent Did Not Attend':'Follow Up With Parent';document.getElementById('scheduledWhen').textContent=status==='parent_deciding'&&journey.next_action_type==='none'?'Waiting for Parent Decision':Number(journey.next_action_at)?`Follow-up scheduled · ${formatDateTime(journey.next_action_at)}`:`Previous appointment · ${formatDateTime(stage2State.scheduledFor)}`;document.getElementById('handoffStatus').hidden=true;document.getElementById('handoffDetailsLabel').textContent=`${stage2State.typeLabel} Details`;document.getElementById('handoffDetailsToggle').hidden=false;document.getElementById('handoffDetailsToggle').setAttribute('aria-expanded','false');document.getElementById('copyMessageBlock').hidden=true;document.getElementById('copyFranchiseMessage').hidden=true;document.getElementById('franchiseHandoffActions').hidden=true;document.getElementById('waitingBlock').hidden=true;document.getElementById('stage2UpdateBlock').hidden=false;document.getElementById('appointmentActionLabel').textContent='What happens next?';document.getElementById('rescheduleAppointment').hidden=true;document.getElementById('cancelAppointment').hidden=true;document.getElementById('cancelAppointmentForm').hidden=true;document.getElementById('cancelAppointmentForm').style.display='none';document.getElementById('rescheduleForm').hidden=true;document.getElementById('rescheduleForm').style.display='none';document.getElementById('cancelReschedule').hidden=false;document.querySelector('#rescheduleForm button[type="submit"]').textContent='Reschedule';document.getElementById('notInterestedAction').hidden=false;setStage4DockDisabled(false);document.getElementById('stage4EnrolledButton').hidden=false;document.getElementById('stage4EnrolledButton').textContent=(Array.isArray(data.ad_journey_events)&&data.ad_journey_events.some(event=>event.event_type==='enrollment_reverted'))?'Re-Enroll':'Enrolled';document.getElementById('enrolledForm').hidden=true;document.getElementById('enrolledForm').style.display='none';document.getElementById('notInterestedForm').hidden=true;document.getElementById('notInterestedForm').style.display='none';const events=Array.isArray(data.ad_journey_events)?[...data.ad_journey_events]:[];events.sort((a,b)=>(Number(b.event_at)||Number(b.created_at)||0)-(Number(a.event_at)||Number(a.created_at)||0));renderStage4FollowUp(journey,events);updateStage4ManualDraft(journey);renderRealTimeline(events);}
  async function loadEnrollmentDetail(){if(!demo.journeyId)return;try{const response=await fetch(`${API}/ad_journey_detail?journey_id=${encodeURIComponent(demo.journeyId)}`,{headers:{Authorization:`Bearer ${journeyToken}`}});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.message||data.error||'Unable to load journey details.');const journey=data.journey||{};renderConversationAiCost(journey);const inquiry=data.inquiry||{};const events=Array.isArray(data.ad_journey_events)?[...data.ad_journey_events]:[];events.sort((a,b)=>(Number(b.event_at)||Number(b.created_at)||0)-(Number(a.event_at)||Number(a.created_at)||0));const enrollmentEvent=events.find(event=>event.event_type==='enrollment_reported');const appointment=events.find(event=>event.event_type==='rescheduled'||event.event_type==='trial_scheduled'||event.event_type==='visit_scheduled');const baseSchedule=events.find(event=>event.event_type==='trial_scheduled'||event.event_type==='visit_scheduled');const details={...(baseSchedule?.event_data&&typeof baseSchedule.event_data==='object'?baseSchedule.event_data:{}),...(appointment?.event_data&&typeof appointment.event_data==='object'?appointment.event_data:{})};const child=details.child_name||'';const parent=inquiry.facebook_name||demo.facebookName||'Parent';demo.facebookName=parent;demo.franchiseId=Number(journey.franchise_id)||demo.franchiseId;document.getElementById('journeyParentName').textContent=parent;document.getElementById('journeyLocation').textContent=demo.location;setJourneyHeaderDetails(inquiry,child);document.getElementById('journeyStage').textContent='Enrolled';document.getElementById('journeyStatus').textContent=journey.current_status==='enrollment_reported'?'Enrollment Reported':String(journey.current_status||'Enrollment').replace(/_/g,' ').replace(/\b\w/g,char=>char.toUpperCase());document.getElementById('journeyNextAction').textContent=journey.next_action_type==='process_enrollment'?'Process Enrollment':friendlyNext(journey.next_action_type,'enrollment');document.getElementById('scheduleActionCard').hidden=true;document.getElementById('handoffCard').hidden=true;document.getElementById('enrollmentActionCard').hidden=false;document.getElementById('enrollmentReportedWhen').textContent=enrollmentEvent?`Reported · ${formatDateTime(Number(enrollmentEvent.event_at)||Number(enrollmentEvent.created_at)||0)}`:'Enrollment reported';document.getElementById('enrollmentReportedWhere').textContent=demo.location;document.getElementById('enrollmentReportedNote').textContent=enrollmentEvent?.note||'No enrollment note.';renderRealTimeline(events);}catch(error){document.getElementById('enrollmentActionCard').hidden=true;}}
  /*   Xano owns the durable parent-confirmation status; sending is an admin action. */
  /*   Prepare the already-saved appointment confirmation in the normal reply workflow */
  function prepareParentConfirmationDraft(){
    if(panel.dataset.stage!=='scheduled'||!stage2State||replyEditor.value.trim())return;
    if(pendingConfirmationRef(Number(demo.journeyId),stage2State.scheduledFor))return;
    const x=stage2State,d=new Date(x.scheduledFor);
    if(!Number.isFinite(d.getTime()))return;
    const rows=['👩 Parent: '+x.parent,'👧 Child: '+x.child,'🎂 Age: '+x.age,'📅 Date: '+d.toLocaleDateString([],{month:'long',day:'numeric',year:'numeric'}),'🕘 Time: '+d.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})].join('\n');
    replyManualMode=true;replyQuestionId=0;replyTemplateId=0;replyMasterIntentId=0;replyQuickFormActive=true;replySavedSuggestion=null;
    replyQuickFormDrafts={taglish:'Hi po! ❤️ Thank you for sending your details.\n\nConfirmed na po ang '+x.typeLabel.toLowerCase()+' schedule ng little one ninyo! 🌷\n\n'+rows+'\n\nSee you po! 💕',english:'Hi! ❤️ Your little one’s '+x.typeLabel.toLowerCase()+' is confirmed! 🌷\n\n'+rows+'\n\nSee you soon! 💕'};
    replyLanguage.value='taglish';renderReplyLanguageButton();replyEditor.value=replyQuickFormDrafts.taglish;replyMatchLabel.textContent='Appointment confirmation · Review before sending';replyStatus.textContent='Review the appointment message before sending.';replyDrawer.open=true;showReplyMode();renderReplyOptions();updateReplyButton();
  }
  async function loadParentConfirmation(scheduledFor){
    const journeyId=Number(demo.journeyId),before=parentConfirmationState;
    try{
      const confirmed=await readConfirmationStatus(journeyId,scheduledFor);
      if(Number(demo.journeyId)!==journeyId||!stage2State||Number(stage2State.scheduledFor)!==Number(scheduledFor))return;
      parentConfirmationState=confirmed?true:(pendingConfirmationRef(journeyId,scheduledFor)?null:false);
      if(confirmed)clearConfirmationRef(journeyId);
    }catch(_){if(Number(demo.journeyId)!==journeyId)return;parentConfirmationState=null;}
    showParentConfirmationGate();
    if(before!==parentConfirmationState){conversationFingerprint='';if(conversationInquiryId){if(conversationLoading)conversationReloadQueued=true;else void loadMessengerConversation(conversationInquiryId,false);}}
  }
  function showParentConfirmationGate(){
    if(panel.dataset.stage!=='scheduled'||!stage2State)return;
    refreshFranchiseNextAction();
    const block=document.getElementById('parentConfirmationBlock'),sent=Boolean(stage2State.franchiseSent),cancelled=Boolean(stage2State.cancelled);
    const pending=parentConfirmationState!==true;
    const retry=pendingConfirmationRef(Number(demo.journeyId),stage2State.scheduledFor),shareButton=document.getElementById('shareParentConfirmation');
    block.hidden=cancelled||!pending||!retry;
    shareButton.hidden=!retry;
    shareButton.textContent='Retry Saving Confirmation Status';
    document.getElementById('parentConfirmationExplanation').textContent='The confirmation message was recorded, but its status was not verified. Retry only the status save. Do not send or record another copy.';
    document.getElementById('parentConfirmationMessage').textContent=parentConfirmationState===null?'Unable to verify confirmation status. Check Messenger before proceeding.':'';
    if(sent||cancelled){
      document.getElementById('franchiseHandoffActions').hidden=true;
      document.getElementById('markFranchiseSent').hidden=true;
      document.getElementById('stage2DockSend').hidden=true;
      document.getElementById('handoffDetailsToggle').hidden=true;
      document.getElementById('handoffKicker').textContent='Franchise Handoff';
      document.getElementById('handoffStatus').textContent=cancelled?'Cancelled':'Sent';
      document.getElementById('journeyNextAction').textContent=cancelled?'Reschedule or Update Parent Status':'Wait for Visit / Free Trial';
      return;
    }
    document.getElementById('franchiseHandoffActions').hidden=pending;
    document.getElementById('copyMessageBlock').hidden=pending;
    document.getElementById('stage2DockSend').hidden=pending;
    document.getElementById('handoffDetailsToggle').hidden=pending;
    document.getElementById('handoffKicker').textContent=pending?'Parent Confirmation':'Franchise Handoff';
    document.getElementById('handoffStatus').textContent=pending?'Parent confirmation needed':'Ready to send';
    document.getElementById('journeyNextAction').textContent=pending?'Review and Post Parent Confirmation':'Send Details to Franchise';
  }
  document.getElementById('shareParentConfirmation').addEventListener('click',async()=>{
    if(!stage2State)return;const x=stage2State,d=new Date(x.scheduledFor),journeyId=Number(demo.journeyId);
    const retry=pendingConfirmationRef(journeyId,x.scheduledFor);
    if(retry){
      const status=document.getElementById('parentConfirmationMessage'),button=document.getElementById('shareParentConfirmation');
      if(!lockOwned||lockPending||lockJourneyId!==journeyId){status.textContent='Take Control before retrying the status save.';return;}
      button.disabled=true;status.textContent='Checking the existing confirmation before retrying…';
      try{
        if(!await readConfirmationStatus(journeyId,x.scheduledFor))await saveConfirmationReference(journeyId,x.scheduledFor,retry.messageId);
        await loadParentConfirmation(x.scheduledFor);
        if(parentConfirmationState!==true)throw Error('Confirmation is still not verified.');
        status.textContent='';replyStatus.textContent='Previously recorded confirmation verified. No new message was created.';
        window.dispatchEvent(new Event('parent-confirmation-recorded'));
      }catch(error){status.textContent='Unable to save confirmation status. Do not record the message again. '+(error.message||'');}
      finally{button.disabled=false;}
      return;
    }
    prepareParentConfirmationDraft();replyEditor.focus();
  });
  function rebuildStage2(data,render=true){const journey=data.journey||{};const inquiry=data.inquiry||{};const events=Array.isArray(data.ad_journey_events)?[...data.ad_journey_events]:[];events.sort((a,b)=>(Number(b.event_at)||Number(b.created_at)||0)-(Number(a.event_at)||Number(a.created_at)||0));const appointment=events.find(event=>event.event_type==='rescheduled'||event.event_type==='trial_scheduled'||event.event_type==='visit_scheduled');const baseSchedule=events.find(event=>event.event_type==='trial_scheduled'||event.event_type==='visit_scheduled');if(!appointment||!baseSchedule){renderRealTimeline(events);return;}const appointmentTime=Number(appointment.event_at)||Number(appointment.created_at)||0;const notified=events.find(event=>event.event_type==='franchise_notified'&&(Number(event.event_at)||Number(event.created_at)||0)>=appointmentTime);const baseDetails=baseSchedule.event_data&&typeof baseSchedule.event_data==='object'?baseSchedule.event_data:{};const appointmentDetails=appointment.event_data&&typeof appointment.event_data==='object'?appointment.event_data:{};const details={...baseDetails,...appointmentDetails};const scheduleType=details.schedule_type||((baseSchedule.event_type==='visit_scheduled')?'visit':'trial');const typeLabel=scheduleType==='visit'?'Visit':'Free Trial';const scheduledFor=Number(appointment.scheduled_for)||Number(baseSchedule.scheduled_for)||Number(journey.next_action_at)||0;const parent=details.parent_name||inquiry.facebook_name||demo.facebookName||'—';const facebook=inquiry.facebook_name||demo.facebookName||'—';const child=details.child_name||'—';const age=formatAge(details.age_years??'',details.age_months??'');const session=details.session_name||'None';const notes=appointment.note||baseSchedule.note||'—';const cancelled=journey.current_status==='cancelled';demo.facebookName=facebook;demo.franchiseId=Number(journey.franchise_id)||demo.franchiseId;stage2State={appointmentEventId:Number(appointment.id)||0,scheduledFor,sessionId:Number(details.session_id)||0,sessionName:session,note:appointment.note||'',scheduleRecordedAt:appointmentTime,typeLabel,parent,facebook,child,age,notes,detailsMessage:buildFranchiseMessage({typeLabel,parent,facebook,child,age,session,scheduledFor,notes})};document.getElementById('handoffDetailsLabel').textContent=`${typeLabel} Details`;document.getElementById('franchiseMessage').textContent=stage2State.detailsMessage;setJourneyHeaderDetails(inquiry,child==='—'?'':child);if(!render)return;document.getElementById('journeyParentName').textContent=parent;document.getElementById('journeyLocation').textContent=demo.location;document.getElementById('journeyStage').textContent='Appointment Scheduled';const sent=!cancelled&&Boolean(notified);stage2State.franchiseSent=sent;stage2State.cancelled=cancelled;document.getElementById('journeyStatus').textContent=cancelled?'Appointment Cancelled':sent?'Details Sent to Franchise':'Ready to Send to Franchise';document.getElementById('journeyNextAction').textContent=cancelled?'Reschedule or Update Parent Status':sent?'Wait for Visit / Free Trial':'Send Details to Franchise';document.getElementById('scheduleActionCard').hidden=true;document.getElementById('handoffCard').hidden=false;document.getElementById('stage2UpdateBlock').hidden=false;refreshFranchiseNextAction();if(!cancelled)try{restoreNestHubDelivery(data,appointment,baseSchedule,details,scheduledFor)}catch(error){showNestHubDelivery('failed',error?.message||'Unable to verify NestHub notification.')}else nestHubDelivery.hidden=true;document.getElementById('handoffTitle').textContent=`${typeLabel} Scheduled`;document.getElementById('handoffStatus').textContent=cancelled?'Cancelled':sent?'Sent':'Ready to send';document.getElementById('scheduledWhen').textContent=formatDateTime(scheduledFor);document.getElementById('scheduleSavedHelp').textContent=sent?'The schedule is recorded and the franchise has been notified.':'The appointment is recorded. Next, send the confirmation to the parent, then send the details to the franchise.';document.getElementById('scheduledWhere').textContent=demo.location;document.getElementById('franchiseMessage').textContent=buildFranchiseMessage({typeLabel,parent,facebook,child,age,session,scheduledFor,notes});document.getElementById('handoffDetailsToggle').hidden=true;document.getElementById('handoffDetailsToggle').setAttribute('aria-expanded','true');document.getElementById('copyMessageBlock').hidden=false;document.getElementById('markFranchiseSent').hidden=cancelled||sent;document.getElementById('stage2DockSend').hidden=cancelled||sent;document.getElementById('stage2DockActions').style.gridTemplateColumns=sent&&!cancelled?'repeat(3,minmax(0,1fr))':'repeat(4,minmax(0,1fr))';document.getElementById('cancelAppointment').hidden=cancelled;const dueAt=Number(notified?.due_at)||0;document.getElementById('waitingBlock').hidden=cancelled||!sent;document.getElementById('expectedUpdateTime').textContent=dueAt?formatDateTime(dueAt):'—';document.getElementById('franchiseResultBlock').hidden=true;renderRealTimeline(events);conversationFingerprint='';if(conversationInquiryId&&!conversationLoading)loadMessengerConversation(conversationInquiryId,false);if(!cancelled){showParentConfirmationGate();loadParentConfirmation(scheduledFor);}else document.getElementById('parentConfirmationBlock').hidden=true;}
  function renderRealTimeline(events){const timeline=document.getElementById('journeyTimeline');timeline.innerHTML='';if(!events.length){timeline.innerHTML='<div class="timeline-item"><span class="timeline-dot"></span><div><strong>No journey history yet</strong></div></div>';return;}events.forEach(event=>{const item=document.createElement('div');item.className='timeline-item';const dot=document.createElement('span');dot.className='timeline-dot';const body=document.createElement('div');const title=document.createElement('strong');title.textContent=eventTitle(event);const detail=document.createElement('p');detail.textContent=eventDetail(event);const when=document.createElement('small');const admin=typeof window.adsJourneyEventActorName==='function'?window.adsJourneyEventActorName(event):(event._ad_user?.name||(Number(event.ad_user_id)>0?'Admin #'+event.ad_user_id:'System'));when.textContent=`${admin} · ${formatDateTime(Number(event.event_at)||Number(event.created_at)||0)}`;body.append(title,detail,when);item.append(dot,body);timeline.appendChild(item);});}
  function eventTitle(event){const map={inquiry_created:'Inquiry created',visit_scheduled:'Visit scheduled',trial_scheduled:'Free trial scheduled',franchise_notified:'Details sent to franchise',parent_confirmation_sent:'Parent Confirmation Sent',rescheduled:'Appointment rescheduled',cancelled:'Appointment cancelled',no_show:'No show',visit_completed:'Visit completed',trial_completed:'Free trial completed',follow_up_scheduled:'Follow-up scheduled',follow_up_completed:'Follow-up completed',parent_interested:'Parent interested',parent_not_interested:'Parent not interested',enrollment_reported:'Enrollment reported',enrollment_reverted:'Enrollment reverted',enrollment_processed:'Enrollment processed',journey_closed:'Journey closed',journey_dormant:'Journey dormant',journey_reactivated:'Journey reactivated',parent_message_sent:'Continuing Conversation'};return map[event.event_type]||String(event.event_type||'Journey activity').replace(/_/g,' ');}
  function eventDetail(event){const data=event.event_data&&typeof event.event_data==='object'?event.event_data:{};if(event.event_type==='parent_confirmation_sent'){const time=Number(event.scheduled_for)||0;return (time?'Appointment: '+formatDateTime(time)+(event.note?' · ':''):'')+(event.note||'');}if(event.event_type==='trial_scheduled'||event.event_type==='visit_scheduled'){const parts=[];if(event.scheduled_for)parts.push(formatDateTime(Number(event.scheduled_for)));if(data.session_name)parts.push(data.session_name);return parts.join(' · ')||event.note||'';}if(event.event_type==='rescheduled'){const parts=[];if(event.scheduled_for)parts.push(formatDateTime(Number(event.scheduled_for)));if(data.session_name)parts.push(data.session_name);if(event.note)parts.push(event.note);return parts.join(' · ');}if(event.event_type==='franchise_notified'&&event.due_at)return`Update expected ${formatDateTime(Number(event.due_at))}`;return event.note||'';}
  function buildFranchiseMessage({typeLabel,parent,facebook,child,age,session,scheduledFor,notes}){const date=new Date(Number(scheduledFor)||0);const dateText=scheduledFor?date.toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'}):'—';const timeText=scheduledFor?date.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'}):'—';const rows=[['Parent',parent],['Facebook',facebook],['Child',child],['Age',age],['Session',session],['Date',dateText],['Time',timeText],['Notes',notes||'—']];const width=Math.max(...rows.map(row=>row[0].length));return typeLabel.toUpperCase()+' — '+demo.location.toUpperCase()+'\n'+rows.map(row=>row[0].padEnd(width)+': '+row[1]).join('\n');}
  async function resolveFranchiseId(location){try{const response=await fetch(`${API}/ad_franchises`,{headers:{Authorization:`Bearer ${journeyToken}`}});if(!response.ok)return null;const data=await response.json();const rows=Array.isArray(data)?data:(data.items||data.records||data.franchise||data.franchises||[]);const match=rows.find(row=>(row.location||row.name||row.franchise_name||row.branch_name||'').trim()===location);return match?.id||null;}catch(error){return null;}}
  async function loadSessions(franchiseId,selectId='scheduleSession',selectedValue=0){const select=document.getElementById(selectId);if(!select)return;select.innerHTML='<option value="0">None</option>';try{const response=await fetch(`${API}/ad_get_sessions?franchise_id=${encodeURIComponent(franchiseId)}`,{headers:{Authorization:`Bearer ${journeyToken}`}});if(!response.ok)throw new Error('SESSION_LOAD_FAILED');const data=await response.json();const sessions=Array.isArray(data.sessions)?data.sessions:[];select.innerHTML='<option value="0">None</option>';sessions.filter(item=>item.is_active!==false&&typeof item.name==='string'&&item.name.trim()).forEach(item=>{const option=document.createElement('option');option.value=String(item.id);option.textContent=item.name.trim();option.dataset.start=item.start_time_slot||'';option.dataset.end=item.end_time_slot||'';select.appendChild(option);});select.value=String(selectedValue||0);if(select.value!==String(selectedValue||0))select.value='0';}catch(error){select.innerHTML='<option value="0">None</option>';}}
  function usageEvent(type,details){if(typeof window.trackUsageEvent==='function')window.trackUsageEvent(type,details);}
  function buildInitialTimeline(row){const detail=row.querySelector('p')?.textContent.trim()||'Inquiry created.';document.getElementById('journeyTimeline').innerHTML=`<div class="timeline-item"><span class="timeline-dot"></span><div><strong>Inquiry created</strong><p>${detail}</p><small>Journey history will load from ad_journey_event.</small></div></div>`;}
  function buildTimeSelectors(){buildTimeSelectSet('scheduleHour','scheduleMinute');setScheduleDefaults();}
  function buildRescheduleTimeSelectors(){buildTimeSelectSet('rescheduleHour','rescheduleMinute');}
  function buildFollowUpTimeSelectors(){buildTimeSelectSet('followUpHour','followUpMinute');setFollowUpDefaults();}
  function buildTimeSelectSet(hourId,minuteId){const hour=document.getElementById(hourId),minute=document.getElementById(minuteId);if(!hour||!minute||hour.options.length)return;for(let i=1;i<=12;i++){const option=document.createElement('option');option.value=String(i);option.textContent=String(i);hour.appendChild(option);}for(let i=0;i<60;i+=5){const option=document.createElement('option');option.value=String(i).padStart(2,'0');option.textContent=String(i).padStart(2,'0');minute.appendChild(option);}}
  function setScheduleDefaults(){const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);const localDate=new Date(tomorrow.getTime()-tomorrow.getTimezoneOffset()*60000).toISOString().slice(0,10);document.getElementById('scheduleDate').value=localDate;document.getElementById('scheduleHour').value='9';document.getElementById('scheduleMinute').value='00';document.getElementById('schedulePeriod').value='AM';document.getElementById('scheduleAgeYears').value='2';document.getElementById('scheduleAgeMonths').value='0';const session=document.getElementById('scheduleSession');if(session)session.value='0';}
  function setRescheduleDefaults(){const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);const localDate=new Date(tomorrow.getTime()-tomorrow.getTimezoneOffset()*60000).toISOString().slice(0,10);document.getElementById('rescheduleDate').value=localDate;document.getElementById('rescheduleHour').value='9';document.getElementById('rescheduleMinute').value='00';document.getElementById('reschedulePeriod').value='AM';}
  function setFollowUpDefaults(){const tomorrow=new Date();tomorrow.setDate(tomorrow.getDate()+1);const localDate=new Date(tomorrow.getTime()-tomorrow.getTimezoneOffset()*60000).toISOString().slice(0,10);const date=document.getElementById('followUpDate');if(date)date.value=localDate;document.querySelectorAll('[data-follow-up-days]').forEach(button=>button.classList.toggle('is-selected',button.dataset.followUpDays==='1'));const hour=document.getElementById('followUpHour');if(hour)hour.value='9';const minute=document.getElementById('followUpMinute');if(minute)minute.value='00';const period=document.getElementById('followUpPeriod');if(period)period.value='AM';}
  function getSelectedTime(){return getTimeFromSelects('scheduleHour','scheduleMinute','schedulePeriod');}
  function getRescheduleTime(){return getTimeFromSelects('rescheduleHour','rescheduleMinute','reschedulePeriod');}
  function getFollowUpTime(){return getTimeFromSelects('followUpHour','followUpMinute','followUpPeriod');}
  function getTimeFromSelects(hourId,minuteId,periodId){const hour=Number(document.getElementById(hourId).value),minute=document.getElementById(minuteId).value,period=document.getElementById(periodId).value;if(!hour||minute===''||!period)return'';let h=hour%12;if(period==='PM')h+=12;return`${String(h).padStart(2,'0')}:${minute}`;}
  function addTimeline(title,detail){let admin='Admin';try{const user=JSON.parse(localStorage.getItem('ads_journey_user')||'{}');admin=user.name||user.email||'Admin';}catch(error){}const item=document.createElement('div');item.className='timeline-item';const dot=document.createElement('span');dot.className='timeline-dot';const body=document.createElement('div');const strong=document.createElement('strong');strong.textContent=title;const p=document.createElement('p');p.textContent=detail;const small=document.createElement('small');small.textContent=`${admin} · ${formatDateTime(Date.now())}`;body.append(strong,p,small);item.append(dot,body);document.getElementById('journeyTimeline').prepend(item);}
  function formatAge(years,months){const parts=[];if(years!==''&&Number(years)>0)parts.push(`${Number(years)} ${Number(years)===1?'year':'years'}`);if(months!==''&&Number(months)>0)parts.push(`${Number(months)} ${Number(months)===1?'month':'months'}`);return parts.length?parts.join(' '):'—';}
  function formatDate(value){return new Date(`${value}T00:00:00`).toLocaleDateString([], {month:'short',day:'numeric',year:'numeric'});}
  function formatTime(value){const [h,m]=value.split(':');const d=new Date();d.setHours(Number(h),Number(m),0,0);return d.toLocaleTimeString([], {hour:'numeric',minute:'2-digit'});}
  function formatDateTime(value){const timestamp=Number(value)||0;if(!timestamp)return'—';const date=new Date(timestamp);return`${date.toLocaleDateString([],{month:'short',day:'numeric',year:'numeric'})} · ${date.toLocaleTimeString([],{hour:'numeric',minute:'2-digit'})}`;}
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',initJourneyPanel);else initJourneyPanel();


