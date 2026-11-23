/* =====================================================================
   ACTIONS · INPUT HANDLERS · DRAG & DROP · KEYBOARD · INIT
   ===================================================================== */
import { $, $$, TODAY, addD, cropToWebPSquare, dOff, esc, fileToWebP, fmtDate, isUuid, iso, parse, uid, uuid } from '../core/utils.js';
import { PR, PSTAT, ST } from '../core/constants.js';
import {
  applyUserSession,
  clearUserSession,
  D,
  S,
  allNotes,
  allTasks,
  canSee,
  commentsOf,
  logAct,
  me,
  mem,
  note,
  proj,
  save,
  task,
  tasksOf,
  visibleProjects,
} from '../core/store.js';
import { fileType, fsize } from '../ui/helpers.js';
import { effectiveDark } from '../core/theme.js';
import { mutate, toast } from '../ui/toast.js';
import { autosize, focusKey, fxSet, go, render } from '../shell/render.js';
import { viewOf } from '../shell/view-engine.js';
import { renderAgendaHtml, syncCalCursor } from '../views/calendar.js';
import { TEMPLATES, closeModal, openModal } from '../overlays/modals.js';
import { closePop, openPop, tgt } from '../overlays/popovers.js';
import { strengthMeter } from '../pages/settings.js';
import {
  signIn,
  signUp,
  signOut,
  resetPassword,
  updatePassword,
  updateProfile,
  signInWithOAuth,
  resendVerification,
  getSession,
  fetchAllUserData,
  saveProjectToCloud,
  saveTaskToCloud,
  flushCloudSync,
  clearCloudSyncTimer,
  deleteProjectFromCloud,
  deleteTaskFromCloud,
  deleteNoteFromCloud,
} from '../core/supabase.js';

export const A = {},
  IN = {},
  KEY = {},
  DBL = {},
  BLUR = {};

/* ---------- task mutations ---------- */
export function nextKey(p) {
  if (!p) {
    const remCount = (D().tasks || []).filter(x => !x.project).length + 1;
    return 'REM-' + remCount;
  }
  p.seq = (p.seq || 200) + 1;
  return p.key + '-' + p.seq;
}
export function createTask(f) {
  const p = f.project ? proj(f.project) : null;
  const maxO = Math.max(0, ...(D().tasks || []).map(t => t.order || 0));
  const t = Object.assign(
    {
      project: p ? p.id : null,
      title: 'Untitled',
      status: 'todo',
      assignee: null,
      priority: 'none',
      due: null,
      start: null,
      labels: [],
      subtasks: [],
      attachments: [],
      deps: [],
      desc: '',
      estimate: null,
      created: Date.now(),
      updated: Date.now(),
      order: maxO + 1,
      fav: false,
      recur: null,
    },
    f,
    { project: p ? p.id : null },
  );
  t.id = f.id || uid('t');
  t.key = f.key || nextKey(p);
  D().tasks.push(t);
  fxSet({ added: t.id });
  logAct('created', t);
  return t;
}
export const RECUR_DAYS = { Daily: 1, Weekly: 7, 'Every 2 weeks': 14, Monthly: 30 };
export function applyPatch(t, patch) {
  const msgs = [];
  for (const k of Object.keys(patch)) {
    const old = t[k],
      nv = patch[k];
    if (JSON.stringify(old) === JSON.stringify(nv)) continue;
    t[k] = nv;
    if (k === 'status') {
      if (nv === 'done') {
        t.completedAt = Date.now();
        t.prevStatus = old;
        logAct('completed', t);
        fxSet({ done: t.id });
      } else logAct('moved', t, `from ${ST[old].name} to ${ST[nv].name}`);
      if (nv === 'done' && t.recur && t.due) {
        const nd = iso(addD(parse(t.due), RECUR_DAYS[t.recur] || 7));
        const n = createTask({
          ...JSON.parse(JSON.stringify(t)),
          id: undefined,
          key: undefined,
          status: 'todo',
          due: nd,
          start: nd,
          subtasks: t.subtasks.map(s => ({ ...s, done: false })),
          completedAt: null,
          attachments: [],
        });
        delete n.prevStatus;
        msgs.push(`Next “${t.title}” scheduled for ${fmtDate(nd)}`);
      }
    } else if (k === 'assignee') logAct('assigned', t, nv ? `to ${mem(nv)?.name}` : '(unassigned)');
    else if (k === 'priority') logAct('changed priority of', t, `to ${PR[nv].name}`);
    else if (k === 'due') logAct('changed due date of', t, nv ? `to ${fmtDate(nv)}` : '(cleared)');
    else if (k === 'start') logAct('changed start date of', t, nv ? `to ${fmtDate(nv)}` : '(cleared)');
    else if (k === 'project') {
      const p = nv ? proj(nv) : null;
      t.key = nextKey(p);
      logAct('moved', t, p ? `to ${p.name}` : 'to Pengingat (Tanpa Proyek)');
    } else if (k === 'labels') logAct('updated labels on', t);
    else if (k === 'title') logAct('renamed', t, `to “${nv}”`);
    else if (k === 'recur') logAct('set repeat on', t, nv ? nv.toLowerCase() : 'off');
    else if (k === 'estimate') logAct('estimated', t, nv || 'none');
    else if (k === 'deps') logAct('updated dependencies of', t);
    t.updated = Date.now();
  }
  return msgs;
}
export function updateTask(id, patch) {
  if (id === '__form') {
    Object.assign(S.ui.form, patch);
    render();
    return;
  }
  const t = task(id);
  if (!t) return;
  let msgs = [];
  if (
    mutate(() => {
      msgs = applyPatch(t, patch);
    })
  )
    msgs.forEach(m => toast(m, { kind: 'info' }));
}
export function confirmDlg(o) {
  S.ui.confirmText = '';
  openModal({ type: 'confirm', ...o });
}
export function snapshot() {
  return JSON.stringify(S.data);
}
export function restore(snap) {
  S.data = JSON.parse(snap);
  save();
  render();
}
export async function copy(text, msg = 'Link copied') {
  try {
    await navigator.clipboard.writeText(text);
    toast(msg);
  } catch {
    toast("Copy isn't available here — " + text, { kind: 'info', ms: 6000 });
  }
}
export function loadingBtn(id, ms, fn) {
  const b = document.getElementById(id);
  if (b) {
    b.classList.add('is-loading');
    b.setAttribute('aria-busy', 'true');
  }
  setTimeout(fn, ms);
}
export function curProjectId() {
  if (S.ui.route === 'project') return S.ui.params.id;
  return null;
}
export function projectFromKey(key) {
  if (!key) return null;
  if (key.startsWith('p:')) return key.slice(2);
  if (key.startsWith('sv:')) return D().savedViews.find(v => v.id === key.slice(3))?.project;
  return null;
}

/* ---------- navigation ---------- */
A.go = el => {
  const r = el.dataset.r;
  const p = {};
  if (el.dataset.id) p.id = el.dataset.id;
  if (el.dataset.tab) p.tab = el.dataset.tab === 'list' || el.dataset.tab === 'table' ? 'board' : el.dataset.tab;
  else if (r === 'project') p.tab = (S.prefs.defaultTab === 'list' || S.prefs.defaultTab === 'table' ? 'board' : S.prefs.defaultTab) || 'overview';
  if (el.dataset.sec) p.sec = el.dataset.sec;
  S.ui.palette = null;
  const tabOnly = r === 'project' && S.ui.route === 'project' && S.ui.params.id === p.id;
  go(r, p, { tab: tabOnly });
};
A.back = () => {
  if (typeof window !== 'undefined' && window.history.length > 1) {
    window.history.back();
  } else {
    go(S.prefs.home || 'calendar');
  }
};
A.reload = () => render();
A.openProject = el => go('project', { id: el.dataset.id, tab: (S.prefs.defaultTab === 'list' || S.prefs.defaultTab === 'table' ? 'board' : S.prefs.defaultTab) || 'overview' });
A.set = el => {
  const k = el.dataset.k;
  let v = el.dataset.v;
  if (/Tab$|Cat$|Mode$|View$/.test(k)) fxSet({ tabs: true });
  if (k === 'inboxSel' && !v) v = null;
  S.ui[k] = v;
  if (k === 'membersTab' || k === 'searchCat') S.ui.pop = null;
  render();
};
A.toggleSide = () => {
  S.ui.collapsed = !S.ui.collapsed;
  save();
  render();
};
A.openMnav = () => {
  S.ui.mnav = true;
  render();
};
A.closeMnav = () => {
  S.ui.mnav = false;
  render();
};
A.toggleExpand = el => {
  S.ui.expanded[el.dataset.id] = !S.ui.expanded[el.dataset.id];
  render();
};
A.goTasks = el => {
  const f = el.dataset.f;
  const v = viewOf('tasks');
  v.mode = 'list';
  v.filters =
    f === 'open'
      ? [{ f: 'status', op: 'not', v: ['done'] }]
      : f === 'done'
        ? [
            { f: 'status', op: 'is', v: ['done'] },
            { f: 'updated', op: 'is', v: ['7'] },
          ]
        : f === 'overdue'
          ? [{ f: 'due', op: 'is', v: ['overdue'] }]
          : [];
  go('tasks');
};
A.goFilteredList = el => {
  const v = viewOf('p:' + el.dataset.id);
  v.filters = [{ f: 'status', op: 'is', v: [el.dataset.st] }];
  v.group = 'status';
  go('project', { id: el.dataset.id, tab: 'list' }, { tab: true });
};

/* ---------- theme ---------- */
A.setTheme = el => {
  S.prefs.theme = el.dataset.v;
  save();
  render();
};
A.toggleDark = () => {
  S.prefs.theme = effectiveDark() ? 'light' : 'dark';
  save();
  S.ui.palette = null;
  render();
  toast(effectiveDark() ? 'Dark mode on' : 'Light mode on', { kind: 'info', ms: 1800 });
};
A.setPref = el => {
  S.prefs[el.dataset.k] = el.dataset.v;
  save();
  render();
};

/* ---------- popovers ---------- */
A.pop = el => {
  const d = el.dataset;
  const p = S.ui.pop;
  if (p && p.type === d.pop && p.id === d.id && p.key === d.key && p.i == (d.i != null ? +d.i : undefined) && p.field === d.field) {
    closePop();
    return;
  }
  openPop(el);
};
A.ctxBtn = el => {
  const r = el.getBoundingClientRect();
  const d = el.dataset;
  const p = S.ui.pop;
  if (p && p.type === 'ctx' && p.id === d.id && p.ctx === d.ctx) {
    closePop();
    return;
  }
  S.ui.pop = { type: 'ctx', ctx: d.ctx, id: d.id, key: d.key, vid: d.vid, x: r.left, y: r.bottom + 4, top: r.top, w: r.width };
  render();
};
A.popPick = el => {
  const p = S.ui.pop;
  let v = el.dataset.v;
  if (p.type === 'subassignee' || (p.type === 'date' && p.field === 'subdue')) {
    const t = task(p.id);
    const sb = t?.subtasks[p.i];
    if (!sb) return;
    const k = p.type === 'subassignee' ? 'assignee' : 'due';
    v = v || null;
    S.ui.pop = null;
    mutate(() => {
      sb[k] = v;
      logAct(
        k === 'assignee' ? 'assigned a subtask on' : 'set a subtask due date on',
        t,
        k === 'assignee' ? (v ? `to ${mem(v).name}` : '(unassigned)') : v ? fmtDate(v) : '(cleared)',
      );
    });
    return;
  }
  if (p.type === 'pstatus') {
    const pr = proj(p.id);
    mutate(() => {
      pr.status = v;
      D().activity.unshift({
        id: uid('a'),
        by: D().me,
        verb: 'changed status of project',
        task: null,
        project: pr.id,
        at: Date.now(),
        extra: 'to ' + PSTAT[v].name,
      });
    });
    S.ui.pop = null;
    render();
    toast(`${pr.name} marked ${PSTAT[v].name}`);
    return;
  }
  if (p.type === 'role') {
    const m = mem(p.id);
    mutate(() => {
      m.role = v;
    });
    S.ui.pop = null;
    render();
    toast(`${m.name} is now ${v === 'Admin' ? 'an' : 'a'} ${v}`);
    return;
  }
  if (p.isProject || p.ctx === 'project') {
    const pr = proj(p.id);
    if (pr) {
      const field = p.field;
      v = v || null;
      mutate(() => {
        pr[field] = v;
      });
      saveProjectToCloud(pr);
      flushCloudSync();
      S.ui.pop = null;
      render();
      toast('Tanggal proyek diperbarui');
      return;
    }
  }
  const field = { status: 'status', priority: 'priority', assignee: 'assignee', project: 'project', recur: 'recur', estimate: 'estimate', date: p.field }[
    p.type
  ];
  if (!field) return;
  if (field === 'assignee' && !v) v = null;
  if (field === 'project' && !v) v = null;
  if (field === 'recur' && v === 'Does not repeat') v = null;
  if ((field === 'estimate' || field === 'due' || field === 'start') && !v) v = null;
  S.ui.pop = null;
  const patch = { [field]: v };
  if (field === 'due' && v && p.id !== '__form') {
    const t = task(p.id);
    if (t.start && t.start > v) patch.start = v;
  }
  updateTask(p.id, patch);
};
A.popToggleLabel = el => {
  const p = S.ui.pop;
  const t = tgt(p);
  const v = el.dataset.v;
  const labels = t.labels.includes(v) ? t.labels.filter(x => x !== v) : [...t.labels, v];
  updateTask(p.id, { labels });
};
A.popToggleDep = el => {
  const p = S.ui.pop;
  const t = task(p.id);
  const v = el.dataset.v;
  updateTask(p.id, { deps: t.deps.includes(v) ? t.deps.filter(x => x !== v) : [...t.deps, v] });
};
A.popMonth = el => {
  const p = S.ui.pop;
  const m = parse(p.m);
  p.m = iso(new Date(m.getFullYear(), m.getMonth() + +el.dataset.d, 1));
  render();
};
IN.popQ = el => {
  if (S.ui.pop) {
    S.ui.pop.q = el.value;
    render();
  }
};
export const ctxTo = type => () => {
  S.ui.pop = { ...S.ui.pop, type, q: '' };
  if (type === 'date') S.ui.pop.m = iso(TODAY);
  render();
};
A.ctxStatus = ctxTo('status');
A.ctxAssign = ctxTo('assignee');
A.ctxPrio = ctxTo('priority');
A.ctxMove = ctxTo('project');
A.ctxRole = ctxTo('role');
A.ctxTaskColor = ctxTo('taskColor');

A.setTaskColor = el => {
  const id = el.dataset.id;
  const c = el.dataset.c;
  const t = task(id);
  if (!t) return;
  mutate(() => {
    t.color = c === 'default' ? null : c;
  });
  if (S.ui.pop?.type === 'taskColor') S.ui.pop = null;
  saveTaskToCloud(t);
  flushCloudSync();
  render();
  toast('Warna tugas diperbarui');
};

A.formSetColor = el => {
  if (!S.ui.form) return;
  S.ui.form.color = el.dataset.c;
  render();
};

/* ---------- tasks ---------- */
A.openTask = el => {
  A.openQuickTask(el);
};
A.closeDrawer = () => {
  S.ui.drawer = null;
  S.ui.drawerFull = false;
  S.ui.subOpen = null;
  render();
};
A.skipToContent = () => {
  const c = $('#main-content');
  c?.focus();
};
A.projUp = el => A._projMove(el, -1);
A.projDown = el => A._projMove(el, 1);
A._projMove = (el, d) => {
  const vis = visibleProjects().map(p => p.id);
  const i = vis.indexOf(el.dataset.id);
  const j = i + d;
  if (j < 0 || j >= vis.length) return;
  const o = D().projOrder;
  const a = o.indexOf(vis[i]),
    b = o.indexOf(vis[j]);
  [o[a], o[b]] = [o[b], o[a]];
  S.ui.pop = null;
  save();
  render();
  toast(`Moved ${proj(el.dataset.id).name} ${d < 0 ? 'up' : 'down'}`, { ms: 1600 });
};
A.toggleDrawerFull = () => {
  S.ui.drawerFull = !S.ui.drawerFull;
  render();
};
A.toggleDone = el => {
  const t = task(el.dataset.id);
  if (!t) return;
  const wasDone = t.status === 'done';
  S.ui.pop = null;
  updateTask(t.id, { status: wasDone ? (t.prevStatus && t.prevStatus !== 'done' ? t.prevStatus : 'todo') : 'done' });
  if (!wasDone && !S.ui.offline) toast(`Completed “${t.title}”`, { action: 'Undo', onAction: () => updateTask(t.id, { status: t.prevStatus || 'todo' }) });
};
A.toggleFavTask = el => {
  const t = task(el.dataset.id);
  mutate(() => {
    t.fav = !t.fav;
  });
  S.ui.pop = null;
  toast(t.fav ? 'Added to favorites' : 'Removed from favorites', { ms: 1800 });
  render();
};
A.toggleFavProj = el => {
  const p = proj(el.dataset.id);
  mutate(() => {
    p.fav = !p.fav;
  });
  S.ui.pop = null;
  render();
  toast(p.fav ? `Added ${p.name} to favorites` : 'Removed from favorites', { ms: 1800 });
};
A.copyLink = el => {
  S.ui.pop = null;
  render();
  const d = el.dataset;
  const path =
    d.id && task(d.id)
      ? `task/${task(d.id).key}`
      : d.pid
        ? `project/${proj(d.pid).key.toLowerCase()}`
        : d.fid
          ? `file/${d.fid}`
          : d.id && proj(d.id)
            ? `project/${proj(d.id).key.toLowerCase()}`
            : '';
  copy(`https://gr8rstudio.com/${D().ws.url}/${path}`);
};
A.copyText = el => copy(el.dataset.text, 'Copied to clipboard');
A.copyEmail = el => {
  S.ui.pop = null;
  render();
  copy(mem(el.dataset.id).email, 'Email copied');
};
A.dupTask = el => {
  const t = task(el.dataset.id);
  S.ui.pop = null;
  let n;
  mutate(() => {
    n = createTask({ ...JSON.parse(JSON.stringify(t)), id: uid('t'), key: undefined, title: t.title + ' (copy)', created: Date.now(), fav: false });
    n.key = nextKey(proj(n.project));
  });
  toast('Task duplicated', { action: 'Open', onAction: () => A.openTask({ dataset: { id: n.id } }) });
};
A.archiveTask = el => {
  const t = task(el.dataset.id);
  const snap = snapshot();
  S.ui.pop = null;
  if (S.ui.drawer === t.id) S.ui.drawer = null;
  mutate(() => {
    t.archived = true;
    t.archivedAt = Date.now();
    logAct('archived', t);
  });
  toast(`Archived “${t.title}”`, { action: 'Undo', onAction: () => restore(snap) });
};
export function deleteTasks(ids) {
  const set = new Set(ids);
  D().tasks = D().tasks.filter(t => !set.has(t.id));
  D().tasks.forEach(t => (t.deps = t.deps.filter(d => !set.has(d))));
  D().comments = D().comments.filter(c => !set.has(c.task));
  if (set.has(S.ui.drawer)) S.ui.drawer = null;
  ids.forEach(i => {
    S.ui.sel.delete(i);
    deleteTaskFromCloud(i);
  });
}
A.delTask = el => {
  const t = task(el.dataset.id);
  S.ui.pop = null;
  if (!t) return;
  const run = () => {
    const snap = snapshot();
    if (mutate(() => deleteTasks([t.id]))) toast(`Deleted “${t.title}”`, { action: 'Undo', onAction: () => restore(snap) });
  };
  if (S.prefs.confirmDel === false && !el.dataset.demo) return run();
  confirmDlg({
    title: 'Delete task?',
    body: `<b>${esc(t.title)}</b>${t.subtasks.length ? `, its ${t.subtasks.length} subtasks,` : ''} and ${commentsOf(t.id).length} comment${commentsOf(t.id).length === 1 ? '' : 's'} will be permanently deleted.`,
    ok: 'Delete task',
    danger: true,
    run,
  });
};
A.editTask = el => {
  const t = task(el.dataset.id);
  if (!t) return;
  S.ui.form = {
    title: t.title,
    desc: (t.desc || '')
      .replace(/<[^>]+>/g, ' ')
      .replace(/\s+/g, ' ')
      .trim(),
    project: t.project,
    status: t.status,
    assignee: t.assignee,
    priority: t.priority,
    due: t.due,
    start: t.start,
    labels: [...t.labels],
    subtasks: t.subtasks.map(s => ({ ...s })),
    files: [],
    recur: t.recur,
    color: t.color || 'default',
    more: false,
  };
  S.ui.errors = {};
  openModal({ type: 'task', edit: t.id });
};
A.newTask = el => {
  const d = el?.dataset || {};
  const pid =
    d.project ||
    (S.ui.route === 'project' ? curProjectId() : null) ||
    null;
  S.ui.form = {
    title: '',
    desc: '',
    project: pid && canSee(proj(pid)) ? pid : null,
    status: 'todo',
    assignee: d.assignee || D().me,
    priority: 'medium',
    due: d.due || null,
    start: null,
    labels: [],
    subtasks: [],
    files: [],
    recur: null,
    color: 'default',
    more: S.ui.form?.more || false,
  };
  S.ui.errors = {};
  openModal({ type: 'task' });
};
IN.form = el => {
  S.ui.form[el.dataset.f] = el.value;
  if (el.dataset.f === 'title' && S.ui.errors.title && el.value.trim()) {
    S.ui.errors.title = null;
    render();
  }
};
IN.formMore = el => {
  S.ui.form.more = el.checked;
};
IN.formFiles = async el => {
  const files = [...el.files];
  for (const f of files) {
    if (f.type && f.type.startsWith('image/')) {
      try {
        const webpUrl = await fileToWebP(f, 1200, 0.85);
        const baseName = f.name.replace(/\.[^/.]+$/, '') + '.webp';
        const estBytes = Math.round((webpUrl.length * 3) / 4);
        S.ui.form.files.push({
          id: uid('f'),
          name: baseName,
          size: fsize(estBytes),
          type: 'img',
          url: webpUrl,
        });
      } catch (err) {
        console.error(err);
        S.ui.form.files.push({ name: f.name, size: fsize(f.size), type: fileType(f.name) });
      }
    } else {
      S.ui.form.files.push({ name: f.name, size: fsize(f.size), type: fileType(f.name) });
    }
  }
  render();
};
KEY.formAddSub = el => {
  const v = el.value.trim();
  if (!v) return;
  S.ui.form.subtasks.push({ id: uid('s'), title: v, done: false });
  render();
  setTimeout(() => $('#f-sub')?.focus(), 0);
};
A.formRmSub = el => {
  S.ui.form.subtasks.splice(+el.dataset.i, 1);
  render();
};
A.formRmFile = el => {
  S.ui.form.files.splice(+el.dataset.i, 1);
  render();
};
A.submitTask = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  const f = S.ui.form;
  const title = ($('#f-title')?.value ?? f.title).trim();
  f.title = title;
  f.desc = $('#f-desc')?.value ?? f.desc;
  if (!title) {
    S.ui.errors.title = 'Give the task a name';
    render();
    $('#f-title')?.focus();
    return;
  }
  S.ui.errors = {};
  const files = f.files.map(x => ({ id: uid('a'), name: x.name, type: x.type, size: x.size, url: x.url || null, by: D().me, at: Date.now() }));
  const base = {
    title,
    project: f.project,
    status: f.status,
    assignee: f.assignee,
    priority: f.priority,
    due: f.due,
    start: f.start && f.due && f.start > f.due ? f.due : f.start,
    labels: f.labels,
    recur: f.recur,
    subtasks: f.subtasks,
    color: f.color && f.color !== 'default' ? f.color : null,
  };
  if (m.edit) {
    const t = task(m.edit);
    if (
      !mutate(() => {
        applyPatch(t, base);
        if (
          f.desc !==
          (t.desc || '')
            .replace(/<[^>]+>/g, ' ')
            .replace(/\s+/g, ' ')
            .trim()
        )
          t.desc = f.desc ? `<p>${esc(f.desc)}</p>` : '';
        t.attachments.push(...files);
      })
    )
      return;
    S.ui.modals.pop();
    render();
    toast('Changes saved');
    return;
  }
  let t;
  if (
    !mutate(() => {
      t = createTask({ ...base, desc: f.desc ? `<p>${esc(f.desc)}</p>` : '', attachments: files });
      files.forEach(x => D().files.unshift({ ...x, project: t.project, task: t.id }));
    })
  )
    return;
  if (f.more) {
    Object.assign(f, { title: '', desc: '', subtasks: [], files: [] });
    render();
    setTimeout(() => $('#f-title')?.focus(), 0);
    toast(`Created ${t.key}`, { ms: 2000 });
    return;
  }
  S.ui.modals.pop();
  fxSet({ added: t.id });
  render();
  const pName = t.project ? proj(t.project)?.name : null;
  toast(`Tugas dibuat: “${t.title}”${pName ? ` (${pName})` : ' (Pengingat)'}`, { action: 'Buka', onAction: () => A.openQuickTask({ dataset: { id: t.id } }) });
};

/* inline composer */
A.startComposer = el => {
  S.ui.composer = { ctx: el.dataset.ctx, group: el.dataset.group, gb: JSON.parse(el.dataset.gb || '{}') };
  S.ui.pop = null;
  render();
  setTimeout(() => $('#composer-in')?.focus(), 0);
};
A.cancelComposer = () => {
  S.ui.composer = null;
  render();
};
KEY.commitComposer = () => A.commitComposer();
A.commitComposer = () => {
  const c = S.ui.composer;
  const el = $('#composer-in');
  const v = el?.value.trim();
  if (!c) return;
  if (!v) {
    A.cancelComposer();
    return;
  }
  const f = { title: v, ...c.gb };
  f.project = f.project || projectFromKey(c.ctx) || curProjectId() || 'p1';
  if (c.ctx === 'mytasks') f.assignee = D().me;
  mutate(() => createTask(f));
  setTimeout(() => $('#composer-in')?.focus(), 0);
};
KEY.commitTitle = el => DBL._commitTitle(el);
DBL.editTitle = el => {
  const row = el.closest('[data-task-row]');
  if (!row) return;
  S.ui.drawer = null;
  S.ui.editCell = { id: row.dataset.taskRow, f: 'title' };
  render();
  const i = $('#edit-title');
  if (i) {
    i.focus();
    i.select();
  }
};
DBL._commitTitle = el => {
  const c = S.ui.editCell;
  if (!c) return;
  S.ui.editCell = null;
  const v = el.value.trim();
  if (v && v !== task(c.id).title) updateTask(c.id, { title: v });
  else render();
};
DBL.editCell = el => {
  S.ui.drawer = null;
  S.ui.editCell = { id: el.dataset.id || el.closest('[data-id]').dataset.id, f: el.dataset.f };
  render();
  const i = $('#edit-cell');
  if (i) {
    i.focus();
    i.select();
  }
};
A.editCell = el => DBL.editCell(el);
KEY.commitCell = el => {
  const c = S.ui.editCell;
  if (!c) return;
  S.ui.editCell = null;
  const v = el.value.trim();
  if (c.f === 'title' && !v) {
    render();
    return;
  }
  updateTask(c.id, { [c.f]: v || null });
};
BLUR.commitCell = el => KEY.commitCell(el);
BLUR.commitTitle = el => DBL._commitTitle(el);
BLUR.commitDrawerTitle = el => {
  const t = task(el.dataset.id);
  const v = el.value.trim();
  if (t && v && v !== t.title) updateTask(t.id, { title: v });
};
BLUR.quickTaskDesc = el => {
  const t = task(el.dataset.id);
  const v = el.value.trim();
  if (t && v !== (t.desc || '')) updateTask(t.id, { desc: v });
};
KEY.blur = el => el.blur();

/* subtasks */
A.toggleSub = el => {
  const t = task(el.dataset.id);
  const s = t.subtasks.find(x => x.id === el.dataset.sid);
  if (!s.done) fxSet({ done: s.id });
  mutate(() => {
    s.done = !s.done;
    logAct(s.done ? 'completed subtask on' : 'reopened subtask on', t, `“${s.title}”`);
  });
};
A.rmSub = el => {
  const t = task(el.dataset.id);
  mutate(() => {
    t.subtasks = t.subtasks.filter(x => x.id !== el.dataset.sid);
  });
};
KEY.addSub = el => {
  const t = task(el.dataset.id);
  const v = el.value.trim();
  if (!v) return;
  const nid = uid('s');
  fxSet({ added: nid });
  mutate(() => {
    t.subtasks.push({ id: nid, title: v, done: false });
    logAct('added subtask to', t, `“${v}”`);
  });
  setTimeout(() => $('#d-sub')?.focus(), 0);
};
A.expandRow = el => {
  S.ui.openTasks[el.dataset.id] = !S.ui.openTasks[el.dataset.id];
  render();
};

/* attachments */
A.rmAttach = el => {
  const t = task(el.dataset.id);
  const f = t.attachments.find(a => a.id === el.dataset.aid);
  mutate(() => {
    t.attachments = t.attachments.filter(a => a.id !== el.dataset.aid);
    logAct('removed a file from', t);
  });
  toast(`Removed ${f.name}`);
};
A.filePreview = el => {
  const t = task(el.dataset.tid);
  const f = t.attachments.find(a => a.id === el.dataset.aid);
  openModal({ type: 'filePreview', file: f, tid: t.id });
};
A.previewFile = el => {
  const f = D().files.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  if (f) openModal({ type: 'filePreview', file: f, tid: f.task });
};
export async function handleFiles(files, ctx) {
  if (!files || !files.length) return;
  if (S.ui.offline) {
    toast("Upload failed — you're offline.", { kind: 'err', action: 'Try again', onAction: () => {} });
    return;
  }
  S.ui.uploads = S.ui.uploads || [];
  const fileList = [...files];
  for (const file of fileList) {
    let finalUrl = null;
    let finalName = file.name;
    let finalType = fileType(file.name);
    let finalSize = fsize(file.size);

    if (file.type && file.type.startsWith('image/')) {
      try {
        finalUrl = await fileToWebP(file, 1200, 0.85);
        finalName = file.name.replace(/\.[^/.]+$/, '') + '.webp';
        finalType = 'img';
        const estBytes = Math.round((finalUrl.length * 3) / 4);
        finalSize = fsize(estBytes);
      } catch (err) {
        console.error('WebP error:', err);
      }
    }

    const up = { id: uid('u'), name: finalName, size: finalSize, project: ctx.project, task: ctx.task, pct: 0 };
    S.ui.uploads.push(up);
    const iv = setInterval(() => {
      up.pct = Math.min(100, up.pct + 25 + Math.round(Math.random() * 25));
      const bar = document.getElementById('upbar-' + up.id),
        pc = document.getElementById('upct-' + up.id);
      if (bar) bar.style.setProperty('--p', up.pct / 100);
      if (pc) pc.textContent = up.pct + '%';
      if (up.pct >= 100) {
        clearInterval(iv);
        S.ui.uploads = S.ui.uploads.filter(x => x !== up);
        const rec = { id: uid('f'), name: up.name, type: finalType, size: up.size, url: finalUrl, by: D().me, at: Date.now() };
        D().files.unshift({ ...rec, project: up.project, task: up.task || null });
        if (up.task) {
          const t = task(up.task);
          if (t) {
            t.attachments = t.attachments || [];
            t.attachments.push(rec);
            logAct('added a file to', t, up.name);
          }
        }
        save();
        render();
        toast(`Uploaded ${up.name}`);
      }
    }, 120);
  }
  render();
}
IN.uploadFiles = el => {
  handleFiles(el.files, { project: el.dataset.project, task: el.dataset.task });
  el.value = '';
};

/* comments */
IN.draft = el => {
  const id = el.dataset.id;
  S.ui.drafts[id] = el.value;
  const before = el.value.slice(0, el.selectionStart);
  const m = before.match(/(?:^|\s)@([A-Za-z]*)$/);
  const prev = JSON.stringify(S.ui.mention);
  S.ui.mention = m ? { tid: id, q: m[1] } : null;
  if (prev !== JSON.stringify(S.ui.mention)) render();
  if (el.dataset.autosize != null) autosize(el);
};
A.pickMention = el => {
  const id = el.dataset.id;
  const d = S.ui.drafts[id] || '';
  S.ui.drafts[id] = d.replace(/@([A-Za-z]*)$/, '@' + el.dataset.name + ' ');
  S.ui.mention = null;
  render();
  const ta = $('#d-cmt');
  if (ta) {
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }
};
A.insertAt = el => {
  const id = el.dataset.id;
  const d = S.ui.drafts[id] || '';
  S.ui.drafts[id] = d + (d && !d.endsWith(' ') ? ' @' : '@');
  S.ui.mention = { tid: id, q: '' };
  render();
  const ta = $('#d-cmt');
  if (ta) {
    ta.focus();
    ta.setSelectionRange(ta.value.length, ta.value.length);
  }
};
KEY.postComment = el => A.postComment(el);
A.postComment = el => {
  const id = el.dataset.id;
  const txt = (S.ui.drafts[id] || '').trim();
  if (!txt) {
    $('#d-cmt, #inbox-reply')?.focus();
    return;
  }
  const t = task(id);
  if (
    mutate(() => {
      D().comments.push({ id: uid('c'), task: id, by: D().me, at: Date.now(), text: txt, re: {} });
      logAct('commented on', t);
      S.ui.drafts[id] = '';
      S.ui.mention = null;
      S.ui.drawerTab = 'comments';
    })
  ) {
    if (S.ui.route === 'inbox') toast('Reply posted');
  }
};
A.delComment = el => {
  const c = D().comments.find(x => x.id === el.dataset.id);
  const snap = snapshot();
  mutate(() => {
    D().comments = D().comments.filter(x => x !== c);
  });
  toast('Comment deleted', { action: 'Undo', onAction: () => restore(snap) });
};
A.react = el => {
  const c = D().comments.find(x => x.id === el.dataset.id);
  const e = el.dataset.e;
  S.ui.pop = null;
  mutate(() => {
    c.re = c.re || {};
    const l = c.re[e] || [];
    c.re[e] = l.includes(D().me) ? l.filter(x => x !== D().me) : [...l, D().me];
  });
};

/* rich text description */
document.addEventListener('mousedown', e => {
  const b = e.target.closest('[data-cmd]');
  if (!b) return;
  e.preventDefault();
  const [cmd, arg] = b.dataset.cmd.split(':');
  if (cmd === 'createLink') {
    const s = String(getSelection());
    if (/^https?:\/\//.test(s)) document.execCommand('createLink', false, s);
    else toast('Select a URL starting with https:// to turn it into a link', { kind: 'info' });
  } else document.execCommand(cmd, false, arg ? `<${arg}>` : null);
  const ed = $('#d-desc');
  if (ed) {
    const t = task(ed.dataset.rte);
    t.desc = ed.innerHTML;
    save();
  }
});
document.addEventListener('input', e => {
  const ed = e.target.closest?.('[data-rte]');
  if (!ed) return;
  const t = task(ed.dataset.rte);
  if (t) {
    t.desc = ed.innerHTML;
    t.updated = Date.now();
    save();
  }
});

/* selection & bulk */
A.selRow = el => {
  const id = el.dataset.id;
  S.ui.sel.has(id) ? S.ui.sel.delete(id) : S.ui.sel.add(id);
  render();
};
A.selAll = el => {
  const ids = $$('[data-task-row]', el.closest('.tlist')).map(r => r.dataset.taskRow);
  const all = ids.every(i => S.ui.sel.has(i));
  ids.forEach(i => (all ? S.ui.sel.delete(i) : S.ui.sel.add(i)));
  render();
};
A.clearSel = () => {
  S.ui.sel.clear();
  render();
};
A.bulkSet = el => {
  const f = el.dataset.f;
  let v = el.dataset.v || null;
  const ids = [...S.ui.sel];
  S.ui.pop = null;
  if (mutate(() => ids.forEach(id => applyPatch(task(id), { [f]: v })))) toast(`Updated ${ids.length} task${ids.length > 1 ? 's' : ''}`);
};
A.bulkDelete = () => {
  const ids = [...S.ui.sel];
  confirmDlg({
    title: `Delete ${ids.length} task${ids.length > 1 ? 's' : ''}?`,
    body: 'The selected tasks, their subtasks, and comments will be permanently deleted.',
    ok: `Delete ${ids.length} task${ids.length > 1 ? 's' : ''}`,
    danger: true,
    run: () => {
      const snap = snapshot();
      if (mutate(() => deleteTasks(ids))) toast(`Deleted ${ids.length} tasks`, { action: 'Undo', onAction: () => restore(snap) });
    },
  });
};

/* views: sort, group, filters, columns */
A.sortBy = el => {
  const v = viewOf(el.dataset.key);
  const f = el.dataset.f;
  if (S.ui.justResized) return;
  v.sort = v.sort.f === f ? { f, dir: -v.sort.dir } : { f, dir: 1 };
  save();
  render();
};
A.setSort = el => {
  const v = viewOf(el.dataset.key);
  v.sort = { f: el.dataset.v, dir: v.sort.dir || 1 };
  S.ui.pop = null;
  save();
  render();
};
A.setSortDir = el => {
  viewOf(el.dataset.key).sort.dir = +el.dataset.v;
  save();
  render();
};
A.setGroup = el => {
  viewOf(el.dataset.key).group = el.dataset.v;
  S.ui.pop = null;
  save();
  render();
};
A.toggleGroup = el => {
  const gk = el.dataset.gk;
  S.ui.collapsedGroups[gk] = el.getAttribute('aria-expanded') === 'true';
  render();
};
A.setViewMode = el => {
  viewOf(el.dataset.key).mode = el.dataset.v;
  save();
  render();
};
A.toggleCol2 = el => {
  const v = viewOf(el.dataset.key);
  const c = el.dataset.v;
  v.hidden = v.hidden.includes(c) ? v.hidden.filter(x => x !== c) : [...v.hidden, c];
  save();
  render();
};
A.resetCols = el => {
  viewOf(el.dataset.key).colW = {};
  S.ui.pop = null;
  save();
  render();
};
IN.viewQ = el => {
  viewOf(el.dataset.key).q = el.value;
  render();
};
A.addFilter = el => {
  const v = viewOf(el.dataset.key);
  v.filters.push({ f: el.dataset.f, op: 'is', v: [] });
  if (S.ui.pop?.type === 'filter') S.ui.pop.edit = v.filters.length - 1;
  else {
    const r = el.getBoundingClientRect();
    S.ui.pop = { type: 'filter', key: el.dataset.key, x: r.left, y: r.bottom + 4, edit: v.filters.length - 1 };
  }
  save();
  render();
};
A.fEdit = el => {
  const p = S.ui.pop;
  p.edit = p.edit === +el.dataset.i ? null : +el.dataset.i;
  render();
};
A.fToggleVal = el => {
  const f = viewOf(el.dataset.key).filters[+el.dataset.i];
  const x = el.dataset.v;
  f.v = f.v.includes(x) ? f.v.filter(y => y !== x) : [...f.v, x];
  save();
  render();
};
A.rmFilter = el => {
  const v = viewOf(el.dataset.key);
  v.filters.splice(+el.dataset.i, 1);
  if (S.ui.pop && S.ui.pop.type === 'fvals') S.ui.pop = null;
  if (S.ui.pop?.type === 'filter') S.ui.pop.edit = null;
  save();
  render();
};
A.clearFilters = el => {
  const v = viewOf(el.dataset.key);
  v.filters = [];
  v.q = '';
  S.ui.pop = null;
  save();
  render();
};
IN.fField = el => {
  const f = viewOf(el.dataset.key).filters[+el.dataset.i];
  f.f = el.value;
  f.v = [];
  S.ui.pop.edit = +el.dataset.i;
  save();
  render();
};
IN.fOp = el => {
  viewOf(el.dataset.key).filters[+el.dataset.i].op = el.value;
  save();
  render();
};
A.saveView = el => {
  const k = 'p:' + el.dataset.id;
  openModal({ type: 'saveView', pid: el.dataset.id, nf: viewOf(k).filters.length });
};
A.saveViewSubmit = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  const name = $('#sv-name').value.trim() || 'Untitled view';
  const type = $('#sv-type').value;
  const sv = { id: uid('v'), project: m.pid, name, type, filters: JSON.parse(JSON.stringify(viewOf('p:' + m.pid).filters)) };
  D().savedViews.push(sv);
  save();
  S.ui.modals.pop();
  go('project', { id: m.pid, tab: 'v:' + sv.id }, { tab: true });
  toast(`Saved view “${name}”`);
};
A.renameView = el => {
  const v = D().savedViews.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  openModal({
    type: 'prompt',
    title: 'Rename view',
    label: 'View name',
    value: v.name,
    run: val => {
      if (val) {
        v.name = val;
        save();
      }
    },
  });
};
A.delView = el => {
  const v = D().savedViews.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  D().savedViews = D().savedViews.filter(x => x !== v);
  save();
  if (S.ui.params.tab === 'v:' + v.id) go('project', { id: v.project, tab: 'list' }, { tab: true });
  else render();
  toast(`Deleted view “${v.name}”`);
};

/* board column menu */
A.toggleCol = el => {
  delete S.ui.collapsedCols[el.dataset.ck];
  render();
};
A.colCollapse = el => {
  S.ui.collapsedCols[S.ui.pop.key + ':' + el.dataset.id] = true;
  S.ui.pop = null;
  render();
};
A.colAdd = el => {
  const key = S.ui.pop.key;
  const pid = projectFromKey(key);
  S.ui.pop = null;
  A.startComposer({ dataset: { ctx: key, group: el.dataset.id, gb: JSON.stringify({ status: el.dataset.id, ...(pid ? { project: pid } : {}) }) } });
};
export function colTasks(key, st) {
  const pid = projectFromKey(key);
  return (pid ? tasksOf(pid) : allTasks()).filter(t => t.status === st);
}
A.colDoneAll = el => {
  const ts = colTasks(S.ui.pop.key, el.dataset.id);
  S.ui.pop = null;
  if (!ts.length) {
    render();
    return;
  }
  const snap = snapshot();
  if (mutate(() => ts.forEach(t => applyPatch(t, { status: 'done' }))))
    toast(`Marked ${ts.length} tasks as done`, { action: 'Undo', onAction: () => restore(snap) });
};
A.colArchive = () => {
  const ts = colTasks(S.ui.pop.key, 'done');
  S.ui.pop = null;
  const snap = snapshot();
  if (
    mutate(() =>
      ts.forEach(t => {
        t.archived = true;
        t.archivedAt = Date.now();
      }),
    )
  )
    toast(`Archived ${ts.length} completed tasks`, { action: 'Undo', onAction: () => restore(snap) });
};
A.colSortPrio = el => {
  const ts = colTasks(S.ui.pop.key, el.dataset.id).sort((a, b) => PR[b.priority].w - PR[a.priority].w);
  const base = Math.min(...ts.map(t => t.order));
  S.ui.pop = null;
  mutate(() => ts.forEach((t, i) => (t.order = base + i * 0.001)));
};

/* calendar & timeline */
A.calNav = el => {
  const d = +el.dataset.d;
  const cur = parse(S.ui.calDate || iso(TODAY));
  if (d === 0) {
    S.ui.calDate = iso(TODAY);
    S.ui.calSelectedDate = iso(TODAY);
    S.ui.calAnimDir = null;
  } else if (!S.ui.calMode || S.ui.calMode === 'month') {
    const nextMonth = new Date(cur.getFullYear(), cur.getMonth() + d, 1);
    S.ui.calDate = iso(nextMonth);
    S.ui.calAnimDir = d > 0 ? 'next' : 'prev';
    const sel = parse(S.ui.calSelectedDate || iso(TODAY));
    const maxDays = new Date(nextMonth.getFullYear(), nextMonth.getMonth() + 1, 0).getDate();
    const targetDay = Math.min(sel.getDate(), maxDays);
    S.ui.calSelectedDate = iso(new Date(nextMonth.getFullYear(), nextMonth.getMonth(), targetDay));
  } else if (S.ui.calMode === 'week') {
    S.ui.calDate = iso(addD(cur, d * 7));
    S.ui.calAnimDir = d > 0 ? 'next' : 'prev';
  }
  render();
};
A.selectCalDay = el => {
  const d = el.dataset.date || el.dataset.id;
  if (!d) return;
  S.ui.pop = null;
  S.ui.calSelectedDate = d;

  const grid = el.closest('.cal-g');
  if (grid) {
    grid.querySelectorAll('.cday.selected').forEach(c => {
      c.classList.remove('selected');
      c.setAttribute('aria-selected', 'false');
    });
    el.classList.add('selected');
    el.setAttribute('aria-selected', 'true');

    // Smoothly glide the Excel cursor to target cell
    syncCalCursor(true);

    // Subtle cell pulse animation
    el.classList.remove('cday-pulse');
    void el.offsetWidth;
    el.classList.add('cday-pulse');

    // Smoothly crossfade and update Agenda
    const agenda = document.querySelector('.cal-day-agenda');
    if (agenda) {
      agenda.classList.add('switching');
      const projId = el.dataset.project || (S.ui.route === 'project' ? S.ui.params.id : null);
      const opt = { project: projId, events: true };
      const curTasks = projId ? tasksOf(projId) : allTasks();
      setTimeout(() => {
        agenda.innerHTML = renderAgendaHtml(d, opt, curTasks);
        agenda.classList.remove('switching');
      }, 70);
    }
  } else {
    render();
  }
};
A.tlToday = () => {
  const r = $('#tl-right');
  if (r) r.scrollTo({ left: Math.max(0, +$('.tl').dataset.tlToday - 160), behavior: 'smooth' });
};
IN.tlGroup = el => {
  S.ui.tlGroup = el.value;
  render();
};

/* projects */
IN.projQ = el => {
  S.ui.projQ = el.value;
  render();
};
IN.projStatus = el => {
  S.ui.projStatus = el.value;
  render();
};
IN.projSort = el => {
  S.ui.projSort = el.value;
  render();
};
IN.projTag = el => {
  S.ui.projTag = el.value;
  render();
};
A.clearProjFilters = () => {
  S.ui.projQ = '';
  S.ui.projStatus = 'all';
  S.ui.projTag = 'all';
  render();
};
A.openQuickTask = el => {
  const id = el?.dataset?.id;
  if (!task(id)) return;
  S.ui.pop = null;
  S.ui.drawer = null;
  const hasRect = typeof el?.getBoundingClientRect === 'function';
  const chipRect = hasRect ? el.getBoundingClientRect() : null;
  const cell = hasRect ? (el.closest?.('.cday') || el.closest?.('.cal-agenda-card') || el) : null;
  const cellRect = cell && typeof cell.getBoundingClientRect === 'function' ? cell.getBoundingClientRect() : null;

  openModal({
    type: 'quickTask',
    id,
    anchor: chipRect ? {
      left: chipRect.left,
      right: chipRect.right,
      top: chipRect.top,
      bottom: chipRect.bottom,
      width: chipRect.width,
      height: chipRect.height,
      cellLeft: cellRect?.left,
      cellRight: cellRect?.right,
      cellTop: cellRect?.top,
      cellBottom: cellRect?.bottom,
    } : null,
  });
};
A.toggleTaskDone = el => A.toggleDone(el);
A.newTaskForProj = el => {
  const pid = el.dataset.id;
  S.ui.pop = null;
  A.newTask({ dataset: { project: pid } });
};
A.newCalTask = el => {
  const due = el.dataset.id || el.dataset.date;
  S.ui.pop = null;
  A.newTask({ dataset: { due } });
};
A.newCalProject = el => {
  const due = el.dataset.id || el.dataset.date;
  S.ui.pop = null;
  A.newProject();
  if (due) S.ui.pform.due = due;
  render();
};
A.goProjectFromTask = el => {
  const pid = el.dataset.id;
  closeModal();
  if (pid) go('project', { id: pid, tab: S.prefs.defaultTab || 'overview' });
};
A.saveQuickTask = el => {
  const id = el.dataset.id;
  const t = task(id);
  if (t) {
    const modalEl = el.closest('.modal') || document.querySelector('.modal');
    if (modalEl) {
      const titleInput = modalEl.querySelector('input[data-blur="commitDrawerTitle"]');
      const descInput = modalEl.querySelector('textarea[data-blur="quickTaskDesc"]');
      const newTitle = titleInput?.value?.trim();
      const newDesc = descInput?.value?.trim();
      let changed = false;
      mutate(() => {
        if (newTitle && newTitle !== t.title) {
          t.title = newTitle;
          changed = true;
        }
        if (newDesc !== undefined && newDesc !== (t.desc || '')) {
          t.desc = newDesc;
          changed = true;
        }
      });
      if (changed) {
        saveTaskToCloud(t);
        flushCloudSync();
      }
    }
  }
  closeModal();
  toast('Tugas disimpan');
};
A.deleteQuickTask = el => {
  const id = el.dataset.id;
  closeModal();
  mutate(() => {
    deleteTasks([id]);
  });
  flushCloudSync();
  toast('Tugas dihapus');
};
A.newProject = () => {
  S.ui.pform = {
    name: '',
    desc: '',
    icon: 'trophy',
    color: 'indigo',
    image: null,
    team: me().team,
    lead: D().me,
    start: dOff(0),
    due: dOff(14),
    announce: '',
    tmpl: 'blank',
    tags: ['Webdev'],
    ui: '',
    ux: '',
    prototype: '',
    slide: '',
    proposal: '',
    website: '',
    guidebook: '',
    submission: '',
    group: '',
    social: '',
  };
  S.ui.errors = {};
  S.ui.pop = null;
  openModal({ type: 'project' });
};
A.editProject = el => {
  const p = proj(el.dataset.id);
  if (!p) return;
  S.ui.pop = null;
  const ui = p.links?.find(l => l.type === 'ui')?.url || '';
  const ux = p.links?.find(l => l.type === 'ux')?.url || '';
  const proto = p.links?.find(l => l.type === 'prototype' || l.label?.toLowerCase() === 'prototype')?.url || '';
  const slide = p.links?.find(l => l.type === 'slide')?.url || '';
  const proposal = p.links?.find(l => l.type === 'proposal')?.url || '';
  const web = p.links?.find(l => l.type === 'website')?.url || '';
  const gb = p.links?.find(l => l.type === 'guidebook')?.url || '';
  const sub = p.links?.find(l => l.type === 'submission')?.url || '';
  const grp = p.links?.find(l => l.type === 'group')?.url || '';
  const soc = p.links?.find(l => l.type === 'social')?.url || '';
  S.ui.pform = {
    name: p.name,
    desc: p.desc,
    icon: p.icon,
    color: p.color,
    image: p.image || null,
    team: p.team,
    lead: p.lead,
    start: p.start || '',
    due: p.due || '',
    announce: p.announce || '',
    tmpl: 'blank',
    tags: Array.isArray(p.tags) ? [...p.tags] : [],
    ui,
    ux,
    prototype: proto,
    slide,
    proposal,
    website: web,
    guidebook: gb,
    submission: sub,
    group: grp,
    social: soc,
  };
  S.ui.errors = {};
  openModal({ type: 'project', edit: p.id });
};
export function syncPformFromDom() {
  const f = S.ui.pform;
  if (!f) return;
  const nameEl = $('#p-name');
  if (nameEl) f.name = nameEl.value;
  const descEl = $('#p-desc');
  if (descEl) f.desc = descEl.value;
  const startEl = $('#p-start');
  if (startEl) f.start = startEl.value;
  const dueEl = $('#p-due');
  if (dueEl) f.due = dueEl.value;
  const annEl = $('#p-announce');
  if (annEl) f.announce = annEl.value;
  const uiEl = $('#p-link-ui');
  if (uiEl) f.ui = uiEl.value;
  const uxEl = $('#p-link-ux');
  if (uxEl) f.ux = uxEl.value;
  const protoEl = $('#p-link-prototype');
  if (protoEl) f.prototype = protoEl.value;
  const slideEl = $('#p-link-slide');
  if (slideEl) f.slide = slideEl.value;
  const propEl = $('#p-link-proposal');
  if (propEl) f.proposal = propEl.value;
  const webEl = $('#p-link-website');
  if (webEl) f.website = webEl.value;
  const gbEl = $('#p-link-guidebook');
  if (gbEl) f.guidebook = gbEl.value;
  const subEl = $('#p-link-submission');
  if (subEl) f.submission = subEl.value;
  const grpEl = $('#p-link-group');
  if (grpEl) f.group = grpEl.value;
  const socEl = $('#p-link-social');
  if (socEl) f.social = socEl.value;
}
IN.pformImageUpload = async el => {
  syncPformFromDom();
  const file = el.files && el.files[0];
  if (!file) return;
  try {
    const webpUrl = await cropToWebPSquare(file, 160, 0.9);
    S.ui.pform.image = webpUrl;
    render();
    toast('Logo berhasil dipasang (WebP)');
  } catch (err) {
    console.error(err);
    toast('Gagal memproses gambar logo', { kind: 'err' });
  }
};
A.pformClearImage = () => {
  syncPformFromDom();
  S.ui.pform.image = null;
  render();
};
A.openProjectLink = (el, e) => {
  if (e) {
    e.preventDefault();
    e.stopPropagation();
  }
  const url = el.getAttribute('href') || el.dataset.url;
  if (url) window.open(url, '_blank', 'noopener,noreferrer');
};
A.addProjectLink = el => {
  const pid = el.dataset.id;
  const p = proj(pid);
  if (!p) return;
  const presetType = el.dataset.type || '';
  const presetLabel = el.dataset.label || '';
  openModal({ type: 'projectLink', pid, presetType, presetLabel });
};
A.submitProjectLink = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  if (!m || m.type !== 'projectLink') return;
  const p = proj(m.pid);
  if (!p) {
    closeModal();
    return;
  }
  const labelInput = $('#pl-label');
  const urlInput = $('#pl-url');
  const typeInput = $('#pl-type');

  const label = (labelInput?.value || '').trim();
  let url = (urlInput?.value || '').trim();
  const type = typeInput?.value || 'other';

  if (!url || !label) {
    toast('Label and URL are required');
    return;
  }
  if (!/^https?:\/\//i.test(url)) {
    url = 'https://' + url;
  }

  p.links = p.links || [];
  const existingIdx = p.links.findIndex(
    l => (l.type === type && ['ui', 'ux', 'prototype', 'slide', 'proposal'].includes(type)) || (type === 'prototype' && l.label?.toLowerCase() === 'prototype'),
  );
  if (existingIdx >= 0) {
    p.links[existingIdx] = { id: p.links[existingIdx].id, type, label, url };
  } else {
    p.links.push({
      id: uid('l'),
      type,
      label,
      url,
    });
  }
  save();
  closeModal();
  toast('Link added');
  render();
};
A.removeProjectLink = el => {
  const pid = el.dataset.pid;
  const lid = el.dataset.lid;
  const p = proj(pid);
  if (!p || !p.links) return;
  p.links = p.links.filter(l => l.id !== lid);
  save();
  toast('Link removed');
  render();
};
IN.pform = el => {
  S.ui.pform[el.dataset.f] = el.value;
  if (el.dataset.f === 'name' && S.ui.errors.pname && el.value.trim()) {
    S.ui.errors.pname = null;
    render();
  }
};
A.pformSet = el => {
  syncPformFromDom();
  S.ui.pform[el.dataset.f] = el.dataset.v;
  if (el.dataset.f === 'tmpl') {
    const t = TEMPLATES.find(x => x.id === el.dataset.v);
    if (t && S.ui.pform.icon === 'folder') S.ui.pform.icon = t.icon === 'file' ? 'folder' : t.icon;
  }
  render();
};
export function makeKey(name) {
  let k = name
    .split(/\s+/)
    .map(w => w[0] || '')
    .join('')
    .toUpperCase()
    .replace(/[^A-Z]/g, '')
    .slice(0, 3);
  if (k.length < 2)
    k =
      name
        .replace(/[^A-Za-z]/g, '')
        .slice(0, 3)
        .toUpperCase() || 'PRJ';
  while (D().projects.some(p => p.key === k)) k += 'X';
  return k;
}
export function createProject(f, tmplId) {
  const p = {
    id: f.id && isUuid(f.id) ? f.id : uuid(),
    key: makeKey(f.name),
    name: f.name,
    icon: f.icon,
    color: f.color,
    image: f.image || null,
    status: 'planning',
    team: f.team,
    lead: f.lead,
    start: f.start || dOff(0),
    due: f.due || dOff(30),
    announce: f.announce || null,
    fav: false,
    members: [...new Set([D().me, f.lead])],
    tags: Array.isArray(f.tags) ? [...f.tags] : [],
    links: f.links || [],
    desc: f.desc || 'No description yet.',
    milestones: [],
    last: 0,
  };
  D().projects.push(p);
  D().projOrder.unshift(p.id);
  D().activity.unshift({ id: uid('a'), by: D().me, verb: 'created project', task: null, project: p.id, at: Date.now(), extra: '' });
  const tm = TEMPLATES.find(t => t.id === tmplId);
  (tm?.tasks || []).forEach((title, i) =>
    createTask({
      project: p.id,
      title,
      status: i === 0 ? 'todo' : 'backlog',
      assignee: i === 0 ? D().me : null,
      priority: i === 0 ? 'high' : 'medium',
      due: dOff(5 + i * 5),
      start: dOff(i * 5),
    }),
  );
  return p;
}
IN.pformTagSelect = el => {
  syncPformFromDom();
  if (el.value === '__custom__') {
    const val = prompt('Masukkan nama tag proyek baru:');
    if (val && val.trim()) {
      S.ui.pform.tags = [val.trim()];
    }
  } else if (el.value) {
    S.ui.pform.tags = [el.value];
  } else {
    S.ui.pform.tags = [];
  }
  render();
};
A.submitProject = () => {
  syncPformFromDom();
  const m = S.ui.modals[S.ui.modals.length - 1];
  const f = S.ui.pform;
  f.name = ($('#p-name')?.value || f.name || '').trim();
  f.desc = $('#p-desc')?.value || f.desc || '';
  if (!f.name) {
    S.ui.errors.pname = 'Beri nama untuk proyek';
    render();
    $('#p-name')?.focus();
    return;
  }

  const uiUrl = (f.ui || $('#p-link-ui')?.value || '').trim();
  const uxUrl = (f.ux || $('#p-link-ux')?.value || '').trim();
  const protoUrl = (f.prototype || $('#p-link-prototype')?.value || '').trim();
  const slideUrl = (f.slide || $('#p-link-slide')?.value || '').trim();
  const propUrl = (f.proposal || $('#p-link-proposal')?.value || '').trim();
  const webUrl = (f.website || $('#p-link-website')?.value || '').trim();
  const gbUrl = (f.guidebook || $('#p-link-guidebook')?.value || '').trim();
  const subUrl = (f.submission || $('#p-link-submission')?.value || '').trim();
  const grpUrl = (f.group || $('#p-link-group')?.value || '').trim();
  const socUrl = (f.social || $('#p-link-social')?.value || '').trim();

  const collectedLinks = [];
  if (uiUrl) collectedLinks.push({ id: uid('l'), type: 'ui', label: 'Desain UI', url: uiUrl.startsWith('http') ? uiUrl : 'https://' + uiUrl });
  if (uxUrl) collectedLinks.push({ id: uid('l'), type: 'ux', label: 'Riset dan UX', url: uxUrl.startsWith('http') ? uxUrl : 'https://' + uxUrl });
  if (protoUrl) collectedLinks.push({ id: uid('l'), type: 'prototype', label: 'Prototype', url: protoUrl.startsWith('http') ? protoUrl : 'https://' + protoUrl });
  if (slideUrl) collectedLinks.push({ id: uid('l'), type: 'slide', label: 'Slide Presentasi', url: slideUrl.startsWith('http') ? slideUrl : 'https://' + slideUrl });
  if (propUrl) collectedLinks.push({ id: uid('l'), type: 'proposal', label: 'Proposal dan Laporan', url: propUrl.startsWith('http') ? propUrl : 'https://' + propUrl });
  if (webUrl) collectedLinks.push({ id: uid('l'), type: 'website', label: 'Website Lomba', url: webUrl.startsWith('http') ? webUrl : 'https://' + webUrl });
  if (gbUrl) collectedLinks.push({ id: uid('l'), type: 'guidebook', label: 'Buku Panduan', url: gbUrl.startsWith('http') ? gbUrl : 'https://' + gbUrl });
  if (subUrl) collectedLinks.push({ id: uid('l'), type: 'submission', label: 'Formulir Pengumpulan', url: subUrl.startsWith('http') ? subUrl : 'https://' + subUrl });
  if (grpUrl) collectedLinks.push({ id: uid('l'), type: 'group', label: 'Grup Koordinasi', url: grpUrl.startsWith('http') ? grpUrl : 'https://' + grpUrl });
  if (socUrl) collectedLinks.push({ id: uid('l'), type: 'social', label: 'Media Sosial Panitia', url: socUrl.startsWith('http') ? socUrl : 'https://' + socUrl });

  if (m.edit) {
    const existingP = proj(m.edit);
    const knownTypes = ['ui', 'ux', 'prototype', 'slide', 'proposal', 'website', 'guidebook', 'submission', 'group', 'social', '__tags_meta__', '__image_meta__', '__announce_meta__'];
    const customLinks = (existingP?.links || []).filter(l => !knownTypes.includes(l.type) && l.label?.toLowerCase() !== 'prototype');
    collectedLinks.push(...customLinks);
  }

  f.links = collectedLinks;

  if (m.edit) {
    const p = proj(m.edit);
    if (
      mutate(() =>
        Object.assign(p, {
          name: f.name,
          desc: f.desc,
          icon: f.icon,
          color: f.color,
          image: f.image !== undefined ? f.image : p.image || null,
          team: f.team,
          lead: f.lead,
          start: f.start || null,
          due: f.due || null,
          announce: f.announce || null,
          tags: Array.isArray(f.tags) ? [...f.tags] : [],
          members: [...new Set([...p.members, f.lead])],
          links: collectedLinks,
        }),
      )
    ) {
      saveProjectToCloud(p);
      flushCloudSync();
      S.ui.modals.pop();
      render();
      toast('Proyek berhasil diperbarui');
    }
    return;
  }
  let p;
  if (
    !mutate(() => {
      p = createProject(f, f.tmpl);
    })
  )
    return;
  saveProjectToCloud(p);
  flushCloudSync();
  S.ui.modals.pop();
  go('project', { id: p.id, tab: 'overview' });
  toast(`Berhasil membuat ${p.name}`);
};
A.dupProject = el => {
  const p = proj(el.dataset.id);
  S.ui.pop = null;
  let n;
  mutate(() => {
    n = createProject({ ...p, name: p.name + ' copy' }, 'blank');
    tasksOf(p.id).forEach(t => createTask({ ...JSON.parse(JSON.stringify(t)), id: uid('t'), key: undefined, project: n.id, status: 'todo' }));
  });
  toast(`Duplicated ${p.name}`, { action: 'Open', onAction: () => go('project', { id: n.id }) });
};
A.archiveProject = el => {
  const p = proj(el.dataset.id);
  S.ui.pop = null;
  confirmDlg({
    title: `Archive ${p.name}?`,
    body: 'The project will be hidden from the sidebar and project lists. Tasks, files, and comments are kept, and you can restore it from Settings → Projects.',
    ok: 'Archive project',
    icon: 'archive',
    run: () => {
      const snap = snapshot();
      if (
        mutate(() => {
          p.archived = true;
          p.archivedAt = Date.now();
        })
      ) {
        if (S.ui.route === 'project' && S.ui.params.id === p.id) go('projects');
        toast(`Archived ${p.name}`, { action: 'Undo', onAction: () => restore(snap) });
      }
    },
  });
};
A.restoreProject = el => {
  const p = proj(el.dataset.id);
  mutate(() => {
    p.archived = false;
    p.archivedAt = null;
  });
  toast(`Restored ${p.name}`);
};
A.delProject = el => {
  const p = proj(el.dataset.id);
  if (!p) return;
  S.ui.pop = null;
  const n = tasksOf(p.id).length;
  confirmDlg({
    title: `Delete ${p.name}?`,
    body: `This permanently deletes the project and its <b>${n} task${n === 1 ? '' : 's'}</b>, files, and comments for everyone. This can't be undone.`,
    ok: 'Delete project',
    danger: true,
    typeName: p.name,
    run: async () => {
      const snap = snapshot();
      const projId = p.id;
      const projName = p.name;

      // 1. Batalkan pending sync agar tidak re-upsert project lama
      clearCloudSyncTimer();

      // 2. Tandai di deletedProjects agar tidak pernah muncul lagi jika fetch dari cloud
      D().deletedProjects = D().deletedProjects || [];
      if (!D().deletedProjects.includes(projId)) {
        D().deletedProjects.push(projId);
      }

      // 3. Hapus tasks terkait di lokal
      const ids = tasksOf(projId).map(t => t.id);
      D()
        .tasks.filter(t => t.project === projId)
        .forEach(t => ids.push(t.id));
      deleteTasks(ids);

      // 4. Hapus project, relasi, dan aktivitas di lokal
      D().projects = (D().projects || []).filter(x => x.id !== projId);
      D().projOrder = (D().projOrder || []).filter(x => x !== projId);
      D().files = (D().files || []).filter(f => f.project !== projId);
      D().activity = (D().activity || []).filter(a => a.project !== projId && a.project_id !== projId);

      // 5. Simpan instan & sinkron ke localStorage
      save(true);
      render();

      if (S.ui.route === 'project' && S.ui.params.id === projId) {
        go('projects');
      }
      toast(`Deleted ${projName}`, { action: 'Undo', onAction: () => restore(snap) });

      // 6. Hapus permanen di Supabase Cloud (tuntas dengan await)
      await deleteProjectFromCloud(projId);
    },
  });
};
A.requestAccess = el => {
  const p = proj(el.dataset.id);
  toast(`Access requested. We'll notify you when ${mem(p?.lead)?.name || 'the owner'} responds.`);
};

/* sharing & invites */
A.share = el => {
  const id = el.dataset.id || curProjectId();
  S.ui.shareQ = '';
  S.ui.pop = null;
  openModal({ type: 'share', id });
};
IN.shareQ = el => {
  S.ui.shareQ = el.value;
  render();
};
A.shareAdd = el => {
  const p = proj(el.dataset.id);
  const m = mem(el.dataset.mid);
  mutate(() => {
    p.members.push(m.id);
  });
  S.ui.shareQ = '';
  render();
  toast(`${m.name} can now edit ${p.name}`);
};
A.shareInvite = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  const p = proj(m.id);
  const v = ($('#share-in')?.value || '').trim();
  const perm = $('#share-perm')?.value;
  if (!v) {
    $('#share-in')?.focus();
    return;
  }
  const ex = D().members.find(x => x.email.toLowerCase() === v.toLowerCase() || x.name.toLowerCase() === v.toLowerCase());
  if (ex) {
    if (!p.members.includes(ex.id))
      mutate(() => {
        p.members.push(ex.id);
        p.perms = p.perms || {};
        p.perms[ex.id] = perm;
      });
    S.ui.shareQ = '';
    render();
    toast(`Shared with ${ex.name}`);
    return;
  }
  if (!/^\S+@\S+\.\S+$/.test(v)) {
    toast('Enter a valid email address, like name@company.com', { kind: 'err' });
    return;
  }
  const nm = v
    .split('@')[0]
    .replace(/[._-]+/g, ' ')
    .replace(/\b\w/g, c => c.toUpperCase());
  mutate(() => {
    const id = uid('m');
    D().members.push({ id, name: nm, email: v, role: 'Guest', team: p.team, title: 'Guest', c: '#6B7280', status: 'invited', last: null, tz: '—' });
    p.members.push(id);
    p.perms = p.perms || {};
    p.perms[id] = perm;
  });
  S.ui.shareQ = '';
  render();
  toast(`Invitation sent to ${v}`);
};
IN.sharePerm = el => {
  const p = proj(el.dataset.id);
  const mid = el.dataset.mid;
  if (el.value === '__remove') {
    const snap = snapshot();
    mutate(() => {
      p.members = p.members.filter(x => x !== mid);
    });
    toast(`Removed ${mem(mid).name}`, { action: 'Undo', onAction: () => restore(snap) });
  } else {
    mutate(() => {
      p.perms = p.perms || {};
      p.perms[mid] = el.value;
    });
    toast(`${mem(mid).name}: ${el.value}`, { ms: 1800 });
  }
};
IN.shareAccess = el => {
  const p = proj(el.dataset.id);
  mutate(() => {
    p.access = el.value;
  });
};
A.invite = () => {
  S.ui.inviteDraft = '';
  S.ui.errors = {};
  S.ui.pop = null;
  openModal({ type: 'invite' });
};
A.submitInvite = () => {
  const raw = $('#inv-emails').value;
  S.ui.inviteDraft = raw;
  const role = $('#inv-role').value;
  const team = $('#inv-team').value;
  const list = raw
    .split(/[\s,;]+/)
    .map(s => s.trim())
    .filter(Boolean);
  const bad = list.filter(e => !/^\S+@\S+\.\S+$/.test(e));
  if (!list.length) {
    S.ui.errors.invite = 'Enter at least one email address';
    render();
    return;
  }
  if (bad.length) {
    S.ui.errors.invite = `${bad[0]} isn't a valid email address`;
    render();
    return;
  }
  loadingBtn('inv-submit', 600, () => {
    if (
      !mutate(() =>
        list.forEach(e => {
          if (!D().members.some(m => m.email === e))
            D().members.push({
              id: uid('m'),
              name: e
                .split('@')[0]
                .replace(/[._-]+/g, ' ')
                .replace(/\b\w/g, c => c.toUpperCase()),
              email: e,
              role,
              team,
              title: role,
              c: '#6B7280',
              status: 'invited',
              last: null,
              tz: '—',
            });
        }),
      )
    )
      return;
    S.ui.modals.pop();
    S.ui.errors = {};
    render();
    toast(`${list.length} invitation${list.length > 1 ? 's' : ''} sent`);
  });
};
A.copyInviteLink = () => copy(`https://gr8rstudio.com/join/${D().ws.url}-7f3k2`, 'Invite link copied');
A.resendInvite = el => {
  S.ui.pop = null;
  render();
  toast(`Invite resent to ${mem(el.dataset.id).email}`);
};
A.viewProfile = el => go('member', { id: el.dataset.id });
A.assignToMember = el => {
  S.ui.pop = null;
  A.newTask({ dataset: { assignee: el.dataset.id } });
};
A.removeMember = el => {
  const m = mem(el.dataset.id);
  S.ui.pop = null;
  const n = allTasks().filter(t => t.assignee === m.id && t.status !== 'done').length;
  confirmDlg({
    title: `Remove ${m.name}?`,
    body: `${esc(m.name)} will lose access to ${esc(D().ws.name)} immediately.${n ? ` Their <b>${n} open task${n > 1 ? 's' : ''}</b> will become unassigned.` : ''}`,
    ok: 'Remove member',
    danger: true,
    icon: 'user-minus',
    run: () => {
      const snap = snapshot();
      if (
        mutate(() => {
          D().members = D().members.filter(x => x !== m);
          D().tasks.forEach(t => {
            if (t.assignee === m.id) t.assignee = null;
          });
          D().projects.forEach(p => (p.members = p.members.filter(x => x !== m.id)));
        })
      ) {
        if (S.ui.route === 'member') go('members');
        toast(`Removed ${m.name}`, { action: 'Undo', onAction: () => restore(snap) });
      }
    },
  });
};
IN.memQ = el => {
  S.ui.memQ = el.value;
  render();
};
IN.actWho = el => {
  S.ui.actWho = el.value;
  render();
};

/* files */
IN.fileQ = el => {
  S.ui.fileQ = el.value;
  render();
};
IN.fileType = el => {
  S.ui.fileType = el.value;
  render();
};
IN.fileSort = el => {
  S.ui.fileSort = el.value;
  render();
};
A.renameFile = el => {
  const f = D().files.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  openModal({
    type: 'prompt',
    title: 'Rename file',
    label: 'File name',
    value: f.name,
    run: v => {
      if (v)
        mutate(() => {
          f.name = v;
          f.type = fileType(v);
        });
    },
  });
};
A.dupFile = el => {
  const f = D().files.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  mutate(() => {
    const i = D().files.indexOf(f);
    D().files.splice(i + 1, 0, { ...f, id: uid('f'), name: f.name.replace(/(\.[^.]+)$/, ' copy$1'), at: Date.now(), by: D().me });
  });
  toast('File duplicated');
};
A.delFile = el => {
  const f = D().files.find(x => x.id === el.dataset.id);
  S.ui.pop = null;
  confirmDlg({
    title: 'Delete file?',
    body: `<b>${esc(f.name)}</b> will be removed from the project${f.task ? ' and its task' : ''}.`,
    ok: 'Delete file',
    danger: true,
    run: () => {
      const snap = snapshot();
      if (
        mutate(() => {
          D().files = D().files.filter(x => x !== f);
          if (f.task && task(f.task)) task(f.task).attachments = task(f.task).attachments.filter(a => a.name !== f.name);
        })
      )
        toast(`Deleted ${f.name}`, { action: 'Undo', onAction: () => restore(snap) });
    },
  });
};

/* inbox & notifications */
A.selNotif = el => {
  const n = D().notifs.find(x => x.id === el.dataset.id);
  n.read = true;
  S.ui.inboxSel = n.id;
  save();
  render();
};
A.toggleRead = el => {
  const n = D().notifs.find(x => x.id === el.dataset.id);
  n.read = !n.read;
  save();
  render();
};
A.markAllRead = () => {
  const n = D().notifs.filter(x => !x.read).length;
  D().notifs.forEach(x => (x.read = true));
  save();
  render();
  if (n) toast("You're all caught up.");
};
A.toggleUnreadOnly = () => {
  S.ui.inboxUnread = !S.ui.inboxUnread;
  render();
};
A.openNotif = el => {
  const n = D().notifs.find(x => x.id === el.dataset.id);
  n.read = true;
  save();
  if (n.task) A.openTask({ dataset: { id: n.task } });
  else if (n.project) go('project', { id: n.project, tab: 'overview' });
};

/* search & palette */
A.openPalette = () => {
  S.ui.palOpener = focusKey(document.activeElement);
  S.ui.palette = { q: '', mode: 'cmd', scope: 'all', hl: 0 };
  S.ui.pop = null;
  render();
};
A.openSearch = () => {
  S.ui.palOpener = focusKey(document.activeElement);
  S.ui.palette = { q: '', mode: 'search', scope: 'all', hl: 0 };
  S.ui.pop = null;
  S.ui.mnav = false;
  render();
};
A.closePalette = () => {
  S.ui.palette = null;
  render();
};
A.palScope = el => {
  S.ui.palette.scope = el.dataset.v;
  S.ui.palette.hl = 0;
  render();
  $('#pal-in')?.focus();
};
IN.palQ = el => {
  S.ui.palette.q = el.value;
  S.ui.palette.hl = 0;
  render();
};
A.palRun = el => {
  const it = S.ui.palette?._flat?.[+el.dataset.i];
  if (!it) return;
  S.ui.palette = null;
  render();
  it.run();
};
IN.searchQ = el => {
  S.ui.searchQ = el.value;
  render();
};
A.setSearch = el => {
  S.ui.searchQ = el.dataset.q;
  render();
  $('#search-page-q')?.focus();
};

/* workspace, account, prototype controls */
A.switchWs = el => {
  const w = D().workspaces.find(x => x.id === el.dataset.v);
  S.ui.pop = null;
  D().ws = { name: w.name, url: w.name.toLowerCase().replace(/[^a-z0-9]+/g, ''), c: w.c, brand: !!w.brand };
  save();
  go(S.prefs.home || 'calendar');
  toast(`Switched to ${w.name}`);
};
A.newWorkspace = () => {
  S.ui.pop = null;
  S.ui.auth = 'onboarding';
  S.ui.onb = 1;
  S.ui.onbData.ws = '';
  S.ui.onbData.url = '';
  render();
};
A.signOut = async () => {
  S.ui.pop = null;
  S.ui.palette = null;
  S.ui.drawer = null;
  S.ui.modals = [];
  await signOut();
  clearUserSession();
  S.ui.auth = 'login';
  S.ui.errors = {};
  render();
  toast('Berhasil keluar');
};
A.shortcuts = () => {
  S.ui.pop = null;
  S.ui.palette = null;
  openModal({ type: 'shortcuts' });
};
A.startOnboarding = () => {
  S.ui.pop = null;
  S.ui.auth = 'onboarding';
  S.ui.onb = 0;
  render();
};
A.toggleOffline = () => {
  S.ui.offline = !S.ui.offline;
  S.ui.pop = null;
  render();
  toast(S.ui.offline ? 'Offline mode on — edits will fail to save' : 'Back online', { kind: S.ui.offline ? 'err' : 'ok' });
};
A.retryOnline = el => {
  el.classList.add('is-loading');
  setTimeout(() => {
    S.ui.offline = false;
    render();
    toast('Reconnected. All changes are synced.');
  }, 700);
};
A.resetDemo = () => {
  S.ui.pop = null;
  confirmDlg({
    title: 'Reset akun lokal?',
    body: 'Semua cache lokal di browser ini akan dibersihkan.',
    ok: 'Reset',
    danger: true,
    icon: 'rotate-ccw',
    run: () => {
      clearUserSession();
      S.ui.auth = 'login';
      render();
      toast('Cache lokal berhasil dibersihkan');
    },
  });
};
A.toastInfo = el => toast(el.dataset.msg, { kind: 'info' });
A.demoToast = el => {
  const v = el.dataset.v;
  if (v === 'err') toast("Your changes couldn't be saved.", { kind: 'err', action: 'Try again', onAction: () => toast('Saved') });
  else if (v === 'retry') {
    toast('Retrying…', { kind: 'info', ms: 1200 });
    setTimeout(() => toast('Loaded successfully'), 1300);
  } else toast('Moved “Create homepage wireframes” to Review', { action: 'Undo', onAction: () => toast('Undone', { kind: 'info' }) });
};
A.demoConfirm = () =>
  confirmDlg({
    title: 'Archive Marketing Website?',
    body: 'The project will be hidden from the sidebar. You can restore it any time.',
    ok: 'Archive project',
    icon: 'archive',
    run: () => toast('This was a preview — nothing was archived', { kind: 'info' }),
  });
A.demoLoad = el => {
  el.classList.add('is-loading');
  setTimeout(() => {
    el.classList.remove('is-loading');
    toast('Loaded');
  }, 1400);
};
A.reloadPage = () => {
  S.ui.loading = true;
  render();
  setTimeout(() => {
    S.ui.loading = false;
    render();
  }, 1400);
};

/* modals */
A.closeModal = () => closeModal();
A.closeModalBg = (el, e) => {
  if (e.target === el) closeModal();
};
A.confirmOk = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  if (m.typeName && (S.ui.confirmText || '').trim().toLowerCase() !== m.typeName.trim().toLowerCase()) return;
  S.ui.modals.pop();
  S.ui.confirmText = '';
  render();
  m.run && m.run();
};
IN.confirmText = el => {
  S.ui.confirmText = el.value;
  const m = S.ui.modals[S.ui.modals.length - 1];
  const b = $('.modal:last-of-type [data-a="confirmOk"]') || $$('[data-a="confirmOk"]').pop();
  if (b && m) {
    const isMatch = !m.typeName || el.value.trim().toLowerCase() === m.typeName.trim().toLowerCase();
    b.disabled = !isMatch;
  }
};
A.promptSubmit = () => {
  const m = S.ui.modals[S.ui.modals.length - 1];
  const v = $('#prompt-in').value.trim();
  S.ui.modals.pop();
  render();
  m.run(v);
};
IN.noop = () => {};

/* settings */
IN.prefToggle = el => {
  S.prefs[el.dataset.k] = el.checked;
  save();
};
IN.npToggle = el => {
  D().notifPrefs[el.dataset.k] = el.checked;
  save();
  toast('Notification preferences saved', { ms: 1500 });
};
IN.prefSel = el => {
  const k = el.dataset.k;
  S.prefs[k] = k === 'weekStart' ? +el.value : el.value;
  save();
  render();
  toast('Preference saved', { ms: 1500 });
};
A.wsColor = el => {
  D().ws.c = el.dataset.v;
  save();
  render();
};
A.saveWorkspace = () => {
  const n = $('#ws-name').value.trim();
  const u = $('#ws-url')
    .value.trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-');
  if (!n) {
    toast("Workspace name can't be empty", { kind: 'err' });
    return;
  }
  loadingBtn('ws-save', 600, () => {
    if (
      mutate(() => {
        const old = D().ws.name;
        D().ws.name = n;
        D().ws.url = u || D().ws.url;
        const w = D().workspaces.find(x => x.name === old);
        if (w) w.name = n;
      })
    )
      toast('Workspace settings saved');
  });
};
A.delWorkspace = () =>
  confirmDlg({
    title: `Delete ${D().ws.name}?`,
    body: 'Every project, task, file, and comment in this workspace will be permanently deleted for all members.',
    ok: 'Delete workspace',
    danger: true,
    typeName: D().ws.name,
    run: () => {
      clearUserSession();
      S.ui.auth = 'login';
      render();
      toast('Workspace berhasil dihapus');
    },
  });
A.avColor = el => {
  me().c = el.dataset.v;
  save();
  render();
};
A.saveProfile = async () => {
  const n = $('#pf-name').value.trim();
  if (!n) {
    S.ui.errors.pname2 = 'Masukkan nama lengkap Anda';
    render();
    return;
  }
  S.ui.errors.pname2 = null;
  const tt = $('#pf-title').value.trim();

  const btn = $('#pf-save');
  btn?.classList.add('is-loading');
  const { error } = await updateProfile({ name: n, title: tt });
  btn?.classList.remove('is-loading');

  if (error) {
    toast(error.message, { kind: 'err' });
    return;
  }

  mutate(() => {
    S.prefs.name = n;
    S.prefs.title = tt;
    if (me()) {
      me().name = n;
      me().title = tt;
    }
  });
  toast('Profil berhasil diperbarui');
};
IN.pwStrength = el => {
  S.ui.pwNew = el.value;
  const m = el.parentElement.querySelector('.row .strength')?.parentElement;
  const tmp = document.createElement('div');
  tmp.innerHTML = strengthMeter(el.value);
  if (m) m.replaceWith(tmp.firstElementChild || document.createTextNode(''));
  else if (tmp.firstElementChild) el.after(tmp.firstElementChild);
};
A.savePassword = async () => {
  const e = (S.ui.errors = {});
  const cur = $('#pw-cur')?.value || '',
    nw = $('#pw-new')?.value || '',
    cf = $('#pw-conf')?.value || '';
  S.ui.pwDone = false;
  if (!cur) e.pwCur = 'Masukkan password saat ini';
  if (nw.length < 10 || !/[0-9\W]/.test(nw)) e.pwNew = 'Minimal 10 karakter dengan kombinasi angka atau simbol';
  if (nw !== cf) e.pwConf = 'Password konfirmasi tidak cocok';
  if (Object.keys(e).length) {
    render();
    return;
  }

  const btn = $('#pw-save');
  btn?.classList.add('is-loading');
  const { error } = await updatePassword(nw);
  btn?.classList.remove('is-loading');

  if (error) {
    e.pwNew = error.message;
    render();
    return;
  }

  S.ui.pwDone = true;
  S.ui.pwNew = '';
  render();
  toast('Password berhasil diperbarui');
};
A.revokeSession = el => {
  mutate(() => {
    D().sessions = D().sessions.filter(s => s.id !== el.dataset.id);
  });
  toast('Session signed out');
};
A.revokeAll = () =>
  confirmDlg({
    title: 'Sign out of all other sessions?',
    body: "You'll stay signed in on this device. Other devices will need to sign in again.",
    ok: 'Sign out others',
    danger: true,
    icon: 'log-out',
    run: () => {
      mutate(() => {
        D().sessions = D().sessions.filter(s => s.cur);
      });
      toast('Signed out of other sessions');
    },
  });
A.setup2fa = () => {
  S.ui.tfaSetup = true;
  S.ui.errors = {};
  render();
};
A.cancel2fa = () => {
  S.ui.tfaSetup = false;
  render();
};
A.verify2fa = () => {
  const v = $('#tfa-code').value.trim();
  if (!/^\d{6}$/.test(v)) {
    S.ui.errors.tfa = 'Enter the 6-digit code from your app';
    render();
    return;
  }
  S.ui.errors = {};
  mutate(() => {
    D().tfa = true;
    S.ui.tfaSetup = false;
  });
  toast('Two-factor authentication enabled');
};
A.disable2fa = () =>
  confirmDlg({
    title: 'Turn off two-factor authentication?',
    body: 'Your account will be protected by your password only.',
    ok: 'Turn off',
    danger: true,
    icon: 'shield-off',
    run: () => {
      mutate(() => {
        D().tfa = false;
      });
      toast('Two-factor authentication turned off');
    },
  });
A.changePlan = el => {
  const v = el.dataset.v;
  const price = { Free: 0, Team: 12, Business: 24 }[v];
  confirmDlg({
    title: `${v === 'Free' ? 'Downgrade' : 'Upgrade'} to ${v}?`,
    body: `${D().members.length} members × $${price}/month = <b>$${D().members.length * price}/month</b>, prorated from today and billed to Visa ending 4242.`,
    ok: v === 'Free' ? 'Downgrade' : `Upgrade to ${v}`,
    icon: 'gem',
    run: () => {
      mutate(() => {
        D().plan = v;
      });
      toast(`You're now on the ${v} plan`);
    },
  });
};

/* auth */
A.auth = el => {
  S.ui.auth = el.dataset.v;
  S.ui.errors = {};
  S.ui.pwNew = '';
  render();
  setTimeout(() => $('.auth input')?.focus(), 20);
};
A.toggleShowPw = () => {
  const v = $('#l-pw')?.value;
  S.ui.showPw = !S.ui.showPw;
  render();
  const i = $('#l-pw');
  if (i) {
    i.value = v;
    i.focus();
  }
};
export const EMAIL_RE = /^\S+@\S+\.\S+$/;
export function enterApp(msg) {
  S.ui.auth = null;
  S.ui.errors = {};
  go(S.prefs.home || 'calendar');
  toast(msg);
}
A.doLogin = async () => {
  const e = (S.ui.errors = {});
  const em = ($('#l-email')?.value || '').trim(),
    pw = $('#l-pw')?.value || '';
  S.ui.af.email = em;
  if (!em) e.email = 'Masukkan alamat email Anda';
  else if (!EMAIL_RE.test(em)) e.email = 'Masukkan email yang valid';
  if (!pw) e.pw = 'Masukkan kata sandi Anda';
  if (Object.keys(e).length) {
    render();
    (e.email ? $('#l-email') : $('#l-pw'))?.focus();
    if (!e.email && $('#l-pw')) $('#l-pw').value = pw;
    return;
  }

  const btn = $('#login-btn');
  btn?.classList.add('is-loading');
  btn?.setAttribute('disabled', 'true');
  const { data, error } = await signIn({ email: em, password: pw });
  btn?.classList.remove('is-loading');
  btn?.removeAttribute('disabled');

  if (error) {
    e.login = error.message === 'Invalid login credentials' ? 'Email atau kata sandi salah' : error.message;
    render();
    const pwInput = $('#l-pw');
    if (pwInput) pwInput.value = pw;
    return;
  }

  if (data?.user) {
    const cloudData = await fetchAllUserData(data.user.id);
    applyUserSession(data.user, cloudData);
  }
  enterApp(`Berhasil masuk sebagai ${em}`);
};
A.socialAuth = async el => {
  const provider = el.dataset.v; // Google, Microsoft, Apple
  el.classList.add('is-loading');
  const { error } = await signInWithOAuth(provider);
  el.classList.remove('is-loading');
  if (error) {
    const isUnsup = error.message?.toLowerCase().includes('not enabled') || error.message?.toLowerCase().includes('unsupported provider');
    const msg = isUnsup
      ? `Provider ${provider} belum diaktifkan di Supabase Dashboard. Silakan gunakan form Email & Password di atas.`
      : error.message;
    toast(msg, { kind: 'err', ms: 6000 });
  }
};
A.doSignup = async () => {
  const e = (S.ui.errors = {});
  const nm = ($('#s-name')?.value || '').trim(),
    em = ($('#s-email')?.value || '').trim(),
    pw = $('#s-pw')?.value || '';
  S.ui.af.name = nm;
  S.ui.af.email = em;
  if (!nm) e.name = 'Masukkan nama lengkap Anda';
  if (!EMAIL_RE.test(em)) e.email = 'Masukkan email yang valid';
  if (pw.length < 10 || !/[0-9\W]/.test(pw)) e.pw = 'Gunakan minimal 10 karakter dengan kombinasi angka atau simbol';
  if (Object.keys(e).length) {
    render();
    if ($('#s-email')) $('#s-email').value = em;
    return;
  }

  const btn = $('#signup-btn');
  btn?.classList.add('is-loading');
  btn?.setAttribute('disabled', 'true');
  const { data, error } = await signUp({ email: em, password: pw, name: nm });
  btn?.classList.remove('is-loading');
  btn?.removeAttribute('disabled');

  if (error) {
    e.email = error.message;
    render();
    return;
  }

  // Jika akun langsung terkonfirmasi
  if (data?.session && data?.user) {
    applyUserSession(data.user, null);
    enterApp(`Selamat datang, ${nm || em}!`);
    return;
  }

  // Jika membutuhkan verifikasi email
  S.ui.auth = 'verify';
  startResend();
  render();
};
export function startResend() {
  S.ui.resendT = 30;
  clearInterval(startResend._i);
  startResend._i = setInterval(() => {
    S.ui.resendT--;
    const el = $('#resend-t');
    if (el) el.textContent = S.ui.resendT;
    if (S.ui.resendT <= 0) {
      clearInterval(startResend._i);
      if (S.ui.auth === 'verify') render();
    }
  }, 1000);
}
A.resend = async el => {
  if (el.dataset.v === 'verify') {
    startResend();
    render();
    const { error } = await resendVerification(S.ui.af.email);
    if (error) {
      toast(error.message, { kind: 'err' });
    } else {
      toast(`Email verifikasi dikirim ulang ke ${S.ui.af.email}`);
    }
  } else {
    const { error } = await resetPassword(S.ui.af.email);
    if (error) {
      toast(error.message, { kind: 'err' });
    } else {
      toast(`Tautan reset dikirim ke ${S.ui.af.email}`);
    }
  }
};
A.verified = async () => {
  const session = await getSession();
  if (session?.user) {
    const cloudData = await fetchAllUserData(session.user.id);
    applyUserSession(session.user, cloudData);
    enterApp(`Selamat datang, ${S.prefs.name || session.user.email}!`);
  } else {
    toast('Email belum diverifikasi. Silakan buka email Anda dan klik link konfirmasi.', { kind: 'info' });
  }
};
A.doForgot = async () => {
  const em = ($('#f-email')?.value || '').trim();
  S.ui.af.email = em;
  S.ui.errors = {};
  if (!EMAIL_RE.test(em)) {
    S.ui.errors.email = 'Masukkan alamat email yang valid';
    render();
    return;
  }
  const btn = $('#forgot-btn');
  btn?.classList.add('is-loading');
  const { error } = await resetPassword(em);
  btn?.classList.remove('is-loading');

  if (error) {
    S.ui.errors.email = error.message;
    render();
    return;
  }
  S.ui.auth = 'forgot-sent';
  render();
};
A.doReset = async () => {
  const a = $('#r-pw')?.value || '',
    b = $('#r-pw2')?.value || '';
  const e = (S.ui.errors = {});
  if (a.length < 10 || !/[0-9\W]/.test(a)) e.pw = 'Gunakan minimal 10 karakter dengan kombinasi angka atau simbol';
  if (a !== b) e.pw2 = 'Password konfirmasi tidak cocok';
  if (Object.keys(e).length) {
    render();
    return;
  }

  const btn = $('#reset-btn');
  btn?.classList.add('is-loading');
  const { error } = await updatePassword(a);
  btn?.classList.remove('is-loading');

  if (error) {
    e.pw = error.message;
    render();
    return;
  }
  S.ui.auth = 'reset-done';
  S.ui.pwNew = '';
  render();
};

/* onboarding */
A.onbSet = el => {
  S.ui.onbData[el.dataset.k] = el.dataset.v;
  if (el.dataset.k === 'tmpl') {
    const t = TEMPLATES.find(x => x.id === el.dataset.v);
    if (t && !S.ui.onbData.projTouched) S.ui.onbData.proj = t.name === 'Website' ? 'Website Launch' : t.name;
  }
  render();
};
IN.onbWs = el => {
  const o = S.ui.onbData;
  o.ws = el.value;
  if (!o.urlTouched)
    o.url = el.value
      .toLowerCase()
      .trim()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '');
  if (S.ui.errors.ws && el.value.trim()) S.ui.errors.ws = null;
  render();
};
IN.onbUrl = el => {
  S.ui.onbData.url = el.value.toLowerCase().replace(/[^a-z0-9-]+/g, '-');
  S.ui.onbData.urlTouched = true;
  render();
};
IN.onbProj = el => {
  S.ui.onbData.proj = el.value;
  S.ui.onbData.projTouched = true;
};
IN.onbInv = el => {
  const a = (S.ui.onbData.invites || '').split(',');
  a[+el.dataset.i] = el.value.trim();
  S.ui.onbData.invites = a.join(',');
};
A.onbBack = () => {
  S.ui.onb = Math.max(0, S.ui.onb - 1);
  render();
};
A.onbNext = el => {
  const o = S.ui.onbData;
  if (S.ui.onb === 1 && !o.ws.trim()) {
    S.ui.errors.ws = 'Name your workspace to continue';
    render();
    $('#o-ws')?.focus();
    return;
  }
  if (S.ui.onb === 3 && !o.proj.trim()) {
    toast('Give your project a name', { kind: 'err' });
    return;
  }
  if (S.ui.onb === 4 && el.dataset.skip) o.invites = '';
  if (S.ui.onb === 4 && !el.dataset.skip) {
    const bad = (o.invites || '').split(',').filter(x => x && !EMAIL_RE.test(x));
    if (bad.length) {
      toast(`${bad[0]} isn't a valid email address`, { kind: 'err' });
      return;
    }
  }
  S.ui.onb++;
  render();
  setTimeout(() => $('.auth input')?.focus(), 20);
};
A.onbExit = () => {
  S.ui.auth = null;
  render();
};
A.onbFinish = () => {
  const o = S.ui.onbData;
  let p;
  mutate(() => {
    if (o.ws.trim()) {
      const c = ['#2F2E2A', '#5A67D8', '#23918A', '#C54B78'][D().workspaces.length % 4];
      D().ws = { name: o.ws.trim(), url: o.url || 'workspace', c };
      if (!D().workspaces.some(w => w.name === D().ws.name)) D().workspaces.push({ id: uid('w'), name: D().ws.name, c, plan: 'Free' });
    }
    S.prefs.defaultTab = { kanban: 'board', list: 'list', timeline: 'timeline' }[o.team] || 'board';
    const tm = TEMPLATES.find(t => t.id === o.tmpl) || TEMPLATES[2];
    p = createProject(
      {
        name: o.proj.trim() || tm.name,
        icon: tm.icon === 'file' ? 'folder' : tm.icon,
        color: 'indigo',
        team: me().team,
        lead: D().me,
        desc: `Created during setup from the ${tm.name} template.`,
      },
      tm.id,
    );
    (o.invites || '')
      .split(',')
      .filter(x => EMAIL_RE.test(x))
      .forEach(e =>
        D().members.push({
          id: uid('m'),
          name: e.split('@')[0].replace(/\b\w/g, c => c.toUpperCase()),
          email: e,
          role: 'Member',
          team: me().team,
          title: 'Member',
          c: '#6B7280',
          status: 'invited',
          last: null,
          tz: '—',
        }),
      );
  });
  S.ui.auth = null;
  go('project', { id: p.id, tab: S.prefs.defaultTab });
  toast(`Welcome to ${D().ws.name}`);
};

/* ---------- QUICK NOTES CRUD ---------- */
A.expandNoteComposer = () => {
  if (!S.ui.noteDraft) S.ui.noteDraft = { active: true, title: '', content: '', color: 'default', pinned: false };
  else S.ui.noteDraft.active = true;
  render();
  setTimeout(() => {
    const el = $('#note-draft-content') || $('#note-draft-title');
    el?.focus();
  }, 20);
};

A.closeNoteComposer = () => {
  if (S.ui.noteDraft) {
    S.ui.noteDraft.active = false;
    S.ui.noteDraft.title = '';
    S.ui.noteDraft.content = '';
  }
  render();
};

A.setNewNoteColor = el => {
  if (!S.ui.noteDraft) S.ui.noteDraft = { active: true, title: '', content: '', color: 'default', pinned: false };
  S.ui.noteDraft.color = el.dataset.c;
  render();
};

A.toggleNewNotePin = () => {
  if (!S.ui.noteDraft) S.ui.noteDraft = { active: true, title: '', content: '', color: 'default', pinned: false };
  S.ui.noteDraft.pinned = !S.ui.noteDraft.pinned;
  render();
};

A.saveNewNote = () => {
  const draft = S.ui.noteDraft || {};
  const title = ($('#note-draft-title')?.value ?? draft.title ?? '').trim();
  const content = ($('#note-draft-content')?.value ?? draft.content ?? '').trim();

  if (!title && !content) {
    toast('Catatan tidak boleh kosong', { kind: 'err' });
    return;
  }

  const newNote = {
    id: uid('n'),
    title,
    content,
    color: draft.color || 'default',
    pinned: !!draft.pinned,
    updatedAt: new Date().toISOString(),
  };

  mutate(() => {
    allNotes().unshift(newNote);
  });

  S.ui.noteDraft = { active: false, title: '', content: '', color: 'default', pinned: false };
  render();
  toast('Catatan baru disimpan');
};

A.openEditNote = (el, e) => {
  // Ignore if user clicked on an internal button (e.g. pin or palette or delete)
  if (e?.target?.closest('button:not([data-a="openEditNote"])')) return;
  const n = note(el.dataset.id);
  if (!n) return;
  openModal({ type: 'note', id: n.id });
};

A.saveEditNote = el => {
  const modal = S.ui.modals[S.ui.modals.length - 1];
  const id = el.dataset.id || modal?.id;
  const n = note(id);
  if (!n) return;

  const title = ($('#note-edit-title')?.value ?? n.title).trim();
  const content = ($('#note-edit-content')?.value ?? n.content).trim();

  if (!title && !content) {
    toast('Catatan tidak boleh kosong', { kind: 'err' });
    return;
  }

  mutate(() => {
    n.title = title;
    n.content = content;
    n.updatedAt = new Date().toISOString();
  });

  closeModal();
  toast('Catatan diperbarui');
};

A.togglePinNote = el => {
  const n = note(el.dataset.id);
  if (!n) return;
  mutate(() => {
    n.pinned = !n.pinned;
    n.updatedAt = new Date().toISOString();
  });
  toast(n.pinned ? 'Catatan disematkan' : 'Sematkan catatan dilepas');
};

A.setNoteColor = el => {
  const n = note(el.dataset.id);
  if (!n) return;
  mutate(() => {
    n.color = el.dataset.c;
    n.updatedAt = new Date().toISOString();
  });
  S.ui.pop = null;
  render();
};

A.deleteNote = el => {
  const n = note(el.dataset.id);
  if (!n) return;
  const notes = allNotes();
  const idx = notes.findIndex(x => x.id === n.id);
  if (idx === -1) return;

  if (S.ui.modals.length && S.ui.modals[S.ui.modals.length - 1]?.type === 'note') {
    closeModal();
  }
  S.ui.pop = null;
  const removed = notes[idx];

  mutate(() => {
    notes.splice(idx, 1);
    deleteNoteFromCloud(removed.id);
  });

  toast('Catatan dihapus', {
    action: 'Urungkan',
    onAction: () => {
      mutate(() => {
        notes.splice(idx, 0, removed);
      });
    },
  });
};

/* Notes input bindings */
IN.noteDraftTitle = el => {
  if (!S.ui.noteDraft) S.ui.noteDraft = { active: true, title: '', content: '', color: 'default', pinned: false };
  S.ui.noteDraft.title = el.value;
};

IN.noteDraftContent = el => {
  if (!S.ui.noteDraft) S.ui.noteDraft = { active: true, title: '', content: '', color: 'default', pinned: false };
  S.ui.noteDraft.content = el.value;
};

IN.noteEditTitle = el => {
  const modal = S.ui.modals[S.ui.modals.length - 1];
  const n = note(modal?.id);
  if (n) {
    n.title = el.value;
    n.updatedAt = new Date().toISOString();
    save();
  }
};

IN.noteEditContent = el => {
  const modal = S.ui.modals[S.ui.modals.length - 1];
  const n = note(modal?.id);
  if (n) {
    n.content = el.value;
    n.updatedAt = new Date().toISOString();
    save();
  }
};

IN.noteSearch = el => {
  S.ui.noteSearch = el.value;
  render();
};
