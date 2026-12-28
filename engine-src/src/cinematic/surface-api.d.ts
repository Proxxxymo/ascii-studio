export declare const materialIds: Readonly<{
 neutral:0;stone:1;foliage:2;water:3;fire:4;cloth:5;mist:6;metal:7;spark:8;
 horizontal:9;vertical:10;rising:11;falling:12;roof:13;
}>;
export interface SurfaceOptions {
  /** 'type': signs on black, tone is the density of the sign. 'field' (default): ink fitted to the energy of the picture. */
  look?:'type'|'field';
  /** Base columns, 2..1024. Rows follow output aspect. */
  columns?:number;
  /** Height divided by width, 0.65..2.4. */
  cellAspect?:number;
  /** Printable ASCII. Glyphs are sorted by optical coverage. */
  chars?:string;
  font?:string;
  /** 1..100 */
  weight?:number;
  /** Relative exposure, 0.05..4. */
  exposure?:number;
  /** 0.5..1.6 */
  contrast?:number;
  /** -1..1 */
  shadows?:number;
  /** 0..2 */
  saturation?:number;
  /** Dark level cutoff, 0..0.3 */
  cut?:number;
  /** Source, monochrome, mint, ice, amber. */
  palette?:0|1|2|3|4;
  invert?:boolean;
  night?:number;
  structure?:number;
  /** 0 disables adaptive 2x2 subdivision. */
  adaptive?:number;
  /** Metal and cloth keep large signs, only their edges are subdivided. */
  coarse?:boolean;
  relief?:number;
  edges?:number;
  local?:number;
  glow?:number;
  bloom?:number;
  variety?:number;
  wind?:number;
  water?:number;
  /** Time in seconds, absolute or relative to the start of a clip. */
  time?:number;
  motion?:boolean;
  /** Holding strength for stable cells. Colors are always fresh. */
  stability?:number;
  /** Stable identifier for sequences made of distinct frame objects. */
  stream?:object|string|number;
  /** Opaque ID map. The red byte contains the material ID, from 0 to 13. */
  materials?:TexImageSource|null;
}
export interface GridInfo {
  columns:number;
  rows:number;
  maxColumns:number;
  maxRows:number;
}
export interface CellSnapshot extends GridInfo {
  /** Tile alphabet, with space at index 0. */
  alphabet:string;
  /** Top row first. RGB before stroke weighting, A = glyph index. */
  rgba:Uint8Array;
  /** Per base cell. 1 uses four subcells, 0 uses one full-size glyph. */
  split:Uint8Array;
  /** Material index for every base cell. */
  materials:Uint8Array;
}
export interface AsciiSurface {
  set(options: SurfaceOptions):void;
  draw(input: TexImageSource, options?:SurfaceOptions):GridInfo;
  /** Synchronous GPU readback, only when inspecting or exporting a frame. */
  readCells():CellSnapshot;
  reset():void;
  destroy():void;
}
export declare function create(canvas:HTMLCanvasElement|OffscreenCanvas, initial?:SurfaceOptions):AsciiSurface;
