import { ConfigService } from '@nestjs/config';
import { CryptoService } from './crypto.service';

const KEY = 'a'.repeat(64);
const make = (hex: string) =>
  new CryptoService({ getOrThrow: () => hex } as unknown as ConfigService);

describe('CryptoService', () => {
  it('round-trips text', () => {
    const c = make(KEY);
    expect(c.decrypt(c.encrypt('p@ss/w0rd: ✓'))).toBe('p@ss/w0rd: ✓');
  });

  it('uses a fresh iv each time', () => {
    const c = make(KEY);
    expect(c.encrypt('x')).not.toBe(c.encrypt('x'));
  });

  it('rejects tampered data', () => {
    const c = make(KEY);
    const parts = c.encrypt('secret').split(':');
    parts[3] = Buffer.from('tampered').toString('base64');
    expect(() => c.decrypt(parts.join(':'))).toThrow();
  });

  it('rejects a wrong key', () => {
    const encrypted = make(KEY).encrypt('secret');
    expect(() => make('b'.repeat(64)).decrypt(encrypted)).toThrow();
  });

  it('rejects a malformed key', () => {
    expect(() => make('short')).toThrow();
  });
});