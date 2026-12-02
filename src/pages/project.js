/* =====================================================================
   PROJECT PAGE + VIEWS: overview, board, list, table, calendar, timeline, files, activity
   ===================================================================== */
import { esc } from '../core/utils.js';
import { ic } from '../core/icons.js';
import { PSTAT } from '../core/constants.js';
import { D, S, canSee, isSharedView, proj, tasksOf } from '../core/store.js';
import { avStack, empty, pIcon } from '../ui/helpers.js';
import { applyView, viewOf } from '../shell/view-engine.js';
import { page404, stateDenied } from './errors.js';
import { projActivity, projOverview } from '../views/project-overview.js';
import { boardHtml } from '../views/board.js';
import { calendarHtml } from '../views/calendar.js';
import { timelineHtml, tlControls } from '../views/timeline.js';
import { filesHtml } from '../views/files.js';

export const PTABS = [
  ['overview', 'Overview', 'layout-dashboard'],
  ['board', 'Board', 'square-kanban'],
  ['calendar', 'Calendar', 'calendar'],
  ['timeline', 'Timeline', 'chart-gantt'],
  ['files', 'Files', 'paperclip'],
  ['activity', 'Activity', 'activity'],
];

export function pageProject() {
  const shared = isSharedView();
  if (shared && S.ui.shared?.error) {
    return empty(
      'lock',
      'Proyek tidak ditemukan atau bersifat privat',
      'Pastikan tautan sudah benar dan pemilik proyek telah mengaktifkan akses tautan publik.',
      S.data?.me
        ? `<button class="btn btn-primary btn-sm" data-a="exitShare">Kembali ke Workspace</button>`
        : `<button class="btn btn-primary btn-sm" data-a="goAuth" data-auth="login">Masuk ke Gr8r Studio</button>`,
    );
  }
  const p = proj(S.ui.params.id);
  if (!p) return page404();
  if (!canSee(p)) return stateDenied(p);
  const targetRoute = shared ? 'share' : 'project';
  const tab = S.ui.params.tab || S.prefs.defaultTab || 'overview';
  const views = D().savedViews.filter(v => v.project === p.id);
  let body = '';
  const key = 'p:' + p.id;
  const ts = tasksOf(p.id);
  if (tab.startsWith('v:')) {
    const sv = views.find(v => 'v:' + v.id === tab);
    if (!sv) body = page404();
    else {
      const k = 'sv:' + sv.id;
      if (!S.views[k]) {
        viewOf(k);
        S.views[k].filters = JSON.parse(JSON.stringify(sv.filters));
      }
      body = taskViewBody(sv.type, applyView(ts, viewOf(k)), k, p);
    }
  } else if (tab === 'overview') body = projOverview(p);
  else if (tab === 'files') body = filesHtml(p.id);
  else if (tab === 'activity') body = projActivity(p);
  else body = taskViewBody(tab, applyView(ts, viewOf(key)), key, p);

  const mainLink = (p.links || []).find(l => l.type === 'website') || (p.links || [])[0];

  return `<div class="page flush">
    <div class="proj-h">
      <div class="t">
        ${pIcon(p, 'xl')}
        <h1>${esc(p.name)}</h1>
        ${
          shared
            ? `<span class="pillbtn bordered" style="height:24px;cursor:default"><span class="pdot" style="--c:${PSTAT[p.status].c};border-radius:50%;width:7px;height:7px"></span>${PSTAT[p.status].name}</span>`
            : `<button class="ibtn ibtn-sm" data-a="toggleFavProj" data-id="${p.id}" data-tip="${p.fav ? 'Remove from favorites' : 'Add to favorites'}" aria-pressed="${p.fav}" aria-label="Favorite" style="${p.fav ? 'color:var(--amber)' : ''}">${ic('star', 15)}</button>
        <button class="pillbtn bordered" data-a="pop" data-pop="pstatus" data-id="${p.id}" aria-label="Project status" style="height:24px"><span class="pdot" style="--c:${PSTAT[p.status].c};border-radius:50%;width:7px;height:7px"></span>${PSTAT[p.status].name}${ic('chevron-down', 12)}</button>`
        }
        ${mainLink ? `<a href="${esc(mainLink.url)}" target="_blank" rel="noopener noreferrer" class="pillbtn bordered" style="height:24px;text-decoration:none;gap:5px;color:var(--text);font-size:12px" title="Buka ${esc(mainLink.label)}">${ic('globe', 12)}<span>${esc(mainLink.label)}</span>${ic('arrow-up-right', 10)}</a>` : ''}
        <span class="sp"></span>
        ${
          shared
            ? ''
            : `<div class="row" style="gap:4px">
          <button class="row" data-a="share" data-id="${p.id}" aria-label="Members" style="gap:0">${avStack(p.members, 5, 'md')}</button>
          <button class="ibtn ibtn-sm" data-a="share" data-id="${p.id}" data-tip="Add member" aria-label="Add member">${ic('user-plus', 15)}</button>
          <button class="btn btn-secondary btn-sm hide-m" data-a="share" data-id="${p.id}">${ic('share-2', 13)}Share</button>
          <button class="ibtn ibtn-sm" data-a="editProject" data-id="${p.id}" data-tip="Project settings" aria-label="Project settings">${ic('settings', 15)}</button>
          <button class="ibtn ibtn-sm" data-a="ctxBtn" data-ctx="project" data-id="${p.id}" aria-label="More">${ic('ellipsis', 15)}</button>
        </div>`
        }
      </div>
      <nav class="tabs" aria-label="Project views">
        ${PTABS.map(([k, n, i]) => `<button ${tab === k ? 'aria-current="page"' : ''} class="tab ${tab === k ? 'on' : ''}" data-a="go" data-r="${targetRoute}" data-id="${p.id}" data-tab="${k}">${ic(i, 14)}${n}</button>`).join('')}
        ${views.map(v => `<button ${tab === 'v:' + v.id ? 'aria-current="page"' : ''} class="tab ${tab === 'v:' + v.id ? 'on' : ''}" data-a="go" data-r="${targetRoute}" data-id="${p.id}" data-tab="v:${v.id}" data-ctx="savedview" data-vid="${v.id}">${ic('list-filter', 14)}${esc(v.name)}</button>`).join('')}
        ${shared ? '' : `<button class="tab" data-a="saveView" data-id="${p.id}" data-tip="Save current filters as a view" aria-label="Save view">${ic('plus', 14)}</button>`}
      </nav>
    </div>
    <div class="pbody${S.ui.fx.tab ? ' fx-tab' : ''}">${body}</div>
  </div>`;
}
export function taskViewBody(type, ts, key, p) {
  const noTasks = !tasksOf(p.id).length;
  const shared = isSharedView();
  const emptyAll = empty(
    'list-checks',
    'No tasks here',
    shared ? 'Belum ada tugas di proyek ini.' : 'Add a task to get things moving.',
    shared ? '' : `<button class="btn btn-primary btn-sm" data-a="newTask" data-project="${p.id}">${ic('plus', 14)}Add task</button>`,
  );
  if (type === 'table' || type === 'list') type = 'board';
  if (type === 'board') return noTasks ? emptyAll : boardHtml(ts, key, { project: p.id });
  if (type === 'calendar') return calendarHtml(ts, { key, project: p.id, events: true });
  if (type === 'timeline') return `<div class="toolbar" style="padding:8px var(--gutter);border-bottom:1px solid var(--border)">${tlControls(key)}</div>` + timelineHtml(ts, key, p);
  return page404();
}
