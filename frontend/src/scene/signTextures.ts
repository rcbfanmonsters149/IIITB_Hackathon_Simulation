import * as THREE from 'three';

const textureCache = new Map<string, THREE.CanvasTexture>();

export function getSignTexture(
  title: string,
  subtitle: string,
  accentColor: string,
  widthPx = 512,
  heightPx = 160,
): THREE.CanvasTexture {
  const key = `${title}|${subtitle}|${accentColor}|${widthPx}x${heightPx}`;
  const cached = textureCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = widthPx;
  canvas.height = heightPx;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    // Sleek dark security panel background
    ctx.fillStyle = '#090f1e';
    ctx.fillRect(0, 0, widthPx, heightPx);

    // Subtle metallic border
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 4;
    ctx.strokeRect(4, 4, widthPx - 8, heightPx - 8);

    // Left accent stripe
    ctx.fillStyle = accentColor;
    ctx.fillRect(10, 14, 12, heightPx - 28);

    // Subtle top glow bar
    ctx.fillStyle = accentColor;
    ctx.globalAlpha = 0.22;
    ctx.fillRect(10, 10, widthPx - 20, 6);
    ctx.globalAlpha = 1.0;

    // Title
    ctx.fillStyle = '#f8fafc';
    ctx.textBaseline = 'middle';
    const fontSize = title.length > 26 ? 26 : title.length > 18 ? 32 : 38;
    ctx.font = `700 ${fontSize}px Inter, Segoe UI, Arial, sans-serif`;
    ctx.fillText(title, 36, subtitle ? heightPx * 0.38 : heightPx * 0.5, widthPx - 54);

    if (subtitle) {
      ctx.fillStyle = accentColor;
      ctx.font = '600 22px Inter, Segoe UI, Arial, sans-serif';
      ctx.fillText(subtitle, 36, heightPx * 0.72, widthPx - 54);
    }
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  textureCache.set(key, texture);
  return texture;
}
