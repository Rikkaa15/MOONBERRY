import { afterEach } from 'vitest';
import { cleanup } from '@testing-library/react';

if (!window.PointerEvent) {
  window.PointerEvent = class PointerEvent extends MouseEvent {
    constructor(type, init = {}) {
      super(type, init);
      this.pointerType = init.pointerType || 'mouse';
    }
  };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});
