/** A list of numbers that grows. Several times faster than a plain array on millions of items, and takes less memory. */
class Grow<T extends Float32Array | Uint32Array> {
  length = 0;
  constructor(public data: T) {}
  /** Makes room for more and returns where it starts. Fill `data` from there. */
  add(count: number): number {
    const at = this.length;
    this.length += count;
    if (this.length > this.data.length) {
      const next = new (this.data.constructor as new (n: number) => T)(Math.max(this.length, this.data.length * 2));
      next.set(this.data);
      this.data = next;
    }
    return at;
  }
  push(value: number): void { const at = this.add(1); this.data[at] = value; }
  done(): T { return this.data.slice(0, this.length) as T; }
}
export const floats = (room = 4096) => new Grow(new Float32Array(room));
export const integers = (room = 4096) => new Grow(new Uint32Array(room));
export type Integers = ReturnType<typeof integers>;
