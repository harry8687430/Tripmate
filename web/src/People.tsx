import {useState} from 'react';
import {Check, ChevronDown, ChevronUp, HeartHandshake, Plus, Save, Users} from 'lucide-react';

const api=async(path:string,options:RequestInit={})=>{const r=await fetch('/api'+path,{headers:{'Content-Type':'application/json',...(options.headers||{})},...options});if(!r.ok)throw new Error(await r.text());return r.json()};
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

export default function People({trip,t,memberId,refresh,flash}:any){
  const profileRows=trip.constraints?.filter((x:any)=>x.scope==='profile'&&x.member_id===memberId)||[];
  const tripRows=trip.constraints?.filter((x:any)=>x.scope==='trip'&&x.member_id===memberId)||[];
  const readMeta=(rows:any[])=>{try{return JSON.parse(rows.find((x:any)=>x.category==='metadata')?.notes||'{}')}catch{return{}}};
  const pm=readMeta(profileRows),tm=readMeta(tripRows);
  const initial=(rows:any[])=>rows.reduce((o:any,r:any)=>{if(r.category!=='metadata')o[r.item_key]=r.severity;return o},{});
  const customFrom=(rows:any[])=>rows.reduce((o:any,r:any)=>{if(r.source==='custom'){(o[r.category]||(o[r.category]=[])).push(r.label)}return o},{});
  const [profileValues,setProfileValues]=useState(initial(profileRows));
  const [tripValues,setTripValues]=useState(initial(tripRows));
  const [profileCustom,setProfileCustom]=useState(customFrom(profileRows));
  const [tripCustom,setTripCustom]=useState(customFrom(tripRows));
  const [pMin,setPMin]=useState(pm.walking_min??3000);
  const [pMax,setPMax]=useState(pm.walking_max??12000);
  const [pOcc,setPOcc]=useState(pm.walking_occasional_max??20000);
  const [tMin,setTMin]=useState(tm.walking_min??pMin);
  const [tMax,setTMax]=useState(tm.walking_max??pMax);
  const [tOcc,setTOcc]=useState(tm.walking_occasional_max??pOcc);
  const [budgetMin,setBudgetMin]=useState(tm.budget_min??'');
  const [budgetMax,setBudgetMax]=useState(tm.budget_max??'');
  const owner=trip.members.find((m:any)=>m.id===memberId)?.role==='owner';
  const [startDate,setStartDate]=useState(trip.trip.start_date||tm.start_date||'');
  const [endDate,setEndDate]=useState(trip.trip.end_date||tm.end_date||'');
  const [unavailable,setUnavailable]=useState<string[]>(tm.unavailable_dates||[]);
  const [maybe,setMaybe]=useState<string[]>(tm.maybe_dates||[]);
  const tabKey=`questionnaire-tab:${memberId}`;
  const [tab,setTab]=useState(()=>localStorage.getItem(tabKey)==='profile'?'profile':'trip');
  const openTab=(value:string)=>{setTab(value);localStorage.setItem(tabKey,value)};
  const setDateState=(day:string,state:string)=>{
    setUnavailable(old=>state==='unavailable'?[...old.filter(x=>x!==day),day]:old.filter(x=>x!==day));
    setMaybe(old=>state==='maybe'?[...old.filter(x=>x!==day),day]:old.filter(x=>x!==day));
  };
  const rows=(values:any,custom:any)=>Object.entries(values).filter(([_,v])=>v!=='neutral').map(([key,v])=>{
    const [category,...rest]=key.split(':');
    const label=rest.join(':');
    return{category,item_key:key,label,severity:v,source:(custom[category]||[]).includes(label)?'custom':'preset',notes:''};
  });
  const save=async()=>{
    if(owner&&(startDate!==trip.trip.start_date||endDate!==trip.trip.end_date)){
      await api(`/trips/${trip.trip.id}/date-range`,{method:'PUT',body:JSON.stringify({member_id:memberId,start_date:startDate,end_date:endDate})});
    }
    const metadata=(profile:boolean)=>({walking_min:profile?pMin:tMin,walking_max:profile?pMax:tMax,walking_occasional_max:profile?pOcc:tOcc,budget_min:profile?null:Number(budgetMin)||null,budget_max:profile?null:Number(budgetMax)||null,start_date:profile?'':startDate,end_date:profile?'':endDate,unavailable_dates:profile?[]:unavailable,maybe_dates:profile?[]:maybe});
    await api(`/members/${memberId}/profile/constraints`,{method:'PUT',body:JSON.stringify({constraints:rows(profileValues,profileCustom),...metadata(true)})});
    await api(`/trips/${trip.trip.id}/members/${memberId}/constraints`,{method:'PUT',body:JSON.stringify({constraints:rows(tripValues,tripCustom),...metadata(false)})});
    await refresh();
    flash('問卷已儲存');
  };
  return <div className="questionnaire-wrap">
    <div className="page-header"><div><div className="eyebrow">問卷設定</div><h1>{t.people}</h1><p>每個分類點選的意思不同，請看分類標題旁的說明。兩個分頁會一起儲存。</p></div><button className="primary" onClick={save}><Save size={17}/>儲存問卷</button></div>
    <div className="questionnaire-tabs"><button type="button" className={tab==='trip'?'active':''} onClick={()=>openTab('trip')}><HeartHandshake size={16}/>本次旅程</button><button type="button" className={tab==='profile'?'active':''} onClick={()=>openTab('profile')}><Users size={16}/>個人通例</button></div>
    {tab==='profile'&&<section className="panel questionnaire-panel"><div className="panel-title"><div><span className="section-kicker">長期個人偏好</span><h2>所有旅程都適用的偏好</h2></div><ChevronDown size={19}/></div><div className="range-grid"><Slider label="舒適步行下限" value={pMin} setValue={setPMin}/><Slider label="舒適步行上限" value={pMax} setValue={setPMax}/><Slider label="偶爾可接受上限" value={pOcc} setValue={setPOcc} max={50000}/></div>{['diet','lodging','transport','activity'].map(c=><Group key={c} category={c} values={profileValues} setValues={setProfileValues} custom={profileCustom} setCustom={setProfileCustom}/>)}</section>}
    {tab==='trip'&&<section className="panel questionnaire-panel trip-questionnaire"><div className="panel-title"><div><span className="section-kicker">本次旅程優先設定</span><h2>本次旅遊問卷</h2></div><HeartHandshake size={20}/></div><p className="form-help">旅程日期範圍由發起人設定，建立後仍可調整。成員直接在日期行事曆點選狀態，不需要輸入日期文字。</p><div className="date-row"><label>旅程開始日<input type="date" value={startDate} onChange={e=>setStartDate(e.target.value)} disabled={!owner}/></label><label>旅程結束日<input type="date" value={endDate} onChange={e=>setEndDate(e.target.value)} disabled={!owner}/></label></div><DateCalendar start={startDate} end={endDate} unavailable={unavailable} maybe={maybe} setDateState={setDateState}/><div className="range-grid"><Slider label="本次舒適步行下限" value={tMin} setValue={setTMin}/><Slider label="本次舒適步行上限" value={tMax} setValue={setTMax}/><Slider label="本次偶爾可接受上限" value={tOcc} setValue={setTOcc} max={50000}/></div><div className="budget-box"><h3>本次旅程共同費用預算（每人）</h3><p>包含：機票、住宿、當地交通、餐費、行程與門票。不含：個人購物、紀念品、個人特殊需求。</p><div className="date-row"><label>最低預算<input type="number" value={budgetMin} onChange={e=>setBudgetMin(e.target.value)} placeholder="NT$"/></label><label>最高預算<input type="number" value={budgetMax} onChange={e=>setBudgetMax(e.target.value)} placeholder="NT$"/></label></div></div><Group category="diet" values={tripValues} setValues={setTripValues} custom={tripCustom} setCustom={setTripCustom}/><GoalGroup values={tripValues} setValues={setTripValues} custom={tripCustom} setCustom={setTripCustom}/>{['lodging','transport','activity'].map(c=><Group key={c} category={c} values={tripValues} setValues={setTripValues} custom={tripCustom} setCustom={setTripCustom}/>)}</section>}
    <div className="sticky-save-bar"><span>填寫完成後記得儲存（兩個分頁會一起保存）</span><button type="button" className="primary" onClick={save}><Save size={17}/>儲存問卷</button></div>
  </div>;
}
