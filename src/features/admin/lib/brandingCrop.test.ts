import { describe, expect, it } from 'vitest';
import { OG_HEIGHT, OG_WIDTH, computeCropGeometry } from './brandingCrop';

describe('computeCropGeometry', () => {
  it('crops a centered square from a landscape image', () => {
    const geo = computeCropGeometry({ width: 1200, height: 800 }, 'icon', {
      zoom: 1,
      cx: 600,
      cy: 400,
    });
    expect(geo).toEqual({ cropW: 800, cropH: 800, cx: 600, cy: 400 });
  });

  it('crops the OGP aspect ratio from a tall image', () => {
    const geo = computeCropGeometry({ width: 900, height: 1600 }, 'og', {
      zoom: 1,
      cx: 450,
      cy: 800,
    });
    expect(geo.cropW).toBeCloseTo(900, 6);
    expect(geo.cropH).toBeCloseTo((900 * OG_HEIGHT) / OG_WIDTH, 6);
    expect(geo.cx).toBe(450);
    expect(geo.cy).toBe(800);
  });

  it('scales the crop area by zoom', () => {
    const geo = computeCropGeometry({ width: 1200, height: 800 }, 'icon', {
      zoom: 2,
      cx: 600,
      cy: 400,
    });
    expect(geo.cropW).toBe(400);
    expect(geo.cropH).toBe(400);
    expect(geo.cx).toBe(600);
    expect(geo.cy).toBe(400);
  });

  it('clamps the crop center inside image bounds', () => {
    const left = computeCropGeometry({ width: 1200, height: 800 }, 'icon', {
      zoom: 2,
      cx: -1000,
      cy: -1000,
    });
    expect(left.cx).toBe(200);
    expect(left.cy).toBe(200);

    const right = computeCropGeometry({ width: 1200, height: 800 }, 'icon', {
      zoom: 2,
      cx: 99999,
      cy: 99999,
    });
    expect(right.cx).toBe(1000);
    expect(right.cy).toBe(600);
  });

  it('keeps the crop fully inside the source at max zoom', () => {
    const geo = computeCropGeometry({ width: 500, height: 500 }, 'icon', {
      zoom: 4,
      cx: 0,
      cy: 0,
    });
    expect(geo.cropW).toBe(125);
    expect(geo.cropH).toBe(125);
    expect(geo.cx).toBe(62.5);
    expect(geo.cy).toBe(62.5);
  });
});
