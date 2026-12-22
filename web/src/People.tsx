import {useState} from 'react';
import {CalendarCheck2, Check, ChevronDown, ChevronUp, HeartHandshake, Link2, Plus, Save, Trash2, UserPlus, Users} from 'lucide-react';

const api=async(path:string,options:RequestInit={})=>{const r=await fetch('/api'+path,{credentials:'include',headers:{'Content-Type':'application/json',...(options.headers||{})},...options});if(!r.ok)throw new Error(await r.text());return r.json()};
const goals=['櫻花／自然','美食','歷史文化','購物','親子','動物／水族館','溫泉／放鬆','攝影','動漫／遊戲','夜生活','保留自由時間'];
const presets:any={
  diet:['海鮮','甲殼類','貝類','生食','牛肉','素食','蛋','牛奶／乳製品','花生','堅果','黃豆／豆類','小麥／麩質','魚類','芝麻','蕎麥','芥末','奇異果','豬肉','雞肉','酒精','香菜','芹菜','洋蔥／蒜','辛辣','魚腥味','發酵食品','納豆','內臟','肥肉','甜食','苦味蔬菜','純素','清真'],
  goal_primary:goals,
  goal_secondary:goals,
  lodging:['靠近車站','靠近景點','安靜環境','房間寬敞','家庭房／多人房','早餐方便','不想頻繁換住宿','住宿費用需要控制'],
  transport:['以大眾交通為主','搭計程車','租車自駕','少轉車','少走路'],
  activity:['早起行程','晚上活動','長時間排隊','高處／展望台','船程','登山或健行','行程排很滿']
};
const labels:any={diet:'飲食與食材',goal_primary:'主要旅遊目的',goal_secondary:'次要旅遊目的',lodging:'住宿偏好',transport:'交通偏好',activity:'活動與行程'};
const polarity:any={diet:'exclude',activity:'exclude'};
const stateText:any={diet:{neutral:'可以吃',avoid:'盡量不吃',unacceptable:'完全不能吃'},activity:{neutral:'可以',avoid:'盡量避免',unacceptable:'不能接受'},include:{neutral:'不在意',avoid:'希望有',unacceptable:'一定要'}};
const hints:any={diet:'點選你不想吃的：可以吃 → 盡量不吃 → 完全不能吃（過敏、宗教或絕對不吃）',activity:'點選你不想做的：可以 → 盡量避免 → 不能接受',include:'點選你想要的：不在意 → 希望有 → 一定要'};

function cycle(v:string){return v==='neutral'?'avoid':v==='avoid'?'unacceptable':'neutral'}

function parseLocalDate(s:string){
  const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if(!m)return null;
  return new Date(Number(m[1]),Number(m[2])-1,Number(m[3]));
}

function formatLocalDate(d:Date){
  const y=d.getFullYear();
  const m=String(d.getMonth()+1).padStart(2,'0');
  const day=String(d.getDate()).padStart(2,'0');
  return `${y}-${m}-${day}`;
}

function datesBetween(start:string,end:string){
  const current=parseLocalDate(start);
  const last=parseLocalDate(end);
  if(!current||!last)return[];
  const out:string[]=[];
  while(current<=last&&out.length<90){
    out.push(formatLocalDate(current));
    current.setDate(current.getDate()+1);
  }
  return out;
}

const DEFAULT_VISIBLE_COUNT=6;

function Group({category,values,setValues,custom,setCustom}:any){
  const[draft,setDraft]=useState('');
  const[expanded,setExpanded]=useState(false);
  const key=(label:string)=>`${category}:${label}`;
  const add=()=>{
    const value=draft.trim();
    if(!value)return;
    setCustom({...custom,[category]:[...(custom[category]||[]),value]});
    setValues({...values,[key(value)]:'avoid'});
    setDraft('');
  };
  const baseList:string[]=presets[category]||[];
  const customList:string[]=custom[category]||[];
  const hiddenCount=Math.max(0,baseList.length-DEFAULT_VISIBLE_COUNT);
  const visibleBase=expanded?baseList:baseList.filter((label,idx)=>idx<DEFAULT_VISIBLE_COUNT||(values[key(label)]&&values[key(label)]!=='neutral'));
  const list=[...visibleBase,...customList];
  const direction=polarity[category]||'include';
  const words=stateText[category]||stateText.include;
  return <div className="constraint-group">
    <div className="constraint-group-title"><h3>{labels[category]}</h3><span>{hints[category]||hints.include}</span></div>
    <div className="constraint-grid">
      {list.map((label:string)=>{
        const k=key(label);
        const state=values[k]||'neutral';
        return <button type="button" key={label} className={`constraint-chip ${direction} ${state}`} onClick={()=>setValues({...values,[k]:cycle(state)})}><span>{label}</span><small>{words[state]}</small></button>;
      })}
    </div>
    {hiddenCount>0&&<button type="button" className="text-btn expand-btn" onClick={()=>setExpanded(!expanded)}>
      {expanded?<><ChevronUp size={14}/>收起進階條件</>:<><ChevronDown size={14}/>顯示更多進階條件（還有 {hiddenCount} 項）</>}
    </button>}
    <div className="custom-row"><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="其他需求，可新增多筆"/><button type="button" className="secondary" onClick={add}><Plus size={15}/>新增</button></div>
  </div>;
}

function GoalGroup({values,setValues,custom,setCustom}:any){
  const[draft,setDraft]=useState('');
  const[expandedPrimary,setExpandedPrimary]=useState(false);
  const[showSecondary,setShowSecondary]=useState(false);

  const primaryList:string[]=[...goals,...(custom.goal_primary||[])];
  const selectedPrimary=primaryList.find(g=>values[`goal_primary:${g}`]&&values[`goal_primary:${g}`]!=='neutral')||'';
  const visiblePrimary=expandedPrimary?primaryList:primaryList.filter((g,idx)=>idx<DEFAULT_VISIBLE_COUNT||g===selectedPrimary);
  const hiddenPrimary=Math.max(0,primaryList.length-DEFAULT_VISIBLE_COUNT);

  const selectPrimary=(label:string)=>{
    const next={...values};
    const already=next[`goal_primary:${label}`]&&next[`goal_primary:${label}`]!=='neutral';
    primaryList.forEach(g=>{next[`goal_primary:${g}`]='neutral'});
    if(!already){
      next[`goal_primary:${label}`]='unacceptable';
      next[`goal_secondary:${label}`]='neutral';
    }
    setValues(next);
  };

  const secondaryCandidates=[...goals.filter(g=>g!==selectedPrimary),...(custom.goal_secondary||[])];
  const activeSecondaryCount=secondaryCandidates.filter(g=>values[`goal_secondary:${g}`]&&values[`goal_secondary:${g}`]!=='neutral').length;

  const toggleSecondary=(label:string)=>{
    const k=`goal_secondary:${label}`;
    const cur=values[k]||'neutral';
    setValues({...values,[k]:cur==='neutral'?'avoid':'neutral'});
  };

  const addCustomSecondary=()=>{
    const value=draft.trim();
    if(!value)return;
    setCustom({...custom,goal_secondary:[...(custom.goal_secondary||[]),value]});
    setValues({...values,[`goal_secondary:${value}`]:'avoid'});
    setDraft('');
  };

  return <div className="constraint-group">
    <div className="constraint-group-title"><h3>主要旅遊目的（單選）</h3><span>點選這趟旅行最想達成的一個重點</span></div>
    <div className="constraint-grid">
      {visiblePrimary.map((label:string)=>{
        const active=selectedPrimary===label;
        return <button type="button" key={label} className={`constraint-chip include ${active?'unacceptable':'neutral'}`} onClick={()=>selectPrimary(label)}><span>{label}</span><small>{active?'主要目的':'點選設為主要'}</small></button>;
      })}
    </div>
    {hiddenPrimary>0&&<button type="button" className="text-btn expand-btn" onClick={()=>setExpandedPrimary(!expandedPrimary)}>
      {expandedPrimary?<><ChevronUp size={14}/>收起其他目的</>:<><ChevronDown size={14}/>顯示更多目的（還有 {hiddenPrimary} 項）</>}
    </button>}
    <div className="secondary-goal-box">
      <button type="button" className="text-btn expand-btn" onClick={()=>setShowSecondary(!showSecondary)}>
        {showSecondary?<><ChevronUp size={14}/>收起次要目的</>:<><ChevronDown size={14}/>順便想安排的次要目的{activeSecondaryCount>0?`（已選 ${activeSecondaryCount} 項）`:'（選填）'}</>}
      </button>
      {showSecondary&&<>
        <div className="constraint-grid">
          {secondaryCandidates.map((label:string)=>{
            const active=values[`goal_secondary:${label}`]&&values[`goal_secondary:${label}`]!=='neutral';
            return <button type="button" key={label} className={`constraint-chip include ${active?'avoid':'neutral'}`} onClick={()=>toggleSecondary(label)}><span>{label}</span><small>{active?'希望有':'不在意'}</small></button>;
          })}
        </div>
        <div className="custom-row"><input value={draft} onChange={e=>setDraft(e.target.value)} placeholder="其他次要目的，可新增多筆"/><button type="button" className="secondary" onClick={addCustomSecondary}><Plus size={15}/>新增</button></div>
      </>}
    </div>
  </div>;
}

function Slider({label,value,setValue,max=40000}:any){return <label className="range-field">{label}<strong>{value.toLocaleString()} 步</strong><input type="range" min="0" max={max} step="500" value={value} onChange={e=>setValue(Number(e.target.value))}/><span className="range-hints"><span>0</span><span>{max.toLocaleString()}+</span></span></label>}

function DateCalendar({start,end,unavailable,maybe,setDateState}:any){const days=datesBetween(start,end);return <div className="date-calendar"><div className="calendar-legend"><span><i className="legend-dot available"/>可配合</span><span><i className="legend-dot maybe"/>可能無法</span><span><i className="legend-dot unavailable"/>完全無法</span></div><div className="calendar-grid">{days.map(day=>{const state=unavailable.includes(day)?'unavailable':maybe.includes(day)?'maybe':'available';const next=state==='available'?'maybe':state==='maybe'?'unavailable':'available';return <button type="button" key={day} className={`calendar-day ${state}`} onClick={()=>setDateState(day,next)}>{day.slice(5).replace('-','/')}<small>{state==='available'?'可配合':state==='maybe'?'可能無法':'無法配合'}</small></button>})}</div>{!days.length&&<p className="form-help">發起人設定旅程日期範圍後，這裡會出現可點選的行事曆。</p>}</div>}

export function readConstraintMeta(rows:any[]){try{return JSON.parse(rows.find((x:any)=>x.category==='metadata')?.notes||'{}')}catch{return{}}}
export function initialConstraintValues(rows:any[]){return rows.reduce((o:any,r:any)=>{if(r.category!=='metadata')o[r.item_key]=r.severity;return o},{})}
export function customConstraintValues(rows:any[]){return rows.reduce((o:any,r:any)=>{if(r.source==='custom'){(o[r.category]||(o[r.category]=[])).push(r.label)}return o},{})}
export function buildConstraintRows(values:any,custom:any){
  return Object.entries(values).filter(([_,v])=>v!=='neutral').map(([key,v])=>{
    const [category,...rest]=key.split(':');
    const label=rest.join(':');
    return{category,item_key:key,label,severity:v,source:(custom[category]||[]).includes(label)?'custom':'preset',notes:''};
  });
}

export function PersonalProfileFields({values,setValues,custom,setCustom,wMin,setWMin,wMax,setWMax,wOcc,setWOcc}:any){
  return <>
    <div className="range-grid">
      <Slider label="舒適步行下限" value={wMin} setValue={setWMin}/>
      <Slider label="舒適步行上限" value={wMax} setValue={setWMax}/>
      <Slider label="偶爾可接受上限" value={wOcc} setValue={setWOcc} max={50000}/>
    </div>
    {['diet','lodging','transport','activity'].map(c=><Group key={c} category={c} values={values} setValues={setValues} custom={custom} setCustom={setCustom}/>)}
  </>;
}

export default function People({trip,t,memberId,refresh,flash}:any){
  const profileRows=trip.constraints?.filter((x:any)=>x.scope==='profile'&&x.member_id===memberId)||[];
  const tripRows=trip.constraints?.filter((x:any)=>x.scope==='trip'&&x.member_id===memberId)||[];
  const pm=readConstraintMeta(profileRows),tm=readConstraintMeta(tripRows);
  const seedRows=tripRows.length?tripRows:profileRows;
  const [tripValues,setTripValues]=useState(initialConstraintValues(seedRows));
  const [tripCustom,setTripCustom]=useState(customConstraintValues(seedRows));
  const [tMin,setTMin]=useState(tm.walking_min??pm.walking_min??3000);
  const [tMax,setTMax]=useState(tm.walking_max??pm.walking_max??12000);
  const [tOcc,setTOcc]=useState(tm.walking_occasional_max??pm.walking_occasional_max??20000);
  const [budgetMin,setBudgetMin]=useState(tm.budget_min??'');
  const [budgetMax,setBudgetMax]=useState(tm.budget_max??'');
  const [preferredDays,setPreferredDays]=useState(tm.preferred_days??'');
  const [syncToProfile,setSyncToProfile]=useState(false);
  const owner=trip.members.find((m:any)=>m.id===memberId)?.role==='owner';
  const [startDate,setStartDate]=useState(trip.trip.start_date||tm.start_date||'');
  const [endDate,setEndDate]=useState(trip.trip.end_date||tm.end_date||'');
  const [unavailable,setUnavailable]=useState<string[]>(tm.unavailable_dates||[]);
  const [maybe,setMaybe]=useState<string[]>(tm.maybe_dates||[]);
  const [tab,setTab]=useState<'mine'|'companions'>('mine');
  const [depName,setDepName]=useState('');
  const [depRelation,setDepRelation]=useState('小孩／長輩（代管）');
  const [linkTarget,setLinkTarget]=useState('');
  const [linkRelation,setLinkRelation]=useState('必須同行');
  const [stayNote,setStayNote]=useState('');
  const dateConfirmed=trip.trip.date_status==='confirmed';
  const analysis=trip.date_analysis||{days:[],best_dates:[],max_available_count:0,completely_unavailable:[],effective_unavailable:{}};
  const myMember=trip.members.find((m:any)=>m.id===memberId);
  const links=trip.companion_links||[];
  const setDateState=(day:string,state:string)=>{
    setUnavailable(old=>state==='unavailable'?[...old.filter(x=>x!==day),day]:old.filter(x=>x!==day));
    setMaybe(old=>state==='maybe'?[...old.filter(x=>x!==day),day]:old.filter(x=>x!==day));
  };
  const confirmDateRange=async(nextStatus:'confirmed'|'pending')=>{
    if(nextStatus==='confirmed'&&(!startDate||!endDate)){flash('請先選擇旅程起始日與結束日');return;}
    await api(`/trips/${trip.trip.id}/date-range`,{method:'PUT',body:JSON.stringify({member_id:memberId,start_date:startDate,end_date:endDate,date_status:nextStatus})});
    await refresh();
    flash(nextStatus==='confirmed'?'已確定出遊時間':'已切換為日期討論中');
  };
  const addDependent=async()=>{
    if(!depName.trim())return;
    await api(`/trips/${trip.trip.id}/companions`,{method:'POST',body:JSON.stringify({mode:'dependent',name:depName.trim(),relation:depRelation})});
    setDepName('');
    await refresh();
    flash('已新增代管同行旅伴');
  };
  const linkCompanion=async()=>{
    if(!linkTarget)return;
    await api(`/trips/${trip.trip.id}/companions`,{method:'POST',body:JSON.stringify({mode:'link',target_member_id:linkTarget,relation:linkRelation})});
    setLinkTarget('');
    await refresh();
    flash('已綁定必須同行旅伴');
  };
  const unlinkCompanion=async(linkId:string)=>{
    await api(`/trips/${trip.trip.id}/companions/${linkId}`,{method:'DELETE'});
    await refresh();
    flash('已解除同行綁定');
  };
  const submitStayRequest=async(action:'request_stay'|'leave'|'rejoin')=>{
    await api(`/trips/${trip.trip.id}/members/${memberId}/stay-request`,{method:'POST',body:JSON.stringify({action,note:stayNote})});
    await refresh();
    flash(action==='request_stay'?'已送出續留群組申請，等待發起人同意':action==='leave'?'已標記不參加此趟旅程':'已恢復參與狀態');
  };
  const decideStay=async(targetMemberId:string,approve:boolean)=>{
    await api(`/trips/${trip.trip.id}/members/${targetMemberId}/stay-decision`,{method:'POST',body:JSON.stringify({approve})});
    await refresh();
    flash(approve?'已同意該成員續留群組':'已標記該成員不續留');
  };
  const save=async(sync=syncToProfile)=>{
    if(owner&&(startDate!==trip.trip.start_date||endDate!==trip.trip.end_date)){
      await api(`/trips/${trip.trip.id}/date-range`,{method:'PUT',body:JSON.stringify({member_id:memberId,start_date:startDate,end_date:endDate})});
    }
    const payload={
      constraints:buildConstraintRows(tripValues,tripCustom),
      walking_min:tMin,walking_max:tMax,walking_occasional_max:tOcc,
      budget_min:Number(budgetMin)||null,budget_max:Number(budgetMax)||null,
      preferred_days:Number(preferredDays)||null,
      start_date:startDate,end_date:endDate,
      unavailable_dates:unavailable,maybe_dates:maybe,
      sync_to_user_profile:sync,
    };
    await api(`/trips/${trip.trip.id}/members/${memberId}/constraints`,{method:'PUT',body:JSON.stringify(payload)});
    await refresh();
    flash(sync?'已儲存並同步至你的個人通例':'已儲存（僅套用於本趟旅程）');
  };
  const memberSummary=(m:any)=>{
    const mTrip=trip.constraints?.filter((x:any)=>x.scope==='trip'&&x.member_id===m.id)||[];
    const mProf=trip.constraints?.filter((x:any)=>x.scope==='profile'&&x.member_id===m.id)||[];
    const active=mTrip.length?mTrip:mProf;
    const meta=readConstraintMeta(active);
    const items=active.filter((x:any)=>x.category!=='metadata'&&x.severity!=='neutral');
    const hard=items.filter((x:any)=>x.severity==='unacceptable');
    const soft=items.filter((x:any)=>x.severity==='avoid');
    return {meta,hard,soft,hasTrip:mTrip.length>0};
  };
  return <div className="questionnaire-wrap">
    <div className="page-header"><div><div className="eyebrow">旅程偏好與共識</div><h1>{t.people}</h1><p>已自動帶入你的個人通例；這裡的調整預設僅限本趟旅程，也可選擇同步更新個人通例。</p></div><button className="primary" onClick={()=>save(syncToProfile)}><Save size={17}/>儲存偏好</button></div>
    <div className="questionnaire-tabs">
      <button type="button" className={tab==='mine'?'active':''} onClick={()=>setTab('mine')}><HeartHandshake size={16}/>我的本趟偏好</button>
      <button type="button" className={tab==='companions'?'active':''} onClick={()=>setTab('companions')}><Users size={16}/>旅伴偏好總覽（{trip.members.length} 人）</button>
    </div>
    {tab==='mine'&&<section className="panel questionnaire-panel trip-questionnaire">
      <div className="panel-title"><div><span className="section-kicker">出遊時間與行事曆</span><h2>{dateConfirmed?'已確定出遊時間':'協調出遊時間'}</h2></div><CalendarCheck2 size={20}/></div>
      {dateConfirmed?<div className="date-confirmed-banner">
        <div>
          <strong>已確定時間：{trip.trip.start_date} → {trip.trip.end_date}</strong>
          <small>日期已定案，不需逐日填寫行事曆；若你完全無法配合這段時間，可在下方選擇是否申請續留群組。</small>
        </div>
        {owner&&<button type="button" className="secondary" onClick={()=>confirmDateRange('pending')}>改回日期討論</button>}
      </div>:<p className="form-help">若家人已在線下或一開始就決定好日期，發起人可直接選好起始日與結束日並按「已確定時間」；若尚未確定，請大家點選下方行事曆找出最多人可同行的日子。</p>}
      <div className="date-row">
        <label>旅程開始日<input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)} disabled={!owner}/></label>
        <label>旅程結束日<input type="date" value={endDate} onChange={e=>setEndDate(e.target.value)} disabled={!owner}/></label>
        <label>本趟偏好旅遊天數（天）<input type="number" min="1" max="60" value={preferredDays} onChange={e=>setPreferredDays(e.target.value)} placeholder="例如：5"/></label>
      </div>
      {owner&&<div className="confirm-date-row">
        <button type="button" className="primary" onClick={()=>confirmDateRange('confirmed')}><CalendarCheck2 size={16}/>已確定時間（使用此起始日與結束日）</button>
      </div>}
      {!dateConfirmed&&<>
        <DateCalendar start={startDate} end={endDate} unavailable={unavailable} maybe={maybe} setDateState={setDateState}/>
        {analysis.best_dates?.length>0&&<div className="best-dates-box">
          <strong>最大多人可同行時間（最多 {analysis.max_available_count} 人可參加）：</strong>
          <span>{analysis.best_dates.map((d:string)=>d.slice(5).replace('-','/')).join('、')}</span>
        </div>}
      </>}
      <div className="stay-box">
        <div className="stay-row">
          <div>
            <strong>時間完全無法配合嗎？</strong>
            <small>目前狀態：{myMember?.participation_status==='stay_requested'?'已申請續留群組（等待發起人同意）':myMember?.participation_status==='declined'?'已標記不參加':'正常參與中'}</small>
          </div>
          <div className="sticky-actions">
            {myMember?.participation_status==='active'&&<>
              <button type="button" className="secondary" onClick={()=>submitStayRequest('request_stay')}>時間無法，但想申請續留群組</button>
              <button type="button" className="secondary" onClick={()=>submitStayRequest('leave')}>無法參加，退出本趟</button>
            </>}
            {myMember?.participation_status!=='active'&&<button type="button" className="secondary" onClick={()=>submitStayRequest('rejoin')}>恢復正常參與</button>}
          </div>
        </div>
        {myMember?.participation_status==='active'&&<input value={stayNote} onChange={e=>setStayNote(e.target.value)} placeholder="選填：想繼續留在群組的原因（例如想看大家照片或等下次）"/>}
      </div>

      <div className="companion-binding-box">
        <div className="panel-title"><div><span className="section-kicker">同進退設定</span><h3>必須同行／代管旅伴</h3></div><Link2 size={18}/></div>
        <p className="form-help">帶小孩、長輩（無帳號代管），或情侶／好友綁定同進退：只要主要照顧者或任一方無法參加，綁定的旅伴也會一併標記無法參加。</p>
        <div className="companion-forms">
          <div className="companion-mini-form">
            <strong>新增代管旅伴（無帳號）</strong>
            <div className="custom-row">
              <input value={depName} onChange={e=>setDepName(e.target.value)} placeholder="旅伴稱呼（如：奶奶、弟弟）"/>
              <input value={depRelation} onChange={e=>setDepRelation(e.target.value)} placeholder="關係（如：長輩、小孩）"/>
              <button type="button" className="secondary" onClick={addDependent}><UserPlus size={15}/>新增代管</button>
            </div>
          </div>
          {trip.members.filter((m:any)=>m.id!==memberId&&!m.managed_by_member_id).length>0&&<div className="companion-mini-form">
            <strong>綁定現有旅伴（必須同行）</strong>
            <div className="custom-row">
              <select value={linkTarget} onChange={e=>setLinkTarget(e.target.value)}>
                <option value="">選擇要綁定的旅伴…</option>
                {trip.members.filter((m:any)=>m.id!==memberId&&!m.managed_by_member_id).map((m:any)=><option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              <input value={linkRelation} onChange={e=>setLinkRelation(e.target.value)} placeholder="關係（如：情侶、好友）"/>
              <button type="button" className="secondary" onClick={linkCompanion}><Link2 size={15}/>綁定同行</button>
            </div>
          </div>}
        </div>
        {links.length>0&&<div className="linked-list">
          {links.map((lk:any)=>{
            const a=trip.members.find((m:any)=>m.id===lk.member_a_id);
            const b=trip.members.find((m:any)=>m.id===lk.member_b_id);
            return <div className="linked-chip" key={lk.id}>
              <span>{a?.name||'?'} ⇄ {b?.name||'?'}（{lk.relation}）</span>
              {(owner||lk.member_a_id===memberId||lk.member_b_id===memberId||lk.created_by===memberId)&&<button type="button" className="icon-btn" title="解除綁定" onClick={()=>unlinkCompanion(lk.id)}><Trash2 size={14}/></button>}
            </div>;
          })}
        </div>}
      </div>

      <div className="range-grid"><Slider label="本次舒適步行下限" value={tMin} setValue={setTMin}/><Slider label="本次舒適步行上限" value={tMax} setValue={setTMax}/><Slider label="本次偶爾可接受上限" value={tOcc} setValue={setTOcc} max={50000}/></div>
      <div className="budget-box"><h3>本次旅程共同費用預算（每人）</h3><p>包含：機票、住宿、當地交通、餐費、行程與門票。不含：個人購物、紀念品、個人特殊需求。</p><div className="date-row"><label>最低預算<input type="number" value={budgetMin} onChange={e=>setBudgetMin(e.target.value)} placeholder="NT$"/></label><label>最高預算<input type="number" value={budgetMax} onChange={e=>setBudgetMax(e.target.value)} placeholder="NT$"/></label></div></div>
      <Group category="diet" values={tripValues} setValues={setTripValues} custom={tripCustom} setCustom={setTripCustom}/>
      <GoalGroup values={tripValues} setValues={setTripValues} custom={tripCustom} setCustom={setTripCustom}/>
      {['lodging','transport','activity'].map(c=><Group key={c} category={c} values={tripValues} setValues={setTripValues} custom={tripCustom} setCustom={setTripCustom}/>)}
    </section>}
    {tab==='companions'&&<section className="panel questionnaire-panel">
      <div className="panel-title"><div><span className="section-kicker">FAMILY PREFERENCES</span><h2>自己與旅伴的偏好總覽</h2></div><Users size={20}/></div>
      <div className="companions-grid">
        {trip.members.map((m:any)=>{const s=memberSummary(m); const effUnavail=analysis.effective_unavailable?.[m.id]||[]; return <article className="companion-card" key={m.id}>
          <div className="companion-head"><div className="avatar small">{m.name.slice(0,1)}</div><div><strong>{m.name}{m.id===memberId?'（我）':''}</strong><small>{m.role==='owner'?'發起人':m.managed_by_member_id?`代管旅伴（${m.relation_label||'照顧'}）`:'旅伴'} · {m.participation_status==='stay_requested'?'申請續留中':m.participation_status==='declined'?'不參加':s.hasTrip?'已設定本趟偏好':'沿用個人通例'}</small></div></div>
          {m.participation_status==='stay_requested'&&owner&&<div className="stay-approval">
            <small>申請續留群組{m.stay_note?`：「${m.stay_note}」`:''}</small>
            <div className="sticky-actions"><button type="button" className="primary" onClick={()=>decideStay(m.id,true)}>同意續留</button><button type="button" className="secondary" onClick={()=>decideStay(m.id,false)}>不續留</button></div>
          </div>}
          <div className="companion-meta">
            <span>步數：{(s.meta.walking_min??3000).toLocaleString()}–{(s.meta.walking_max??12000).toLocaleString()} 步</span>
            {s.meta.preferred_days&&<span>偏好天數：{s.meta.preferred_days} 天</span>}
            {(s.meta.budget_min||s.meta.budget_max)&&<span>預算：{s.meta.budget_min??'?'}–{s.meta.budget_max??'?'} {trip.trip.currency}</span>}
            {effUnavail.length>0&&<span>無法配合（含同行綁定）：{effUnavail.map((d:string)=>d.slice(5).replace('-','/')).join('、')}</span>}
          </div>
          {s.hard.length>0&&<div className="companion-tags"><small>硬限制：</small>{s.hard.map((x:any)=><span className="tag-pill hard" key={x.id}>{x.label}</span>)}</div>}
          {s.soft.length>0&&<div className="companion-tags"><small>軟條件：</small>{s.soft.map((x:any)=><span className="tag-pill soft" key={x.id}>{x.label}</span>)}</div>}
          {s.hard.length===0&&s.soft.length===0&&<p className="muted">尚未標註特別的飲食、住宿或活動限制。</p>}
        </article>})}
      </div>
    </section>}
    {tab==='mine'&&<div className="sticky-save-bar">
      <label className="sync-toggle"><input type="checkbox" checked={syncToProfile} onChange={e=>setSyncToProfile(e.target.checked)}/><span>同時將飲食／住宿／交通／步數調整同步到我的「個人通例」</span></label>
      <div className="sticky-actions"><button type="button" className="secondary" onClick={()=>save(false)}><Check size={16}/>僅限本趟</button><button type="button" className="primary" onClick={()=>save(true)}><Save size={17}/>儲存並同步通例</button></div>
    </div>}
  </div>;
}
