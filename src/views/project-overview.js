/* ---------- OVERVIEW ---------- */
import { TODAY, dayBucket, diffD, esc, fmtDate, parse } from '../core/utils.js';
import { ic } from '../core/icons.js';
import { STATUSES } from '../core/constants.js';
import { D, isOver, isSharedView, pColor, progressOf, task, tasksOf } from '../core/store.js';
import { empty, formatUrlDomain, getLinkDisplay, pStatus, stIcon } from '../ui/helpers.js';
import { sortTasks } from '../shell/view-engine.js';
import { actHtml, miniRow } from '../components/task-list.js';

export function projOverview(p) {
  const shared = isSharedView();
  const targetRoute = shared ? 'share' : 'project';
  const ts = tasksOf(p.id);
  const pr = progressOf(p.id);
  const cnt = STATUSES.map(s => ({ s, n: ts.filter(t => t.status === s.id).length }));
  const over = ts.filter(isOver);
  const soon = sortTasks(
    ts.filter(t => t.status !== 'done' && t.due),
    { f: 'due', dir: 1 },
  ).slice(0, 6);
  const acts = D()
    .activity.filter(a => a.project === p.id)
    .slice(0, 6);
  const daysLeft = diffD(parse(p.due), TODAY);
  const annDays = p.announce ? diffD(parse(p.announce), TODAY) : null;
  const annText = p.announce
    ? (annDays === 0 ? '📢 Pengumuman hari ini!' : annDays > 0 ? `📢 ${annDays} hari lagi menuju pengumuman` : `📢 Diumumkan ${fmtDate(p.announce)}`)
    : '';
  const links = p.links || [];

  return `<div class="page" style="max-width:1160px;padding-top:22px">
    <div class="grid2">
      <div class="stack">
        <section class="panel"><div class="panel-h"><h2>About</h2>${shared ? '' : `<div class="acts"><button class="btn btn-sm btn-ghost" data-a="editProject" data-id="${p.id}">${ic('pencil', 13)}Edit</button></div>`}</div><div class="panel-b" style="font-size:14px;line-height:1.6;color:var(--text)">${esc(p.desc) || '<span class="faint">Tidak ada deskripsi</span>'}</div></section>
        <section class="panel"><div class="panel-h"><h2>Progress</h2><div class="acts"><span class="faint" style="font-size:12px">${ts.filter(t => t.status === 'done').length} of ${ts.length} tasks done</span></div></div>
          <div class="panel-b">
            <div class="row" style="align-items:baseline;gap:10px;margin-bottom:10px"><span style="font-size:30px;font-weight:600;letter-spacing:-.03em" class="num">${pr}%</span><span class="muted">${daysLeft >= 0 ? `${daysLeft} days until ${fmtDate(p.due)}` : `Ended ${fmtDate(p.due)}`}${annText ? ` · <span style="color:#8b5cf6;font-weight:500">${annText}</span>` : ''}</span>${over.length ? `<span class="badge red">${ic('clock-alert', 11)}${over.length} overdue</span>` : ''}</div>
            <div class="stackbar" style="height:8px;margin-bottom:12px">${cnt.map(c => `<i style="width:${(c.n / Math.max(ts.length, 1)) * 100}%;background:var(--st-${c.s.id})" title="${c.s.name}: ${c.n}"></i>`).join('')}</div>
            <div class="row" style="flex-wrap:wrap;gap:14px;font-size:12.5px">${cnt.map(c => `<button class="row" style="gap:5px" data-a="goFilteredList" data-id="${p.id}" data-st="${c.s.id}">${stIcon(c.s.id, 12)}<span class="muted">${c.s.name}</span><b class="num" style="font-weight:600">${c.n}</b></button>`).join('')}</div>
          </div></section>
        <section class="panel"><div class="panel-h"><h2>Coming up</h2><div class="acts"><button class="btn btn-sm btn-ghost" data-a="go" data-r="${targetRoute}" data-id="${p.id}" data-tab="board">View board</button></div></div>${soon.map(t => miniRow(t, { noProj: true })).join('') || empty('circle-check', 'Nothing scheduled', 'Tasks with due dates will show up here.', '', 'sm')}</section>
      </div>
      <div class="stack">
        <section class="panel"><div class="panel-h"><h2>Details</h2></div><div class="panel-b"><dl class="kv">
          <dt>${ic('circle-dot', 14)}Status</dt><dd>${shared ? `<span class="pillbtn" style="cursor:default">${pStatus(p.status)}</span>` : `<button class="pillbtn" data-a="pop" data-pop="pstatus" data-id="${p.id}">${pStatus(p.status)}</button>`}</dd>
          <dt>${ic('tag', 14)}Tags</dt><dd class="row" style="gap:4px;flex-wrap:wrap">${(p.tags || []).length ? (p.tags || []).map(t => `<span class="badge" style="font-size:11px;padding:2px 7px;font-weight:500">${esc(t)}</span>`).join('') : '<span class="faint">Belum ada tag</span>'}</dd>
          <dt>${ic('calendar', 14)}Start</dt><dd>${shared ? `<span class="pillbtn num" style="cursor:default">${p.start ? fmtDate(p.start, true) : '<span class="faint">-</span>'}</span>` : `<button class="pillbtn num" data-a="pop" data-pop="date" data-field="start" data-ctx="project" data-id="${p.id}" title="Klik untuk ubah tanggal mulai">${p.start ? fmtDate(p.start, true) : '<span class="faint">Atur tanggal</span>'}</button>`}</dd>
          <dt>${ic('flag', 14)}Due</dt><dd>${shared ? `<span class="pillbtn num" style="cursor:default">${p.due ? fmtDate(p.due, true) : '<span class="faint">-</span>'}</span>` : `<button class="pillbtn num" data-a="pop" data-pop="date" data-field="due" data-ctx="project" data-id="${p.id}" title="Klik untuk ubah tenggat waktu">${p.due ? fmtDate(p.due, true) : '<span class="faint">Atur deadline</span>'}</button>`}</dd>
          <dt>${ic('megaphone', 14)}Pengumuman</dt><dd>${shared ? `<span class="pillbtn num" style="cursor:default;${p.status === 'waiting' || p.announce ? 'color:#8b5cf6;border-color:rgba(139,92,246,0.3)' : ''}">${p.announce ? fmtDate(p.announce, true) : '<span class="faint">-</span>'}</span>` : `<button class="pillbtn num" data-a="pop" data-pop="date" data-field="announce" data-ctx="project" data-id="${p.id}" title="Klik untuk ubah tanggal pengumuman" style="${p.status === 'waiting' || p.announce ? 'color:#8b5cf6;border-color:rgba(139,92,246,0.3)' : ''}">${p.announce ? fmtDate(p.announce, true) : '<span class="faint">Atur pengumuman</span>'}</button>`}</dd>
        </dl></div></section>
        <section class="panel">
          <div class="panel-h">
            <h2>Tautan & Berkas Proyek</h2>
            ${shared ? '' : `<div class="acts"><button class="btn btn-sm btn-ghost" data-a="addProjectLink" data-id="${p.id}">${ic('plus', 13)}Tambah Tautan</button></div>`}
          </div>
          <div class="panel-b" style="display:flex;flex-direction:column;gap:10px">
            ${links.length ? `
              <div class="deliv-list">
                ${links.map(l => {
                  const display = getLinkDisplay(l);
                  const host = formatUrlDomain(l.url);
                  return `
                  <div class="deliv-row filled">
                    <div class="deliv-left">
                      <span class="deliv-badge-icon" style="background:${display.bg};color:${display.color}">${ic(display.icon, 14)}</span>
                      <span class="deliv-name">${esc(l.label || 'Tautan')}</span>
                    </div>
                    <div class="deliv-right">
                      <a href="${esc(l.url)}" target="_blank" rel="noopener noreferrer" class="deliv-url-btn" title="${esc(l.url)}">
                        <span class="trunc">${esc(host || 'Buka')}</span>
                        ${ic('arrow-up-right', 11)}
                      </a>
                      ${shared ? '' : `<button class="ibtn ibtn-xs res-edit" data-a="editProjectLink" data-pid="${p.id}" data-lid="${l.id}" title="Edit tautan" aria-label="Edit tautan">${ic('pencil', 12)}</button>
                      <button class="ibtn ibtn-xs res-del" data-a="removeProjectLink" data-pid="${p.id}" data-lid="${l.id}" title="Hapus tautan" aria-label="Hapus tautan">${ic('trash-2', 12)}</button>`}
                    </div>
                  </div>`;
                }).join('')}
              </div>`
            : shared ? `<span class="faint">Belum ada tautan</span>` : `
              <div class="deliv-row empty" data-a="addProjectLink" data-id="${p.id}" role="button" tabindex="0" title="Tambah tautan baru" style="padding:14px;justify-content:center;border-style:dashed">
                <div style="display:flex;align-items:center;gap:8px;color:var(--text-3);font-size:13px;font-weight:500">
                  ${ic('plus', 14)}
                  <span>Tambah tautan atau berkas proyek...</span>
                </div>
              </div>
            `}
          </div>
        </section>
        <section class="panel"><div class="panel-h"><h2>Milestones</h2></div><div class="panel-b">${
          (p.milestones || [])
            .map(m => {
              const n = diffD(parse(m.date), TODAY);
              return `<div class="row" style="height:32px;font-size:13px"><span style="width:9px;height:9px;transform:rotate(45deg);border-radius:2px;flex-shrink:0;margin:0 3px;background:${n < 0 ? 'var(--green)' : pColor(p)}"></span><span class="grow trunc ${n < 0 ? 'faint' : ''}">${esc(m.name)}</span><span class="num muted">${fmtDate(m.date)}</span></div>`;
            })
            .join('') || '<span class="faint">No milestones yet</span>'
        }</div></section>
        <section class="panel"><div class="panel-h"><h2>Recent activity</h2><div class="acts"><button class="btn btn-sm btn-ghost" data-a="go" data-r="${targetRoute}" data-id="${p.id}" data-tab="activity">View all</button></div></div><div class="panel-b feed">${acts.map(a => actHtml(a)).join('') || '<span class="faint">No activity yet</span>'}</div></section>
      </div>
    </div>
  </div>`;
}
export function projActivity(p) {
  const as = D().activity.filter(a => a.project === p.id);
  const cs = D()
    .comments.filter(c => task(c.task)?.project === p.id)
    .map(c => ({ id: c.id, by: c.by, verb: 'commented on', task: c.task, project: p.id, at: c.at, extra: '' }));
  const all = [...as, ...cs].sort((a, b) => b.at - a.at);
  const b = {};
  all.forEach(a => (b[dayBucket(a.at)] ||= []).push(a));
  return `<div class="page" style="max-width:780px;padding-top:18px">${
    all.length
      ? Object.entries(b)
          .map(([k, list]) => `<div class="day-h">${k}</div><div class="feed lined">${list.map(a => actHtml(a)).join('')}</div>`)
          .join('')
      : empty('activity', 'No activity yet', 'Changes to this project will appear here.')
  }</div>`;
}
