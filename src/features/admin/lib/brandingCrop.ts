export type CropPreset = 'icon' | 'og';

export interface CropState {
  zoom: number;
  cx: number;
  cy: number;
}

export interface CropGeometry {
  cropW: number;
  cropH: number;
  cx: number;
  cy: number;
}

export const ICON_SIZE = 512;
export const OG_WIDTH = 1200;
export const OG_HEIGHT = 630;
export const MAX_ZOOM = 4;

export function aspectForPreset(preset: CropPreset): number {
  return preset === 'icon' ? 1 : OG_WIDTH / OG_HEIGHT;
}

export function computeCropGeometry(
  image: { width: number; height: number },
  preset: CropPreset,
  state: CropState,
): CropGeometry {
  const ratio = aspectForPreset(preset);
  const baseW = Math.min(image.width, image.height * ratio);
  const cropW = baseW / state.zoom;
  const cropH = cropW / ratio;
  const clampedX = Math.min(Math.max(state.cx, cropW / 2), image.width - cropW / 2);
  const clampedY = Math.min(Math.max(state.cy, cropH / 2), image.height - cropH / 2);
  return { cropW, cropH, cx: clampedX, cy: clampedY };
}
