// Zoom and pan of the diagram: only the viewBox of the svg changes, but label sizes depend on the zoom, so a new zoom redraws the text.
// The wheel zooms about the pointer, a drag or one finger pans, two fingers pinch about their centre, a double click goes home, and the
// view can be glided to a target or set from a saved zoom. It owns the view; the page gives it what it cannot know (the room covered by
// boxes, how to redraw text, what edit mode does with a drag) as hooks:
//
//   isSmall()           the layout for a small screen: a bigger margin, no boxes over the diagram
//   covered()           pixels at the left of the svg that boxes cover, which "home" keeps clear
//   relabel()           redraw the text (called at most once a frame)
//   scaled(scale)       the zoom changed: drawing units per screen pixel
//   changed()           the view changed in any way (for the address)
//   edit.grab(e, p)     a press in edit mode: true if it took a handle (the view then stays), p being the point in drawing units
//   edit.dblclick(e, p) a double click in edit mode: true if it was for a handle or a bend (the view then stays)
//
// state is the page's state: it reads model and editing, and keeps scale (drawing units per pixel now) and opening (the same in the
// opening view, which a saved zoom is measured from) there.
import { calm } from '../core/motion.js?v=31f966f';

export function createViewport({ svg, state, isSmall, covered, relabel, scaled, changed, edit }) {
  let view = null, from = null, moved = false, waiting = false, glides = 0;

  // at most once a frame, however many wheel events arrive in it
  function relabelSoon() {
    if (waiting || !state.model) return;
    waiting = true;
    requestAnimationFrame(() => { waiting = false; relabel(); });
  }

  const apply = () => {
    svg.setAttribute('viewBox', view.join(' '));
    const scale = +(1 / svg.getScreenCTM().a).toFixed(3);       // drawing units per screen pixel
    if (scale !== state.scale) {
      state.scale = scale;
      relabelSoon();
      scaled(scale);
    }
    changed();
  };
  const atXY = (x, y) => new DOMPoint(x, y).matrixTransform(svg.getScreenCTM().inverse());
  const at = e => atXY(e.clientX, e.clientY);

  // the whole diagram, centred in the room to the right of the summary and legend, at its natural size if that is larger
  function home(glide = false) {
    // the margin is more on a small screen, where the labels beyond the drawing would otherwise be cut off at the edge
    const box = svg.querySelector('.layer-network').getBBox(), margin = isSmall() ? 90 : 30;
    const room = covered();       // the room the boxes take on the left, which a small screen has none of: its cards are shut until asked for
    const free = svg.clientWidth - room;
    const width = box.width + 2 * margin, height = box.height + 2 * margin;
    const scale = Math.max(width / free, height / svg.clientHeight, 1);       // drawing units per screen pixel
    const w = svg.clientWidth * scale, h = svg.clientHeight * scale;
    const target = [box.x - margin - room * scale - (free * scale - width) / 2, box.y - margin - (h - height) / 2, w, h];
    state.opening = +scale.toFixed(3);       // what zooming is measured from
    if (glide && !calm()) return glideTo(target);
    glides++;
    view = target;
    svg.setAttribute('viewBox', view.join(' '));
    relabelSoon();
    apply();
  }

  // Moves the view to "target" over a quarter of a second, easing out; any wheel turn, drag or other move of the view ends it.
  // Not at all for readers who ask for less motion.
  function glideTo(target) {
    const start = view, began = performance.now(), mine = ++glides;
    const step = now => {
      if (mine !== glides) return;
      const t = Math.min(1, (now - began) / 250), eased = 1 - (1 - t) ** 3;
      view = t < 1 ? start.map((v, k) => v + (target[k] - v) * eased) : target;
      apply();
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  svg.addEventListener('wheel', e => {
    e.preventDefault();
    // in proportion to the scroll, about 13 % for one notch of a mouse wheel; a touchpad's small steps zoom gently
    const pixels = e.deltaMode === 1 ? 33 * e.deltaY : e.deltaY;      // some browsers count lines
    const p = at(e), s = Math.exp(0.0012 * Math.max(-100, Math.min(100, pixels)));
    glides++;
    view = [p.x - (p.x - view[0]) * s, p.y - (p.y - view[1]) * s, view[2] * s, view[3] * s];
    apply();
  }, { passive: false });

  // Fingers: one drags the view, two pinch it, zooming about their centre and following it as they move. The pointers down are
  // kept in "fingers"; "pinch" is the distance and centre of two of them at the last move.
  const fingers = new Map();
  let pinch = null;
  const measure = () => {
    const [[x1, y1], [x2, y2]] = [...fingers.values()];
    return { distance: Math.hypot(x2 - x1, y2 - y1), x: (x1 + x2) / 2, y: (y1 + y2) / 2 };
  };
  function pinchMove() {
    const now = measure();
    if (now.distance < 1 || pinch.distance < 1) return;
    const ratio = pinch.distance / now.distance, before = atXY(pinch.x, pinch.y);       // fingers apart, view smaller
    view = [before.x - (before.x - view[0]) * ratio, before.y - (before.y - view[1]) * ratio, view[2] * ratio, view[3] * ratio];
    apply();
    const after = atXY(now.x, now.y);       // where the old centre of the fingers has gone: bring it under the new one
    view = [view[0] + before.x - after.x, view[1] + before.y - after.y, view[2], view[3]];
    apply();
    pinch = now;
  }
  svg.addEventListener('pointerdown', e => {
    if (edit.grab(e, at(e))) {       // a handle is taken: edit mode moves what it holds, and the view stays
      glides++;
      return;
    }
    glides++;
    fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (fingers.size === 2) {
      pinch = measure();
      from = null;
      moved = true;       // what follows is not a tap
      return;
    }
    from = { p: at(e), x: e.clientX, y: e.clientY };
    moved = false;
  });
  // a finger up: if one is left it carries on dragging from where it is, rather than jumping
  const release = e => {
    fingers.delete(e.pointerId);
    pinch = null;
    const [rest] = [...fingers.values()];
    from = rest ? { p: atXY(rest[0], rest[1]), x: rest[0], y: rest[1] } : null;
    if (rest) moved = true;
  };
  window.addEventListener('pointerup', release);
  window.addEventListener('pointercancel', release);
  svg.addEventListener('pointermove', e => {
    if (fingers.has(e.pointerId)) fingers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pinch && fingers.size === 2) {
      pinchMove();
      return;
    }
    if (!from || (!moved && Math.hypot(e.clientX - from.x, e.clientY - from.y) < 4)) return;
    moved = true;
    const p = at(e);
    view = [view[0] - (p.x - from.p.x), view[1] - (p.y - from.p.y), view[2], view[3]];
    apply();
  });
  svg.addEventListener('click', e => { if (moved) e.stopPropagation(); }, true);     // a drag is not a click
  svg.addEventListener('dblclick', e => { if (!edit.dblclick(e, at(e))) home(true); });

  // a saved zoom: how far in from the opening view, about a centre; so it suits a window of another size
  function zoomTo([z, x, y]) {
    const scale = state.opening / z, w = svg.clientWidth * scale, h = svg.clientHeight * scale;
    glides++;
    view = [x - w / 2, y - h / 2, w, h];
    apply();
  }

  return { home, zoomTo, at, view: () => view };
}
