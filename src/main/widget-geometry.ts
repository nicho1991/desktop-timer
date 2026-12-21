import { anchorOfBounds } from '../shared/geometry';
import type { Point, Rectangle, Size } from '../shared/geometry';

export type { Point, Rectangle, Size } from '../shared/geometry';

export const IDLE_DIAMETER = 56;
export const CAPSULE_WIDTH = 152;
export const CAPSULE_HEIGHT = 56;
export const SHADOW_MARGIN = 40;
export const MENU_WIDTH = 112;
export const MENU_HEIGHT = 40;
export const MENU_GAP = 4;

export type WidgetForm = 'circle' | 'capsule';

export function capsuleWidgetSize(): Size {
  return {
    width: CAPSULE_WIDTH + SHADOW_MARGIN * 2,
    height: CAPSULE_HEIGHT + SHADOW_MARGIN * 2,
  };
}

export function inputWindowBounds(windowBounds: Rectangle): Rectangle {
  const anchor = anchorOfBounds(windowBounds);

  return {
    x: Math.round(anchor.x - CAPSULE_WIDTH / 2),
    y: Math.round(anchor.y - CAPSULE_HEIGHT / 2),
    width: Math.max(CAPSULE_WIDTH, MENU_WIDTH),
    height: CAPSULE_HEIGHT + MENU_GAP + MENU_HEIGHT,
  };
}

export function quitMenuRect(): Rectangle {
  return {
    x: 0,
    y: CAPSULE_HEIGHT + MENU_GAP,
    width: MENU_WIDTH,
    height: MENU_HEIGHT,
  };
}

interface FormMetrics {
  readonly size: Size;
  readonly offset: Point;
}

const FORM_METRICS: Record<WidgetForm, FormMetrics> = {
  circle: {
    size: { width: IDLE_DIAMETER, height: IDLE_DIAMETER },
    offset: { x: Math.round((CAPSULE_WIDTH - IDLE_DIAMETER) / 2), y: 0 },
  },
  capsule: {
    size: { width: CAPSULE_WIDTH, height: CAPSULE_HEIGHT },
    offset: { x: 0, y: 0 },
  },
};

export function widgetShapeRects(form: WidgetForm): Rectangle[] {
  const { size, offset } = FORM_METRICS[form];
  const radius = Math.min(size.width, size.height) / 2;
  const rects: Rectangle[] = [];

  for (let y = 0; y < size.height; y += 1) {
    const cornerDistance = Math.abs(y + 0.5 - size.height / 2) - (size.height / 2 - radius);
    const inset =
      cornerDistance > 0
        ? radius - Math.sqrt(Math.max(0, radius * radius - cornerDistance * cornerDistance))
        : 0;
    const left = Math.round(inset);
    const right = size.width - Math.round(inset);
    rects.push({
      x: left + offset.x,
      y: y + offset.y,
      width: right - left,
      height: 1,
    });
  }

  return rects;
}

export function inputShapeRects(form: WidgetForm, menuOpen: boolean): Rectangle[] {
  const rects = widgetShapeRects(form);

  return menuOpen ? [...rects, quitMenuRect()] : rects;
}
