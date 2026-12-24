import {useEffect, useState} from 'react';
import {ArrowDown, ArrowUp, BedDouble, CalendarDays, Check, Clock, GripVertical, Lock, Navigation, Pencil, Plus, Sparkles, Trash2} from 'lucide-react';

const api = async (path: string, options: RequestInit = {}) => {
  const r = await fetch('/api' + path, {credentials: 'include', headers: {'Content-Type': 'application/json', ...(options.headers || {})}, ...options});
  if (!r.ok) throw new Error(await r.text());
  return r.json();
};

type Stop = {id: string; time: string; place: string; transport: string; duration: string; stay_duration: string; notes: string; is_booking_anchor?: boolean};

const TIMELINE_QUEUE_LINES = [
  '正在幫大家挑選不用一直換飯店的基地…',
  '正在對照 JR 與渡輪的接駁時刻…',
  '正在估算每個景點要留多久才不會太趕…',
  '正在把迷路與走錯月台的機率降到最低…',
  '正在保留下午茶、買伴手禮與放空時間…',
  '正在檢查晚上有沒有回不了飯店的路線…',
];

function emptyStop(): Stop {
  return {id: 's-' + Date.now() + '-' + Math.random().toString(36).slice(2, 6), time: '', place: '', transport: '', duration: '', stay_duration: '', notes: ''};
}

function formatStamp(iso?: string) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${m}/${day} ${hh}:${mm}`;
}

export default function Days({trip, t, refresh, flash}: any) {
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [date, setDate] = useState(trip.trip.start_date || '');
  const [title, setTitle] = useState('');
  const [startHotel, setStartHotel] = useState('');
  const [endHotel, setEndHotel] = useState('');
  const [retTransport, setRetTransport] = useState('');
  const [retDuration, setRetDuration] = useState('');
  const [stops, setStops] = useState<Stop[]>([emptyStop()]);
  const [aiBusy, setAiBusy] = useState(false);
  const [queueIdx, setQueueIdx] = useState(0);
  const [dragInfo, setDragInfo] = useState<{dayId: string; index: number} | null>(null);

  useEffect(() => {
    if (!aiBusy) { setQueueIdx(0); return; }
    const timer = setInterval(() => setQueueIdx(i => (i + 1) % TIMELINE_QUEUE_LINES.length), 1800);
    return () => clearInterval(timer);
  }, [aiBusy]);

  const openNew = () => {
    setEditingId(null);
    setDate(trip.trip.start_date || '');
    setTitle('');
    setStartHotel('');
    setEndHotel('');
    setRetTransport('');
    setRetDuration('');
    setStops([emptyStop()]);
    setShowForm(true);
  };

  const startEdit = (d: any) => {
    setEditingId(d.id);
    setDate(d.day_date || '');
    setTitle(d.title || '');
    setStartHotel(d.start_hotel || '');
    setEndHotel(d.end_hotel || '');
    setRetTransport(d.return_transport || '');
    setRetDuration(d.return_duration || '');
    setStops((d.items || []).length ? d.items : [emptyStop()]);
    setShowForm(true);
  };

  const saveForm = async () => {
    if (!date || !title.trim()) {
      flash('請填寫日期與當天標題');
      return;
    }
    const cleanStops = stops.filter(s => s.place.trim());
    const body = JSON.stringify({
      day_date: date,
      title: title.trim(),
      start_hotel: startHotel.trim(),
      end_hotel: endHotel.trim(),
      return_transport: retTransport.trim(),
      return_duration: retDuration.trim(),
      items: cleanStops,
    });
    if (editingId) {
      await api(`/trips/${trip.trip.id}/days/${editingId}`, {method: 'PUT', body});
      flash('時間軸已更新');
    } else {
      await api(`/trips/${trip.trip.id}/days`, {method: 'POST', body});
      flash('已新增行程日');
    }
    setShowForm(false);
    setEditingId(null);
    await refresh();
  };

  const removeDay = async (d: any) => {
    await api(`/trips/${trip.trip.id}/days/${d.id}`, {method: 'DELETE'});
    if (editingId === d.id) setShowForm(false);
    await refresh();
    flash('行程日已刪除');
  };

  const saveDayPut = async (d: any, nextItems: Stop[]) => {
    await api(`/trips/${trip.trip.id}/days/${d.id}`, {
      method: 'PUT',
      body: JSON.stringify({
        day_date: d.day_date,
        title: d.title,
        start_hotel: d.start_hotel || '',
        end_hotel: d.end_hotel || '',
        return_transport: d.return_transport || '',
        return_duration: d.return_duration || '',
        items: nextItems,
      }),
    });
  };

  const reorderStops = async (d: any, fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx || toIdx < 0 || toIdx >= (d.items || []).length) return;
    const next = [...d.items];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    await saveDayPut(d, next);
    await refresh();
    flash('已更新站點順序');
  };

  const moveStopAcrossDays = async (fromDayId: string, fromIdx: number, toDayId: string, toIdx?: number) => {
    if (fromDayId === toDayId) {
      const sameDay = trip.days.find((x: any) => x.id === fromDayId);
      if (sameDay && toIdx !== undefined) await reorderStops(sameDay, fromIdx, toIdx);
      return;
    }
    const fromDay = trip.days.find((x: any) => x.id === fromDayId);
    const toDay = trip.days.find((x: any) => x.id === toDayId);
    if (!fromDay || !toDay) return;
    const fromItems = [...(fromDay.items || [])];
    const [moved] = fromItems.splice(fromIdx, 1);
    if (!moved) return;
    const toItems = [...(toDay.items || [])];
    if (toIdx !== undefined && toIdx >= 0 && toIdx <= toItems.length) {
      toItems.splice(toIdx, 0, moved);
    } else {
      toItems.push(moved);
    }
    await saveDayPut(fromDay, fromItems);
    await saveDayPut(toDay, toItems);
    await refresh();
    flash(`已將「${moved.place}」移至 ${toDay.day_date}`);
  };

  const generateAiTimeline = async () => {
    if (trip.days?.length > 0 && !window.confirm('目前已有行程，重新由 AI 排定時間軸會覆蓋現有內容，確定要繼續嗎？')) {
      return;
    }
    setAiBusy(true);
    try {
      const r = await api(`/trips/${trip.trip.id}/days/ai-draft`, {method: 'POST'});
      await refresh();
      flash(r.provider === 'fallback' ? '已產生示範時間軸草案（可拖曳調整）' : '時間軸排定完成，準備出發！');
    } catch {
      flash('產生時間軸失敗，請稍後再試');
    } finally {
      setAiBusy(false);
    }
  };

  const updateStop = (idx: number, field: keyof Stop, val: string) => {
    setStops(prev => prev.map((s, i) => (i === idx ? {...s, [field]: val} : s)));
  };

  return (
    <>
      <div className="page-header">
        <div>
          <div className="eyebrow">每日時間軸與交通</div>
          <h1>{t.days}</h1>
          <p>由 AI 排出從飯店出發、站點交通與返回飯店的時間軸，再拖曳或微調順序（自動標註最後調整者）。</p>
        </div>
        <div className="sticky-actions">
          <button type="button" className="secondary" disabled={aiBusy} onClick={generateAiTimeline}>
            <Sparkles size={16} />{aiBusy ? '排程中…' : '請 AI 排定時間軸'}
          </button>
          <button type="button" className="primary" onClick={openNew}>
            <Plus size={16} />新增一天
          </button>
        </div>
      </div>

      {aiBusy && (
        <section className="panel ai-queue-box" style={{marginBottom: 16}}>
          <div className="ai-spinner-ring" />
          <strong>{TIMELINE_QUEUE_LINES[queueIdx]}</strong>
          <div className="ai-indeterminate-bar"><span /></div>
          <small className="muted">排程期間仍可自由切換分頁或查看其他資料</small>
        </section>
      )}

      {showForm && (
        <section className="panel day-editor-panel">
          <div className="modal-head">
            <div>
              <h2>{editingId ? '編輯時間軸' : '新增一天時間軸'}</h2>
              <p className="muted">設定出發飯店、每一站的交通方式與預估時間，以及返回／下一間飯店。</p>
            </div>
            <button type="button" className="icon-btn" onClick={() => setShowForm(false)}>✕</button>
          </div>
          <div className="date-row">
            <label>日期<input type="date" value={date} onChange={e => setDate(e.target.value)} /></label>
            <label>當天標題<input value={title} onChange={e => setTitle(e.target.value)} placeholder="例如：Day 2｜宮島嚴島神社慢遊" /></label>
          </div>
          <div className="date-row">
            <label>出發飯店<input value={startHotel} onChange={e => setStartHotel(e.target.value)} placeholder="例如：廣島站周邊飯店" /></label>
            <label>返回／下一間飯店<input value={endHotel} onChange={e => setEndHotel(e.target.value)} placeholder="例如：廣島站周邊飯店" /></label>
          </div>
          <div className="stops-editor">
            <div className="stops-editor-head">
              <strong>當日站點與交通</strong>
              <button type="button" className="secondary" onClick={() => setStops([...stops, emptyStop()])}><Plus size={14} />新增一站</button>
            </div>
            {stops.map((s, idx) => (
              <div className="stop-edit-row" key={s.id}>
                <input value={s.time} onChange={e => updateStop(idx, 'time', e.target.value)} placeholder="時間 09:30" style={{maxWidth: 100}} />
                <input value={s.place} onChange={e => updateStop(idx, 'place', e.target.value)} placeholder="景點／餐廳名稱" />
                <input value={s.stay_duration || ''} onChange={e => updateStop(idx, 'stay_duration', e.target.value)} placeholder="停留預估（約 90 分）" style={{maxWidth: 140}} />
                <input value={s.transport} onChange={e => updateStop(idx, 'transport', e.target.value)} placeholder="交通（如 JR＋渡輪）" />
                <input value={s.duration} onChange={e => updateStop(idx, 'duration', e.target.value)} placeholder="交通時間（約 45 分）" style={{maxWidth: 140}} />
                <input value={s.notes} onChange={e => updateStop(idx, 'notes', e.target.value)} placeholder="備註" />
                {stops.length > 1 && <button type="button" className="icon-btn" onClick={() => setStops(stops.filter((_, i) => i !== idx))}><Trash2 size={14} /></button>}
              </div>
            ))}
          </div>
          <div className="date-row" style={{marginTop: 10}}>
            <label>回程／前往下一間飯店交通<input value={retTransport} onChange={e => setRetTransport(e.target.value)} placeholder="例如：JR 返回廣島站" /></label>
            <label>回程預估時間<input value={retDuration} onChange={e => setRetDuration(e.target.value)} placeholder="例如：約 35 分鐘" /></label>
          </div>
          <div className="modal-actions">
            <button type="button" className="secondary" onClick={() => setShowForm(false)}>取消</button>
            <button type="button" className="primary" onClick={saveForm}><Check size={16} />{editingId ? '儲存修改' : '加入行程'}</button>
          </div>
        </section>
      )}

      <section className="timeline">
        {trip.days.length ? (
          trip.days.map((d: any) => (
            <article
              className="day-card timeline-day-card"
              key={d.id}
              onDragOver={e => e.preventDefault()}
              onDrop={e => {
                if (dragInfo && dragInfo.dayId !== d.id) {
                  e.stopPropagation();
                  moveStopAcrossDays(dragInfo.dayId, dragInfo.index, d.id);
                  setDragInfo(null);
                }
              }}
            >
              <div className="day-card-top">
                <div className="day-date-inline">
                  <strong>{d.day_date}</strong>
                  <h2>{d.title}</h2>
                </div>
                <div className="day-top-right">
                  {d.updated_by && (
                    <span className="editor-badge">
                      最後調整：{d.updated_by}{d.updated_at ? ` · ${formatStamp(d.updated_at)}` : ''}
                    </span>
                  )}
                  <div className="file-actions">
                    <button type="button" className="icon-btn" title="編輯這一天" onClick={() => startEdit(d)}><Pencil size={15} /></button>
                    <button type="button" className="icon-btn" title="刪除這一天" onClick={() => removeDay(d)}><Trash2 size={15} /></button>
                  </div>
                </div>
              </div>

              <div className="tl-track">
                {d.start_hotel && (
                  <div className="tl-hotel start">
                    <BedDouble size={15} />
                    <span>出發飯店：<strong>{d.start_hotel}</strong></span>
                  </div>
                )}

                {(d.items || []).map((stop: Stop, idx: number) => (
                  <div key={stop.id || idx} className="tl-node-wrap">
                    {(stop.transport || stop.duration) && (
                      <div className="tl-transit">
                        <Navigation size={13} />
                        <span>{stop.transport || '移動'}</span>
                        {stop.duration && <><Clock size={12} /><span>{stop.duration}</span></>}
                      </div>
                    )}
                    <div
                      className="tl-stop-card"
                      draggable
                      onDragStart={() => setDragInfo({dayId: d.id, index: idx})}
                      onDragOver={e => e.preventDefault()}
                      onDrop={e => {
                        e.stopPropagation();
                        if (dragInfo) {
                          moveStopAcrossDays(dragInfo.dayId, dragInfo.index, d.id, idx);
                        }
                        setDragInfo(null);
                      }}
                    >
                      <div className="tl-grip" title="可同日或跨日拖曳調整"><GripVertical size={15} /></div>
                      {stop.time && <span className="tl-time">{stop.time}</span>}
                      <div className="tl-stop-body">
                        <strong>
                          {stop.place}
                          {stop.is_booking_anchor && <span className="anchor-pill"><Lock size={11} /> 已下訂錨點</span>}
                          {stop.stay_duration && <span className="stay-pill">停留 {stop.stay_duration}</span>}
                        </strong>
                        {stop.notes && <small>{stop.notes}</small>}
                      </div>
                      <div className="tl-move-btns">
                        {trip.days.length > 1 && (
                          <select
                            className="move-day-select"
                            value=""
                            title="移至其他天"
                            onChange={e => {
                              if (e.target.value) moveStopAcrossDays(d.id, idx, e.target.value);
                            }}
                          >
                            <option value="">移至…</option>
                            {trip.days.filter((other: any) => other.id !== d.id).map((other: any) => (
                              <option key={other.id} value={other.id}>{other.day_date.slice(5)}</option>
                            ))}
                          </select>
                        )}
                        <button type="button" className="icon-btn" disabled={idx === 0} title="上移" onClick={() => reorderStops(d, idx, idx - 1)}><ArrowUp size={14} /></button>
                        <button type="button" className="icon-btn" disabled={idx === d.items.length - 1} title="下移" onClick={() => reorderStops(d, idx, idx + 1)}><ArrowDown size={14} /></button>
                      </div>
                    </div>
                  </div>
                ))}

                {(d.end_hotel || d.return_transport) && (
                  <>
                    {(d.return_transport || d.return_duration) && (
                      <div className="tl-transit">
                        <Navigation size={13} />
                        <span>{d.return_transport || '返回飯店'}</span>
                        {d.return_duration && <><Clock size={12} /><span>{d.return_duration}</span></>}
                      </div>
                    )}
                    {d.end_hotel && (
                      <div className="tl-hotel end">
                        <BedDouble size={15} />
                        <span>抵達／返回飯店：<strong>{d.end_hotel}</strong></span>
                      </div>
                    )}
                  </>
                )}
              </div>
            </article>
          ))
        ) : (
          <div className="empty large-empty">
            <CalendarDays size={28} />
            <p>目前還沒有行程時間軸。可直接點右上角「請 AI 排定時間軸」或手動「新增一天」。</p>
          </div>
        )}
      </section>
    </>
  );
}
