/* ---------- vocab ---------- */
export const STATUSES = [
  { id: 'backlog', name: 'Backlog' },
  { id: 'todo', name: 'To Do' },
  { id: 'progress', name: 'In Progress' },
  { id: 'review', name: 'Review' },
  { id: 'done', name: 'Done' },
];
export const ST = Object.fromEntries(STATUSES.map(s => [s.id, s]));
export const PRIOS = [
  { id: 'urgent', name: 'Urgent', w: 4 },
  { id: 'high', name: 'High', w: 3 },
  { id: 'medium', name: 'Medium', w: 2 },
  { id: 'low', name: 'Low', w: 1 },
  { id: 'none', name: 'No priority', w: 0 },
];
export const PR = Object.fromEntries(PRIOS.map(p => [p.id, p]));
export const LABELS = [
  { id: 'design', name: 'Design', c: 'var(--violet)' },
  { id: 'frontend', name: 'Frontend', c: 'var(--blue)' },
  { id: 'backend', name: 'Backend', c: 'var(--teal)' },
  { id: 'research', name: 'Research', c: 'var(--amber)' },
  { id: 'content', name: 'Content', c: 'var(--rose)' },
  { id: 'bug', name: 'Bug', c: 'var(--red)' },
  { id: 'qa', name: 'QA', c: 'var(--green)' },
  { id: 'growth', name: 'Growth', c: 'var(--orange)' },
];
export const LB = Object.fromEntries(LABELS.map(l => [l.id, l]));
export const PSTAT = {
  planning: { name: 'Planning', c: 'var(--gray)' },
  active: { name: 'In Progress', c: 'var(--blue)' },
  risk: { name: 'At Risk', c: 'var(--red)' },
  hold: { name: 'On Hold', c: 'var(--amber)' },
  waiting: { name: 'Menunggu Pengumuman', c: 'var(--violet)' },
  complete: { name: 'Completed', c: 'var(--green)' },
};
export const PCOLORS = {
  indigo: '#5A67D8',
  blue: '#3B82C4',
  violet: '#8662C9',
  teal: '#23918A',
  rose: '#C54B78',
  amber: '#C48A1E',
  green: '#3D8E5F',
  slate: '#6B7280',
};
export const TASK_COLORS = {
  default: { name: 'Default', c: '' },
  indigo: { name: 'Indigo', c: '#6366f1' },
  blue: { name: 'Biru', c: '#3b82f6' },
  cyan: { name: 'Cyan', c: '#06b6d4' },
  teal: { name: 'Teal', c: '#14b8a6' },
  emerald: { name: 'Hijau', c: '#10b981' },
  amber: { name: 'Amber', c: '#f59e0b' },
  orange: { name: 'Oranye', c: '#f97316' },
  rose: { name: 'Rose', c: '#f43f5e' },
  purple: { name: 'Ungu', c: '#a855f7' },
  pink: { name: 'Pink', c: '#ec4899' },
};
export const PICONS = [
  'globe',
  'smartphone',
  'megaphone',
  'rocket',
  'component',
  'building-2',
  'layout-grid',
  'palette',
  'code',
  'briefcase',
  'target',
  'layers',
  'zap',
  'heart',
  'folder',
  'sparkles',
];
export const LINK_ICONS = [
  'link',
  'palette',
  'layers',
  'play',
  'presentation',
  'file-text',
  'globe',
  'book-open',
  'send',
  'message-circle',
  'code',
  'folder',
  'camera',
  'video',
  'database',
  'star',
  'sparkles',
  'zap',
];
export const ROLES = ['Owner', 'Admin', 'Member', 'Guest'];
export const PROJECT_TAGS = [
  'Webdev',
  'UI/UX',
  'SKL',
  'Mobile',
  'Data Science',
  'Lomba',
  'Umum',
];
export const TEAMS_SEED = [
  { id: 'design', name: 'Design', icon: 'palette', c: '#8662C9', desc: 'Product design, brand, and research' },
  { id: 'eng', name: 'Engineering', icon: 'code', c: '#3B82C4', desc: 'Web, mobile, and platform engineering' },
  { id: 'mkt', name: 'Marketing', icon: 'megaphone', c: '#C54B78', desc: 'Campaigns, content, and growth' },
  { id: 'product', name: 'Product', icon: 'target', c: '#C48A1E', desc: 'Roadmap, planning, and QA' },
];
