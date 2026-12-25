/* ---------- CALENDAR (Month Only & Extra Spacious) ---------- */
import { MON, MONL, TODAY, WD, addD, diffD, esc, fmtDate, iso, parse, sod } from '../core/utils.js';
import { ic } from '../core/icons.js';
import { D, S, allTasks, pColor, proj, taskColor, tasksOf } from '../core/store.js';
import { stIcon } from '../ui/helpers.js';
import { fxc } from '../shell/render.js';
import { applyView, viewOf } from '../shell/view-engine.js';

export function startOfWeek(d) {
  const x = sod(d);
  const ws = S.prefs.weekStart;
  const diff = (x.getDay() - ws + 7) % 7;
  return addD(x, -diff);
}

function isTaskDoneOn(t, ds) {
  if (t?.recur === 'Weekly' && ds) {
    return Array.isArray(t.doneDates) && t.doneDates.includes(ds);
  }
  return t?.status === 'done';
}

function renderCalItem(it, ds = '') {
  if (it.prjAnnounce) {
    const p = it.prjAnnounce;
    const daysLeft = diffD(parse(p.announce), TODAY);
    return `<div class="cal-agenda-card prj-agenda-card" style="--c:#8b5cf6" data-a="go" data-r="project" data-id="${p.id}" data-tab="overview" data-ctx="project" role="button" tabindex="0">
      <div class="cal-agenda-check" style="background:#8b5cf6;color:#fff;border-color:#8b5cf6;cursor:pointer;overflow:hidden" title="Pengumuman Lomba">
        ${ic('megaphone', 13)}
      </div>
      <div class="cal-agenda-info grow trunc">
        <div class="row" style="gap:8px;align-items:center;min-width:0">
          <span class="cal-agenda-title-text trunc" style="font-weight:600;font-size:14px">${esc(p.name)}</span>
          <span class="badge" style="font-size:10px;padding:1px 6px;background:#8b5cf6;color:#fff;font-weight:600;flex-shrink:0">PENGUMUMAN</span>
        </div>
        <div class="cal-agenda-meta">
          <span class="cal-meta-badge" style="background:rgba(139,92,246,0.15);color:#a78bfa">${ic('megaphone', 11)}<span>${fmtDate(p.announce)}</span></span>
          <span class="muted" style="font-size:11.5px">${daysLeft === 0 ? 'Hari ini!' : daysLeft > 0 ? `${daysLeft} hari lagi` : `${Math.abs(daysLeft)} hari lalu`}</span>
        </div>
      </div>
      <span class="ibtn ibtn-xs text-muted" style="color:var(--text-2)">${ic('arrow-up-right', 14)}</span>
    </div>`;
  }
  if (it.prj) {
    const p = it.prj;
    const daysLeft = diffD(parse(p.due), TODAY);
    const isOver = daysLeft < 0 && p.status !== 'complete';
    return `<div class="cal-agenda-card prj-agenda-card" style="--c:${pColor(p)}" data-a="go" data-r="project" data-id="${p.id}" data-tab="overview" data-ctx="project" role="button" tabindex="0">
      <div class="cal-agenda-check" style="background:var(--c);color:#fff;border-color:var(--c);cursor:pointer;overflow:hidden" title="Deadline Proyek">
        ${p.image ? `<img src="${p.image}" alt="" style="width:100%;height:100%;object-fit:cover;display:block" />` : ic('flag', 13)}
      </div>
      <div class="cal-agenda-info grow trunc">
        <div class="row" style="gap:8px;align-items:center;min-width:0">
          <span class="cal-agenda-title-text trunc" style="font-weight:600;font-size:14px">${esc(p.name)}</span>
          <span class="badge" style="font-size:10px;padding:1px 6px;background:var(--c);color:#fff;font-weight:600;flex-shrink:0">DEADLINE PROYEK</span>
        </div>
        <div class="cal-agenda-meta">
          <span class="cal-meta-badge ${isOver ? 'overdue' : ''}">${isOver ? ic('alert-circle', 11) : ic('calendar', 11)}<span>${isOver ? 'Terlewat ' : ''}${fmtDate(p.due)}</span></span>
          <span class="muted" style="font-size:11.5px">${daysLeft === 0 ? 'Hari ini!' : daysLeft > 0 ? `${daysLeft} hari lagi` : `${Math.abs(daysLeft)} hari lalu`}</span>
        </div>
      </div>
      <span class="ibtn ibtn-xs text-muted" style="color:var(--text-2)">${ic('arrow-up-right', 14)}</span>
    </div>`;
  }
  const t = it.t || it;
  if (!t || !t.id) return '';
  const p = proj(t.project);
  const occDate = ds || t.due || '';
  const isDone = isTaskDoneOn(t, occDate);
  const isOver = occDate && !isDone && diffD(parse(occDate), TODAY) < 0;
  const tCol = taskColor(t);
  const hasRange = t.start && t.due && t.start < t.due;
  const timeText = t.time ? `${esc(t.time)}${t.endTime ? '–' + esc(t.endTime) : ''}` : '';
  return `<div class="cal-agenda-card ${isDone ? 'done' : ''}" style="--c:${tCol}" data-a="openQuickTask" data-id="${t.id}" data-date="${occDate}" data-ctx="task" role="button" tabindex="0">
    <button class="cal-agenda-check ${isDone ? 'on' : ''}" data-a="toggleTaskDone" data-id="${t.id}" data-date="${occDate}" aria-label="Toggle task done">
      ${isDone ? ic('check', 12) : ''}
    </button>
    <div class="cal-agenda-info grow trunc">
      <div class="cal-agenda-title-text ${isDone ? 'done' : ''}">${esc(t.title)}</div>
      <div class="cal-agenda-meta">
        ${p?.image ? `<img src="${p.image}" alt="" style="width:14px;height:14px;border-radius:3px;object-fit:cover;flex-shrink:0" />` : `<span class="pdot" style="--c:${tCol}"></span>`}
        <span class="trunc ptag">${esc(p?.name || 'Pengingat Pribadi')}</span>
        ${hasRange
          ? `<span class="cal-meta-badge ${isOver ? 'overdue' : ''}">${ic('calendar-range', 11)} ${fmtDate(t.start)} – ${fmtDate(t.due)}</span>`
          : t.due ? `<span class="cal-meta-badge ${isOver ? 'overdue' : ''}">${isOver ? ic('alert-circle', 11) + ' ' : ''}${fmtDate(t.due)}</span>` : ''}
        ${timeText ? `<span class="cal-meta-badge">${ic('clock', 11)} ${timeText}</span>` : ''}
      </div>
    </div>
    <span class="ibtn ibtn-xs hide-m text-muted">${ic('chevron-right', 14)}</span>
  </div>`;
}

function taskCoversDate(t, ds) {
  if (t.recur === 'Weekly' && (t.due || t.start)) {
    const anchor = t.due || t.start;
    if (ds >= anchor && parse(ds).getDay() === parse(anchor).getDay()) return true;
  }
  if (t.start && t.due) {
    const s = t.start <= t.due ? t.start : t.due;
    const e = t.start <= t.due ? t.due : t.start;
    return ds >= s && ds <= e;
  }
  return t.due === ds || (!t.due && t.start === ds);
}

export function renderAgendaHtml(selectedDate, opt = {}, ts = null) {
  const curTasks = ts || (opt.project ? tasksOf(opt.project) : allTasks());
  const evs = opt.events ? D().events.filter(e => !opt.project || e.project === opt.project) : [];
  const projsWithDue = (D().projects || []).filter(p => !p.archived && p.due && (!opt.project || p.id === opt.project));
  const projsWithAnnounce = (D().projects || []).filter(p => !p.archived && p.announce && (!opt.project || p.id === opt.project));
  const selectedItems = [
    ...projsWithDue.filter(p => p.due === selectedDate).map(p => ({ prj: p })),
    ...projsWithAnnounce.filter(p => p.announce === selectedDate).map(p => ({ prjAnnounce: p })),
    ...evs.filter(e => e.date === selectedDate).map(e => ({ ev: e })),
    ...curTasks.filter(t => taskCoversDate(t, selectedDate)).sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99')).map(t => ({ t })),
  ];
  const isSelectedToday = diffD(parse(selectedDate), TODAY) === 0;

  return `<div class="cal-agenda-header">
    <div class="cal-agenda-title">
      <span class="cal-agenda-icon">${ic('calendar', 16)}</span>
      <span class="cal-agenda-date">${fmtDate(selectedDate, true)}${isSelectedToday ? ' · Hari Ini' : ''}</span>
      <span class="badge ${selectedItems.length ? 'badge-primary' : ''}">${selectedItems.length} agenda & tugas</span>
    </div>
    <button class="btn btn-sm btn-secondary" data-a="newTask" data-due="${selectedDate}" ${opt.project ? `data-project="${opt.project}"` : ''}>
      ${ic('plus', 13)}<span>Tambah</span>
    </button>
  </div>
  <div class="cal-agenda-list">
    ${selectedItems.length
      ? selectedItems.map(it => renderCalItem(it, selectedDate)).join('')
      : `<div class="cal-agenda-empty">Tidak ada deadline atau tugas pada tanggal ini. <button class="btn-link" data-a="newTask" data-due="${selectedDate}" ${opt.project ? `data-project="${opt.project}"` : ''}>+ Tambah tugas baru</button></div>`
    }
  </div>`;
}

export function syncCalCursor(animate = true) {
  const grid = document.querySelector('.cal-g');
  if (!grid) return;
  let cursor = grid.querySelector('.cal-excel-cursor');
  if (!cursor) {
    cursor = document.createElement('div');
    cursor.className = 'cal-excel-cursor';
    cursor.id = 'calExcelCursor';
    cursor.setAttribute('aria-hidden', 'true');
    cursor.innerHTML = '<span class="cal-cursor-handle"></span>';
    grid.prepend(cursor);
  }
  const selDay = grid.querySelector('.cday.selected') || grid.querySelector('.cday.today') || grid.querySelector('.cday');
  if (!selDay) {
    cursor.style.opacity = '0';
    return;
  }
  const x = selDay.offsetLeft;
  const y = selDay.offsetTop;
  const w = selDay.offsetWidth;
  const h = selDay.offsetHeight;

  if (!animate) {
    cursor.style.transition = 'none';
    cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    cursor.style.width = `${w}px`;
    cursor.style.height = `${h}px`;
    cursor.style.opacity = '1';
    void cursor.offsetHeight;
    cursor.style.transition = '';
  } else {
    cursor.style.transform = `translate3d(${x}px, ${y}px, 0)`;
    cursor.style.width = `${w}px`;
    cursor.style.height = `${h}px`;
    cursor.style.opacity = '1';
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('resize', () => syncCalCursor(false), { passive: true });
}

export function calendarHtml(ts, opt = {}) {
  const cur = parse(S.ui.calDate || iso(TODAY));
  const selectedDate = S.ui.calSelectedDate || iso(TODAY);
  const evs = opt.events ? D().events.filter(e => !opt.project || e.project === opt.project) : [];
  const projsWithDue = (D().projects || []).filter(p => !p.archived && p.due && (!opt.project || p.id === opt.project));
  const projsWithAnnounce = (D().projects || []).filter(p => !p.archived && p.announce && (!opt.project || p.id === opt.project));
  const itemsOn = ds => [
    ...projsWithDue.filter(p => p.due === ds).map(p => ({ prj: p })),
    ...projsWithAnnounce.filter(p => p.announce === ds).map(p => ({ prjAnnounce: p })),
    ...evs.filter(e => e.date === ds).map(e => ({ ev: e })),
    ...ts.filter(t => taskCoversDate(t, ds)).sort((a, b) => (a.time || '99:99').localeCompare(b.time || '99:99')).map(t => ({ t })),
  ];
  const wdn = Array.from({ length: 7 }, (_, i) => WD[(i + S.prefs.weekStart) % 7]);

  const chip = (it, ds) => {
    if (it.prjAnnounce) {
      const p = it.prjAnnounce;
      return `<button class="cev prj-due" style="--c:#8b5cf6;background:rgba(139,92,246,0.18);border-left:3px solid #8b5cf6" data-a="go" data-r="project" data-id="${p.id}" data-tab="overview" data-ctx="project" title="Pengumuman Lomba: ${esc(p.name)}">${ic('megaphone', 11)}<span class="trunc">Pengumuman: ${esc(p.name)}</span></button>`;
    }
    if (it.prj) {
      const p = it.prj;
      return `<button class="cev prj-due" style="--c:${pColor(p)}" data-a="go" data-r="project" data-id="${p.id}" data-tab="overview" data-ctx="project" title="Deadline Proyek: ${esc(p.name)}">${ic('flag', 11)}<span class="trunc">Deadline: ${esc(p.name)}</span></button>`;
    }
    if (it.ev) {
      const p = proj(it.ev.project);
      return `<button class="cev event" style="--c:${pColor(p)}" data-a="pop" data-pop="event" data-id="${it.ev.id}" ${p ? `data-ctx="project" data-id="${p.id}"` : ''} title="${esc(it.ev.title)} · ${it.ev.time}"><span class="num faint" style="font-size:11px">${it.ev.time}</span><span class="trunc">${esc(it.ev.title)}</span></button>`;
    }
    const t = it.t;
    const p = proj(t.project);
    const cColor = taskColor(t);
    const isMulti = t.start && t.due && t.start < t.due;
    const rangeCls = isMulti ? (ds === t.start ? 'range-start' : ds === t.due ? 'range-end' : 'range-mid') : '';
    const isContinuation = isMulti && ds !== t.start;
    const isDone = isTaskDoneOn(t, ds);
    const cIcon = isDone
      ? stIcon('done', 11)
      : (!p
        ? ic('bell', 11)
        : (p?.image
          ? `<img src="${p.image}" alt="" style="width:11px;height:11px;border-radius:2px;object-fit:cover;flex-shrink:0;margin-right:2px;display:inline-block;vertical-align:middle" />`
          : `<span class="pdot" style="--c:${cColor};width:6px;height:6px;border-radius:50%;flex-shrink:0;display:inline-block"></span>`));
    const timeTag = !isContinuation && t.time ? `<span class="cev-time num">${esc(t.time)}</span>` : '';
    const tipTitle = `${t.title}${t.time ? ` (${t.time}${t.endTime ? '–' + t.endTime : ''})` : ''}${isMulti ? ` · ${fmtDate(t.start)} – ${fmtDate(t.due)}` : ''}`;
    return `<button class="cev ${rangeCls} ${isDone ? 'done' : ''}${fxc('moved', t.id)}" style="--c:${cColor}" draggable="true" data-drag-cal="${t.id}" data-a="openQuickTask" data-id="${t.id}" data-date="${ds}" data-ctx="task" title="${esc(tipTitle)}">${isContinuation ? '' : cIcon}${timeTag}<span class="trunc">${esc(t.title)}</span></button>`;
  };

  const label = `${MONL[cur.getMonth()]} <span class="cal-year">${cur.getFullYear()}</span>`;
  const first = new Date(cur.getFullYear(), cur.getMonth(), 1);
  const start = startOfWeek(first);
  const cells = Array.from({ length: 42 }, (_, i) => addD(start, i));
  const trimmed = cells[35].getMonth() !== cur.getMonth() ? cells.slice(0, 35) : cells;
  const numRows = trimmed.length / 7;
  const rowMinH = numRows === 5 ? '128px' : '118px';
  const animClass = S.ui.calAnimDir ? ` anim-${S.ui.calAnimDir}` : '';
  S.ui.calAnimDir = null;

  const toolbarHtml = opt.hideToolbar
    ? ''
    : `<div class="cal-toolbar">
        <div class="cal-toolbar-title">
          <span style="font-size:15px;font-weight:600;color:var(--text)">Kalender</span>
        </div>
        <div class="cal-nav-group" style="margin-left: auto;">
          <h2 class="cal-label" aria-live="polite">${label}</h2>
          <div class="cal-arrows-box">
            <button class="cal-arrow-btn" data-a="calNav" data-d="-1" aria-label="Bulan Sebelumnya" title="Bulan Sebelumnya">${ic('chevron-left', 16)}</button>
            <button class="cal-arrow-btn" data-a="calNav" data-d="1" aria-label="Bulan Selanjutnya" title="Bulan Selanjutnya">${ic('chevron-right', 16)}</button>
          </div>
        </div>
      </div>`;

  return `<div class="cal">
    ${toolbarHtml}

    <div class="cal-month-wrap${animClass}">
      <div class="cal-h">${wdn.map(d => `<div>${d}</div>`).join('')}</div>
      <div class="cal-g" style="grid-template-rows:repeat(${numRows},minmax(${rowMinH},1fr))">
        <div class="cal-excel-cursor" id="calExcelCursor" aria-hidden="true"><span class="cal-cursor-handle"></span></div>
        ${trimmed
        .map(d => {
          const ds = iso(d);
          const items = itemsOn(ds);
          const isToday = diffD(d, TODAY) === 0;
          const isSelected = ds === selectedDate;
          const isOut = d.getMonth() !== cur.getMonth();
          const showMonthTag = isOut && d.getDate() === 1;
          return `<div class="cday ${isOut ? 'out' : ''} ${isToday ? 'today' : ''} ${isSelected ? 'selected' : ''}" data-drop-day="${ds}" data-a="selectCalDay" data-date="${ds}" data-ctx="calday" data-id="${ds}" ${opt.project ? `data-project="${opt.project}"` : ''} tabindex="0" role="gridcell" aria-selected="${isSelected ? 'true' : 'false'}">
            ${showMonthTag ? `<div class="cday-month-tag">${MON[d.getMonth()]}</div>` : ''}
            <div class="cday-top">
              <span class="dn" ${isToday ? 'aria-current="date"' : ''}>${d.getDate()}</span>
              <button class="ibtn ibtn-xs add hide-m" data-a="newTask" data-due="${ds}" ${opt.project ? `data-project="${opt.project}"` : ''} aria-label="Tambah tugas pada ${fmtDate(ds)}">${ic('plus', 13)}</button>
            </div>
            <div class="cday-dots">${items.slice(0, 4).map(it => {
              if (it.prjAnnounce) return `<span class="cday-dot" style="--c:#8b5cf6;background:#8b5cf6;box-shadow:0 0 0 1px #fff;transform:scale(1.2)" title="Pengumuman Lomba: ${esc(it.prjAnnounce.name)}"></span>`;
              if (it.prj) return `<span class="cday-dot" style="--c:${pColor(it.prj)};background:var(--c);box-shadow:0 0 0 1px #fff;transform:scale(1.2)" title="Deadline Proyek: ${esc(it.prj.name)}"></span>`;
              const dotC = it.t ? taskColor(it.t) : (it.ev ? pColor(proj(it.ev.project)) : 'var(--amber, #f59e0b)');
              return `<span class="cday-dot" style="--c:${dotC}"></span>`;
            }).join('')}${items.length > 4 ? '<span class="cday-dot-more">+</span>' : ''}</div>
            <div class="cday-chips">
              ${items.slice(0, 3).map(it => chip(it, ds)).join('')}
              ${items.length > 3 ? `<button class="cmore" data-a="pop" data-pop="daylist" data-date="${ds}" data-key="${opt.key || ''}">+${items.length - 3}</button>` : ''}
            </div>
          </div>`;
        })
        .join('')}</div>

      <div class="cal-day-agenda">
        ${renderAgendaHtml(selectedDate, opt, ts)}
      </div>
    </div>
  </div>`;
}

export function pageWsCalendar() {
  const key = 'cal';
  const v = viewOf(key);
  const cur = parse(S.ui.calDate || iso(TODAY));
  const label = `${MONL[cur.getMonth()]} <span class="cal-year">${cur.getFullYear()}</span>`;
  return `<div class="page flush">
    <div class="ph cal-ph">
      <div class="cal-title-block">
        <h1>Kalender Tugas</h1>
        <p>Pantau deadline lomba dan tugas SKL secara visual.</p>
      </div>
      <div class="cal-header-corner">
        <div class="cal-nav-group">
          <h2 class="cal-label" aria-live="polite">${label}</h2>
          <div class="cal-arrows-box">
            <button class="cal-arrow-btn" data-a="calNav" data-d="-1" aria-label="Bulan Sebelumnya" title="Bulan Sebelumnya">${ic('chevron-left', 16)}</button>
            <button class="cal-arrow-btn" data-a="calNav" data-d="1" aria-label="Bulan Selanjutnya" title="Bulan Selanjutnya">${ic('chevron-right', 16)}</button>
          </div>
        </div>
        <button class="btn btn-primary btn-sm cal-new-btn" data-a="newTask">${ic('plus', 14)}<span>Tugas Baru</span></button>
      </div>
    </div>
    ${calendarHtml(applyView(allTasks(), v), { key, events: true, hideToolbar: true })}
  </div>`;
}
