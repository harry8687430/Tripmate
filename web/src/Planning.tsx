import {useEffect, useMemo, useState} from 'react';
import {AlertTriangle, BedDouble, CalendarDays, CheckCircle2, ChevronRight, ExternalLink, Lock, MapPin, Plus, RotateCcw, Search, Sparkles, Trash2, Zap} from 'lucide-react';
import './planning.css';

const api = async (path: string, options: RequestInit = {}) => {
  const r = await fetch('/api' + path, {credentials: 'include', headers: {'Content-Type': 'application/json', ...(options.headers || {})}, ...options});
  if (!r.ok) throw new Error(await r.text());
  return r.json();
};

const STAGES = ['candidates', 'voting', 'lodging', 'draft'] as const;
type Stage = typeof STAGES[number];
type Level = 'must' | 'want' | 'ok' | 'no';
type Candidate = {id: string; category: string; name: string; area: string; summary: string; source_url: string; origin: 'ai' | 'member'; verified: boolean; fits: string; conflicts: string; status: 'active' | 'removed'};
const LEVELS: Level[] = ['must', 'want', 'ok', 'no'];
const SCORE: Record<Level, number> = {must: 3, want: 2, ok: 1, no: -2};
const CATEGORIES = ['restaurant', 'attraction', 'activity', 'other'];

const text: any = {
  zh: {
    eyebrow: '靈感與規劃', title: '行程討論',
    desc: '先把想去的地方或連結丟進來，或讓 AI 推薦候選；大家評分、決定住宿後，直接轉入「確認行程」。',
    steps: {candidates: '靈感與候選', voting: '家人評分', lodging: '決定住宿', draft: '轉入確認行程'},
    cats: {restaurant: '餐廳', attraction: '景點', activity: '活動', other: '其他'},
    levels: {must: '必去', want: '想去', ok: '都可', no: '不想去'},
    search: 'AI 搜尋候選', searching: 'AI 搜尋中…', source: '來源', verified: '已查證', unverified: '待人工核對',
    fits: '適合', conflicts: '注意', remove: '移除', restore: '還原', removed: '已移除',
    addTitle: '自己新增一筆', name: '名稱', area: '區域或備註', url: '參考連結', optional: '選填', add: '新增', byMember: '成員新增',
    lockList: '鎖定清單，進入評分', toLodging: '進入住宿建議', toDraft: '進入最終轉入', ownerOnly: '只有旅程發起人可以進入下一步',
    progress: '我的進度', score: '合計', split: '分歧：有人必去、有人不想去', notRated: '尚未評分', sortScore: '依總分', sortMine: '我還沒評的優先',
    empty: '這個分類還沒有候選，可點右上角「AI 搜尋候選」或自己新增一筆。'
  },
  en: {
    eyebrow: 'PLAN & IDEAS', title: 'Plan & Ideas',
    desc: 'Collect ideas or ask AI for options, rate them together, pick lodging, and generate the confirmed itinerary.',
    steps: {candidates: 'Ideas & Options', voting: 'Rate', lodging: 'Lodging', draft: 'Send to Itinerary'},
    cats: {restaurant: 'Food', attraction: 'Sights', activity: 'Activities', other: 'Other'},
    levels: {must: 'Must', want: 'Want', ok: 'Either', no: 'Skip'},
    search: 'Search with AI', searching: 'Searching…', source: 'Source', verified: 'Verified', unverified: 'Needs check',
    fits: 'Fits', conflicts: 'Watch out', remove: 'Remove', restore: 'Restore', removed: 'Removed',
    addTitle: 'Add one yourself', name: 'Name', area: 'Area / note', url: 'Link', optional: 'optional', add: 'Add', byMember: 'Added by member',
    lockList: 'Lock list and start rating', toLodging: 'Continue to lodging', toDraft: 'Continue to final step', ownerOnly: 'Only the trip owner can advance',
    progress: 'My progress', score: 'Total', split: 'Split: someone must go, someone wants to skip', notRated: 'Not rated yet', sortScore: 'By total', sortMine: 'My unrated first',
    empty: 'No options in this category yet.'
  }
};

export default function Planning({trip, memberId, lang, refresh, flash}: any) {
  const p = text[lang] || text.zh;
  const members = trip.members || [];
  const isOwner = members.find((m: any) => m.id === memberId)?.role === 'owner';
  const stage: Stage = (trip.planning_state?.stage as Stage) || 'candidates';
  const [step, setStep] = useState<Stage>(stage);
  useEffect(() => {setStep(stage);}, [stage]);

  const candidates: Candidate[] = useMemo(() => {
    const dbCands: Candidate[] = (trip.candidates || []).map((c: any) => ({...c, verified: !!c.verified}));
    const existingNames = new Set(dbCands.map(c => c.name));
    const legacyIdeas: Candidate[] = (trip.ideas || [])
      .filter((i: any) => !existingNames.has(i.title))
      .map((i: any) => ({
        id: 'idea-' + i.id, category: 'other', name: i.title, area: i.notes || '', summary: '',
        source_url: i.url || '', origin: 'member' as const, verified: false, fits: '', conflicts: '', status: 'active' as const,
      }));
    return [...dbCands, ...legacyIdeas];
  }, [trip.candidates, trip.ideas]);

  const votesMap = useMemo(() => {
    const map: Record<string, Record<string, Level>> = {};
    for (const v of trip.candidate_votes || []) {
      map[v.candidate_id] = map[v.candidate_id] || {};
      map[v.candidate_id][v.member_id] = v.level as Level;
    }
    return map;
  }, [trip.candidate_votes]);

  const advance = async (next: Stage) => {
    await api(`/trips/${trip.trip.id}/planning/stage`, {method: 'PUT', body: JSON.stringify({stage: next})});
    await refresh();
    setStep(next);
  };

  const reached = STAGES.indexOf(stage);
  return <>
    <div className="page-header"><div><div className="eyebrow">{p.eyebrow}</div><h1>{p.title}</h1><p>{p.desc}</p></div></div>
    <div className="plan-steps">{STAGES.map((s, i) => <button key={s} disabled={i > reached} className={(step === s ? 'active ' : '') + (i < reached ? 'done' : '')} onClick={() => setStep(s)}><b>{i < reached ? <CheckCircle2 size={15} /> : i + 1}</b>{p.steps[s]}{i > reached && <Lock size={13} />}</button>)}</div>
    {step === 'candidates' && <CandidateStep p={p} trip={trip} refresh={refresh} candidates={candidates} isOwner={isOwner} locked={reached > 0} flash={flash} next={() => advance('voting')} />}
    {step === 'voting' && <VotingStep p={p} trip={trip} refresh={refresh} candidates={candidates.filter(c => c.status === 'active')} members={members} memberId={memberId} votes={votesMap} isOwner={isOwner} locked={reached > 1} next={() => advance('lodging')} />}
    {step === 'lodging' && <LodgingStep p={p} trip={trip} refresh={refresh} flash={flash} isOwner={isOwner} locked={reached > 2} next={() => advance('draft')} />}
    {step === 'draft' && <DraftStep trip={trip} candidates={candidates.filter(c => c.status === 'active')} votes={votesMap} refresh={refresh} flash={flash} isOwner={isOwner} onResetStage={() => advance('candidates')} />}
  </>;
}

function NextButton({p, isOwner, label, onClick}: any) {
  return <div className="plan-next">{isOwner ? <button className="primary" onClick={onClick}>{label}<ChevronRight size={17} /></button> : <span className="muted">{p.ownerOnly}</span>}</div>;
}

function CandidateStep({p, trip, refresh, candidates, isOwner, locked, flash, next}: any) {
  const [cat, setCat] = useState('restaurant');
  const [name, setName] = useState('');
  const [area, setArea] = useState('');
  const [summary, setSummary] = useState('');
  const [url, setUrl] = useState('');
  const [aiBusy, setAiBusy] = useState(false);
  const [urlBusy, setUrlBusy] = useState(false);

  const inCat = candidates.filter((c: Candidate) => c.category === cat);
  const active = inCat.filter((c: Candidate) => c.status === 'active');
  const removed = inCat.filter((c: Candidate) => c.status === 'removed');

  const setStatus = async (id: string, status: 'active' | 'removed') => {
    if (id.startsWith('idea-')) return;
    await api(`/trips/${trip.trip.id}/planning/candidates/${id}`, {method: 'PATCH', body: JSON.stringify({status})});
    await refresh();
  };

  const fetchUrlPreview = async () => {
    if (!url.trim()) return;
    setUrlBusy(true);
    try {
      const r = await api(`/trips/${trip.trip.id}/planning/fetch-url`, {method: 'POST', body: JSON.stringify({url: url.trim()})});
      if (r.name && !name.trim()) setName(r.name);
      if (r.area && !area.trim()) setArea(r.area);
      if (r.summary) setSummary(r.summary);
      flash('已從網址讀取重點摘要');
    } catch {
      flash('無法讀取該網址（請確認為公開 http/https 網頁）');
    } finally {
      setUrlBusy(false);
    }
  };

  const add = async () => {
    const n = name.trim();
    if (!n) return;
    await api(`/trips/${trip.trip.id}/planning/candidates`, {method: 'POST', body: JSON.stringify({category: cat, name: n, area: area.trim(), summary: summary.trim(), source_url: url.trim()})});
    setName(''); setArea(''); setSummary(''); setUrl('');
    await refresh();
    flash('已加入候選清單');
  };

  const aiSearch = async () => {
    setAiBusy(true);
    try {
      const r = await api(`/trips/${trip.trip.id}/planning/ai-candidates`, {method: 'POST'});
      await refresh();
      flash(r.provider === 'fallback' ? '已加入預設推薦候選' : `AI 已推薦 ${r.count} 個候選`);
    } catch {
      flash('AI 搜尋失敗，請稍後再試');
    } finally {
      setAiBusy(false);
    }
  };

  return <>
    <div className="plan-toolbar">
      <div className="questionnaire-tabs">{CATEGORIES.map(c => <button key={c} type="button" className={cat === c ? 'active' : ''} onClick={() => setCat(c)}>{p.cats[c]}<small>{candidates.filter((x: Candidate) => x.category === c && x.status === 'active').length}</small></button>)}</div>
      {!locked && <button className="secondary" disabled={aiBusy} onClick={aiSearch}><Sparkles size={16} />{aiBusy ? p.searching : p.search}</button>}
    </div>
    <section className="plan-list">
      {active.length ? active.map((c: Candidate) => <article className="plan-card" key={c.id}>
        <div className="plan-card-head"><h3>{c.name}</h3>{c.verified ? <span className="badge ok"><CheckCircle2 size={13} />{p.verified}</span> : <span className="badge warn"><Search size={13} />{p.unverified}</span>}</div>
        <div className="plan-meta">{c.area && <span><MapPin size={13} />{c.area}</span>}{c.source_url && <a href={c.source_url} target="_blank" rel="noreferrer"><ExternalLink size={13} />{p.source}</a>}{c.origin === 'member' && <span>{p.byMember}</span>}</div>
        {c.summary && <p>{c.summary}</p>}
        {c.fits && <p className="plan-fits">{p.fits}：{c.fits}</p>}
        {c.conflicts && <p className="plan-conflict"><AlertTriangle size={13} />{c.conflicts}</p>}
        {!locked && !c.id.startsWith('idea-') && <button className="text-btn" onClick={() => setStatus(c.id, 'removed')}><Trash2 size={14} />{p.remove}</button>}
      </article>) : <div className="empty"><p>{p.empty}</p></div>}
      {removed.length > 0 && <details className="plan-removed"><summary>{p.removed}（{removed.length}）</summary>{removed.map((c: Candidate) => <div key={c.id}><span>{c.name}</span>{!locked && <button className="text-btn" onClick={() => setStatus(c.id, 'active')}><RotateCcw size={14} />{p.restore}</button>}</div>)}</details>}
    </section>
    {!locked && <section className="panel plan-add"><h3>{p.addTitle}（{p.cats[cat]}）</h3><div className="plan-add-row"><input value={url} onChange={e => setUrl(e.target.value)} placeholder={`貼上部落格或餐廳連結（${p.optional}）`} /><button type="button" className="secondary" disabled={urlBusy || !url.trim()} onClick={fetchUrlPreview}><Search size={15} />{urlBusy ? '讀取中…' : '讀取網址摘要'}</button></div><div className="plan-add-row" style={{marginTop: 8}}><input value={name} onChange={e => setName(e.target.value)} placeholder={p.name} /><input value={area} onChange={e => setArea(e.target.value)} placeholder={`${p.area}（${p.optional}）`} /><input value={summary} onChange={e => setSummary(e.target.value)} placeholder="重點摘要（可自動讀取或自行補充）" /><button className="primary" onClick={add}><Plus size={16} />{p.add}</button></div></section>}
    {!locked && <NextButton p={p} isOwner={isOwner} label={p.lockList} onClick={next} />}
  </>;
}

function VotingStep({p, trip, refresh, candidates, members, memberId, votes, isOwner, locked, next}: any) {
  const [sort, setSort] = useState('score');
  const stats = useMemo(() => Object.fromEntries(candidates.map((c: Candidate) => {
    const v: Record<string, Level> = votes[c.id] || {};
    const counts: any = {must: 0, want: 0, ok: 0, no: 0};
    Object.values(v).forEach(l => counts[l]++);
    const score = Object.values(v).reduce((s, l) => s + SCORE[l], 0);
    return [c.id, {counts, score, split: counts.must > 0 && counts.no > 0, missing: members.filter((m: any) => !v[m.id]).map((m: any) => m.name)}];
  })), [candidates, votes, members]);

  const mine = candidates.filter((c: Candidate) => votes[c.id]?.[memberId]).length;
  const rows = [...candidates].sort((a: Candidate, b: Candidate) => sort === 'mine' ? (votes[a.id]?.[memberId] ? 1 : 0) - (votes[b.id]?.[memberId] ? 1 : 0) || stats[b.id].score - stats[a.id].score : stats[b.id].score - stats[a.id].score);

  const vote = async (id: string, level: Level) => {
    await api(`/trips/${trip.trip.id}/planning/votes`, {method: 'PUT', body: JSON.stringify({candidate_id: id, member_id: memberId, level})});
    await refresh();
  };

  return <>
    <div className="plan-toolbar"><strong>{p.progress} {mine}/{candidates.length}</strong><select value={sort} onChange={e => setSort(e.target.value)}><option value="score">{p.sortScore}</option><option value="mine">{p.sortMine}</option></select></div>
    <section className="plan-list">{rows.map((c: Candidate) => {
      const s = stats[c.id];
      const my = votes[c.id]?.[memberId];
      return <article className="plan-card" key={c.id}>
        <div className="plan-card-head"><h3>{c.name}</h3><span className="plan-cat">{p.cats[c.category]}</span></div>
        <div className="vote-row">{LEVELS.map(l => <button key={l} disabled={locked} className={`vote-btn ${l}${my === l ? ' selected' : ''}`} onClick={() => vote(c.id, l)}>{p.levels[l]}</button>)}</div>
        <div className="plan-meta"><span>{p.score} {s.score}</span>{LEVELS.map(l => <span key={l}>{p.levels[l]} {s.counts[l]}</span>)}</div>
        {s.split && <p className="plan-conflict"><Zap size={13} />{p.split}</p>}
        {s.missing.length > 0 && <p className="muted small">{p.notRated}：{s.missing.join('、')}</p>}
      </article>;
    })}</section>
    {!locked && <NextButton p={p} isOwner={isOwner} label={p.toLodging} onClick={next} />}
  </>;
}

function LodgingStep({p, trip, refresh, flash, isOwner, locked, next}: any) {
  const [area, setArea] = useState(trip.planning_state?.lodging_area || '');
  const [note, setNote] = useState(trip.planning_state?.lodging_note || '');
  const [busy, setBusy] = useState(false);

  const askAi = async () => {
    setBusy(true);
    try {
      const r = await api(`/trips/${trip.trip.id}/planning/ai-lodging`, {method: 'POST'});
      setArea(r.lodging_area || '');
      setNote(r.lodging_note || '');
      await refresh();
      flash('AI 已提供住宿區域建議');
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    await api(`/trips/${trip.trip.id}/planning/stage`, {method: 'PUT', body: JSON.stringify({lodging_area: area, lodging_note: note})});
    await refresh();
    flash('住宿決定已儲存');
  };

  return <>
    <section className="panel">
      <div className="panel-title"><div><span className="section-kicker">STEP 3</span><h2>決定住宿區域與基地</h2></div><BedDouble size={20} /></div>
      <p className="form-help">可先請 AI 根據高分景點與家人住宿限制（如少換飯店、靠近車站）提供建議，確認後記錄在這裡。</p>
      <div className="sticky-actions" style={{marginBottom: 12}}>
        <button type="button" className="secondary" disabled={busy || locked} onClick={askAi}><Sparkles size={15} />{busy ? '分析中…' : '請 AI 建議住宿區域'}</button>
      </div>
      <label>決定住宿區域／飯店名稱<input value={area} disabled={locked} onChange={e => setArea(e.target.value)} placeholder="例如：廣島站南口周邊飯店（連住 4 晚）" /></label>
      <label>住宿說明與理由<textarea rows={4} value={note} disabled={locked} onChange={e => setNote(e.target.value)} placeholder="例如：離新幹線與路面電車近，長輩免搬行李" /></label>
      {!locked && <div className="modal-actions"><button type="button" className="primary" onClick={save}>儲存住宿決定</button></div>}
    </section>
    {!locked && <NextButton p={p} isOwner={isOwner} label={p.toDraft} onClick={next} />}
  </>;
}

function DraftStep({trip, candidates, votes, refresh, flash, isOwner, onResetStage}: any) {
  const [busy, setBusy] = useState(false);
  const top = [...candidates].sort((a, b) => {
    const score = (id: string) => Object.values(votes[id] || {}).reduce((s: number, l: any) => s + (SCORE[l as Level] || 0), 0);
    return score(b.id) - score(a.id);
  }).slice(0, 6);

  const convert = async () => {
    if (trip.days?.length > 0 && !window.confirm('目前「確認行程」已有資料，要由 AI 依最新共識重新產生時間軸嗎？')) return;
    setBusy(true);
    try {
      const r = await api(`/trips/${trip.trip.id}/planning/to-itinerary`, {method: 'POST'});
      await refresh();
      flash(`已產生 ${r.count} 天時間軸，請至左側「確認行程」檢視與拖曳微調`);
    } finally {
      setBusy(false);
    }
  };

  return <section className="panel">
    <div className="panel-title"><div><span className="section-kicker">STEP 4</span><h2>依共識轉入「確認行程」時間軸</h2></div><CalendarDays size={20} /></div>
    <p className="form-help">住宿基地：{trip.planning_state?.lodging_area || '尚未指定'} · 高分候選：{top.map(c => c.name).join('、') || '無'}</p>
    <div className="sticky-actions" style={{marginTop: 12}}>
      <button type="button" className="primary" disabled={busy} onClick={convert}><Sparkles size={16} />{busy ? '正在轉入時間軸…' : '依共識與住宿產生時間軸'}</button>
      {isOwner && <button type="button" className="secondary" onClick={onResetStage}><RotateCcw size={15} />重開候選清單</button>}
    </div>
  </section>;
}
