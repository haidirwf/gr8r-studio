/* =====================================================================
   OVERLAYS: modals, popovers, command palette
   ===================================================================== */
import { S } from '../core/store.js';
import { modalHtml } from './modals.js';
import { popHtml } from './popovers.js';
import { paletteHtml } from './palette.js';

export function renderLayer() {
  const u = S.ui;
  let h = '';
  u.modals.forEach((m, i) => {
    const en = u.fx.modal === i + 1;
    const isAnchored = m.anchor && m.type === 'quickTask';
    h += `<div class="scrim${en ? ' enter' : ''}${isAnchored ? ' scrim-anchored' : ''}" data-a="closeModal" style="z-index:${60 + i * 2}"></div><div class="modal-wrap${isAnchored ? ' modal-anchored-wrap' : ''}" data-a="closeModalBg" style="z-index:${61 + i * 2}">${en ? modalHtml(m).replace('class="modal ', 'class="modal enter ') : modalHtml(m)}</div>`;
  });
  if (u.palette) h += `<div class="scrim" data-a="closePalette" style="z-index:89"></div>${paletteHtml()}`;
  if (u.pop) h += popHtml(u.pop);
  return h;
}
