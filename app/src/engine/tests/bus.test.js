import { describe, it, expect, vi } from 'vitest';
import { on, off, emit } from '../core/bus.js';

describe('core/bus', () => {
  it('delivers emitted payload to subscribers', () => {
    const fn = vi.fn();
    const unsub = on('alert', fn);

    emit('alert', { id: 'doorbell' });
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith({ id: 'doorbell' });

    unsub();
  });

  it('unsubscribes via returned function and via off()', () => {
    const fn1 = vi.fn();
    const fn2 = vi.fn();
    const unsub1 = on('sign:word', fn1);
    on('sign:word', fn2);

    unsub1();
    emit('sign:word', { word: 'hello' });
    expect(fn1).not.toHaveBeenCalled();
    expect(fn2).toHaveBeenCalledTimes(1);

    off('sign:word', fn2);
    emit('sign:word', { word: 'world' });
    expect(fn2).toHaveBeenCalledTimes(1);
  });

  it('does not skip remaining listeners if one unsubscribes during emit', () => {
    const fn2 = vi.fn();
    let unsub1 = () => {};
    const fn1 = vi.fn(() => unsub1());

    unsub1 = on('perm:change', fn1);
    const unsub2 = on('perm:change', fn2);

    emit('perm:change', { name: 'camera', state: 'granted' });
    expect(fn1).toHaveBeenCalledTimes(1);
    expect(fn2).toHaveBeenCalledTimes(1);

    emit('perm:change', { name: 'camera', state: 'denied' });
    expect(fn1).toHaveBeenCalledTimes(1);
    expect(fn2).toHaveBeenCalledTimes(2);

    unsub2();
  });

  it('throws TypeError if listener is not a function', () => {
    expect(() => on('error', null)).toThrow(TypeError);
  });
});
