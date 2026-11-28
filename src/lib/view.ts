import { boundaryFrame } from "../model/measure";
import type { Vec } from "../model/types";
import type { Viewport } from "../state/store";

export function fitView(boundary: Vec[], width: number, height: number): Viewport {
  const frame = boundaryFrame(boundary);
  const pad = 28;
  const worldW = Math.max(1, frame.maxX - frame.minX);
  const worldH = Math.max(1, frame.maxY - frame.minY);
  const zoom = Math.max(2, Math.min(80, Math.min((width - pad * 2) / worldW, (height - pad * 2) / worldH)));
  return {
    zoom,
    panX: (width - worldW * zoom) / 2 - frame.minX * zoom,
    panY: (height - worldH * zoom) / 2 - frame.minY * zoom,
  };
}

export function zoomAt(view: Viewport, screenX: number, screenY: number, nextZoom: number): Viewport {
  const zoom = Math.max(2, Math.min(80, nextZoom));
  const worldX = (screenX - view.panX) / view.zoom;
  const worldY = (screenY - view.panY) / view.zoom;
  return { zoom, panX: screenX - worldX * zoom, panY: screenY - worldY * zoom };
}

export function clientToWorld(svg: SVGSVGElement, clientX: number, clientY: number, view: Viewport): Vec {
  const rect = svg.getBoundingClientRect();
  return {
    x: (clientX - rect.left - view.panX) / view.zoom,
    y: (clientY - rect.top - view.panY) / view.zoom,
  };
}
