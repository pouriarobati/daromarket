import { DomainError } from '../foundation/domain-error.js';
export function parseStrictJson(source: string): unknown {
  let index = 0;
  const invalid = () => {
    throw new DomainError('ValidationError');
  };
  const whitespace = () => {
    while (/[\t\n\r ]/.test(source[index] ?? 'x')) index++;
  };
  function string(): string {
    const start = index++;
    while (index < source.length) {
      const char = source[index++];
      if (char === '\\') {
        index++;
        continue;
      }
      if (char === '"') {
        try {
          return JSON.parse(source.slice(start, index)) as string;
        } catch {
          return invalid();
        }
      }
    }
    return invalid();
  }
  function value(depth: number): void {
    if (depth > 64) invalid();
    whitespace();
    const char = source[index];
    if (char === '"') {
      string();
      return;
    }
    if (char === '{' || char === '[') {
      index++;
      const object = char === '{',
        close = object ? '}' : ']',
        keys = new Set<string>();
      whitespace();
      if (source[index] === close) {
        index++;
        return;
      }
      while (index < source.length) {
        whitespace();
        if (object) {
          if (source[index] !== '"') invalid();
          const key = string();
          if (keys.has(key)) invalid();
          keys.add(key);
          whitespace();
          if (source[index++] !== ':') invalid();
        }
        value(depth + 1);
        whitespace();
        if (source[index] === close) {
          index++;
          return;
        }
        if (source[index++] !== ',') invalid();
      }
      invalid();
    }
    const token = /^(?:true|false|null|-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?)/.exec(
      source.slice(index),
    );
    if (!token) invalid();
    index += token![0].length;
  }
  value(0);
  whitespace();
  if (index !== source.length) invalid();
  try {
    return JSON.parse(source) as unknown;
  } catch {
    return invalid();
  }
}
