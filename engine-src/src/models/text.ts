const TENS = Array.from({ length: 16 }, (_, i) => 10 ** i);

/** Reads words and numbers straight from bytes. A model of a hundred megabytes does not fit into one string. */
export class TextReader {
  at = 0;
  private readonly decoder = new TextDecoder();
  constructor(readonly bytes: Uint8Array) {}
  /** Moves to the next word of this line. False at its end. A backslash before a line break continues the line. */
  more(): boolean {
    const { bytes } = this;
    for (; this.at < bytes.length; this.at++) {
      const c = bytes[this.at];
      if (c === 92 && (bytes[this.at + 1] === 10 || bytes[this.at + 1] === 13)) this.at += bytes[this.at + 1] === 13 && bytes[this.at + 2] === 10 ? 2 : 1;
      else if (c === 10 || c === 13) return false;
      else if (c > 32) return true;
    }
    return false;
  }
  /** Moves to the next word, over line breaks too. */
  skip(): boolean {
    while (this.at < this.bytes.length && this.bytes[this.at] <= 32) this.at++;
    return this.at < this.bytes.length;
  }
  word(): string {
    const from = this.at;
    while (this.bytes[this.at] > 32) this.at++;
    return this.decoder.decode(this.bytes.subarray(from, this.at));
  }
  /** The rest of the line, trimmed. */
  rest(): string {
    const from = this.at;
    while (this.at < this.bytes.length && this.bytes[this.at] !== 10 && this.bytes[this.at] !== 13) this.at++;
    return this.decoder.decode(this.bytes.subarray(from, this.at)).trim();
  }
  /** Whether this word is the given one, in any case. Makes no string, so it can be asked on every line. */
  is(word: string): boolean {
    for (let i = 0; i < word.length; i++) if ((this.bytes[this.at + i] | 32) !== word.charCodeAt(i)) return false;
    return !(this.bytes[this.at + word.length] > 32);
  }
  nextLine(): boolean {
    const { bytes } = this;
    while (this.at < bytes.length && bytes[this.at] !== 10 && bytes[this.at] !== 13) this.at++;
    if (bytes[this.at] === 13 && bytes[this.at + 1] === 10) this.at++;
    this.at++;
    return this.at < bytes.length;
  }
  integer(): number {
    const { bytes } = this;
    let sign = 1, value = 0;
    if (bytes[this.at] === 45) { sign = -1; this.at++; } else if (bytes[this.at] === 43) this.at++;
    const from = this.at;
    for (let c; (c = bytes[this.at] - 48) >= 0 && c <= 9; this.at++) value = value * 10 + c;
    return this.at === from ? NaN : value * sign;
  }
  number(): number {
    const { bytes } = this, from = this.at;
    let at = from, value = 0, digits = 0, point = -1;
    const negative = bytes[at] === 45;
    if (negative || bytes[at] === 43) at++;
    for (; ; at++) {
      const c = bytes[at];
      if (c >= 48 && c <= 57) { value = value * 10 + c - 48; digits++; } else if (c === 46 && point < 0) point = digits; else break;
    }
    // Up to 15 digits a division by a power of ten is exact. Exponents and the rest go the long way.
    if (digits > 0 && digits < 16 && !(bytes[at] > 32 && bytes[at] !== 47)) {
      this.at = at;
      if (point >= 0) value /= TENS[digits - point];
      return negative ? -value : value;
    }
    const word = this.word();
    return word ? Number(word) : NaN;
  }
}
