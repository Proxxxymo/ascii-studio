import type { ModelTexture } from './types';

const clean = (path: string) => path.trim().replace(/^"|"$/g, '').replace(/\\/g, '/').replace(/^(\.\/)+/, '').toLowerCase();
const base = (path: string) => path.slice(path.lastIndexOf('/') + 1);

/** Files that lie next to a model: materials, images, buffers. Found by path, else by the name alone. */
export class Files {
  private readonly all = new Map<string, Uint8Array>();
  readonly missing = new Set<string>();
  constructor(files: Record<string, Uint8Array | string> = {}) { for (const [path, data] of Object.entries(files)) this.add(path, data); }
  add(path: string, data: Uint8Array | string): void {
    const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
    this.all.set(clean(path), bytes);
    if (!this.all.has(base(clean(path)))) this.all.set(base(clean(path)), bytes);
  }
  get(path: string): Uint8Array | null {
    const found = this.all.get(clean(path)) ?? this.all.get(base(clean(path))) ?? null;
    if (!found) this.missing.add(path);
    return found;
  }
  texture(path: string, wrap: ModelTexture['wrap'] = 'repeat'): ModelTexture | null {
    const bytes = this.get(path);
    return bytes && picture(bytes, wrap);
  }
}
/** The type comes from the first bytes: names and headers lie. */
export function picture(bytes: Uint8Array, wrap: ModelTexture['wrap']): ModelTexture {
  const mimeType = bytes[0] === 0x89 ? 'image/png' : bytes[0] === 0xff ? 'image/jpeg' : bytes[0] === 0x52 && bytes[8] === 0x57 ? 'image/webp' : bytes[0] === 0x47 ? 'image/gif' : bytes[0] === 0xab && bytes[1] === 0x4b ? 'image/ktx2' : '';
  return { bytes, mimeType, image: null, wrap };
}
