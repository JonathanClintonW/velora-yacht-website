/**
 * Unified first-person input: keyboard (WASD / arrows / Shift / E), mouse look
 * with pointer lock (or drag-to-look when pointer lock is unavailable), and
 * touch (virtual joystick + swipe look). Values are read by the controller
 * every frame; no React state is involved.
 */
export interface InputSnapshot {
  forward: number;
  strafe: number;
  run: boolean;
  lookX: number;
  lookY: number;
}

const KEY_MAP: Record<string, 'f' | 'b' | 'l' | 'r'> = {
  KeyW: 'f',
  ArrowUp: 'f',
  KeyS: 'b',
  ArrowDown: 'b',
  KeyA: 'l',
  ArrowLeft: 'l',
  KeyD: 'r',
  ArrowRight: 'r',
};

export class InputController {
  private readonly keys = new Set<string>();
  private lookX = 0;
  private lookY = 0;
  private dragging = false;
  private lastPointer: { x: number; y: number } | null = null;
  /** Virtual joystick vector (-1..1), set by the touch UI. */
  joystick = { x: 0, y: 0 };
  runToggle = false;
  enabled = true;
  onInteract: (() => void) | null = null;
  onActivity: (() => void) | null = null;
  private element: HTMLElement | null = null;
  private cleanup: (() => void) | null = null;

  attach(element: HTMLElement): void {
    this.detach();
    this.element = element;
    const isTyping = (e: Event) => {
      const t = e.target as HTMLElement | null;
      return Boolean(t?.closest('input, textarea, select, [contenteditable="true"]'));
    };
    const keydown = (e: KeyboardEvent) => {
      if (!this.enabled || isTyping(e) || e.metaKey || e.ctrlKey || e.altKey) return;
      if (KEY_MAP[e.code] || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
        this.keys.add(e.code);
        // Arrow keys would otherwise scroll focused panels.
        if (e.code.startsWith('Arrow') && document.pointerLockElement) e.preventDefault();
        this.onActivity?.();
      }
      if (e.code === 'KeyE' && !e.repeat) {
        this.onInteract?.();
        this.onActivity?.();
      }
    };
    const keyup = (e: KeyboardEvent) => this.keys.delete(e.code);
    const blur = () => this.keys.clear();
    const mousemove = (e: MouseEvent) => {
      if (!this.enabled) return;
      if (document.pointerLockElement === element) {
        this.lookX += e.movementX;
        this.lookY += e.movementY;
      }
    };
    const pointerdown = (e: PointerEvent) => {
      if (!this.enabled || e.pointerType === 'touch') return;
      this.dragging = true;
      this.lastPointer = { x: e.clientX, y: e.clientY };
    };
    const pointermove = (e: PointerEvent) => {
      if (!this.dragging || e.pointerType === 'touch' || document.pointerLockElement === element) return;
      if (this.lastPointer) {
        this.lookX += (e.clientX - this.lastPointer.x) * 1.2;
        this.lookY += (e.clientY - this.lastPointer.y) * 1.2;
      }
      this.lastPointer = { x: e.clientX, y: e.clientY };
    };
    const pointerup = () => {
      this.dragging = false;
      this.lastPointer = null;
    };
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', blur);
    document.addEventListener('mousemove', mousemove);
    element.addEventListener('pointerdown', pointerdown);
    window.addEventListener('pointermove', pointermove);
    window.addEventListener('pointerup', pointerup);
    this.cleanup = () => {
      window.removeEventListener('keydown', keydown);
      window.removeEventListener('keyup', keyup);
      window.removeEventListener('blur', blur);
      document.removeEventListener('mousemove', mousemove);
      element.removeEventListener('pointerdown', pointerdown);
      window.removeEventListener('pointermove', pointermove);
      window.removeEventListener('pointerup', pointerup);
    };
  }

  detach(): void {
    this.cleanup?.();
    this.cleanup = null;
    this.element = null;
    this.keys.clear();
  }

  requestPointerLock(): void {
    const el = this.element;
    if (!el || typeof el.requestPointerLock !== 'function') return;
    try {
      const result = el.requestPointerLock() as unknown as Promise<void> | undefined;
      if (result && typeof result.catch === 'function') result.catch(() => undefined);
    } catch {
      // Pointer lock can be refused (iframes, user settings): drag-to-look still works.
    }
  }

  setJoystick(x: number, y: number): void {
    this.joystick.x = x;
    this.joystick.y = y;
    if (x || y) this.onActivity?.();
  }

  toggleRun(): boolean {
    this.runToggle = !this.runToggle;
    return this.runToggle;
  }

  setInteractHandler(handler: (() => void) | null): void {
    this.onInteract = handler;
  }

  /** Adds look movement from touch swipes (pixels). */
  addLook(dx: number, dy: number): void {
    this.lookX += dx;
    this.lookY += dy;
  }

  /** Reads and clears accumulated look deltas. */
  read(): InputSnapshot {
    const has = (c: 'f' | 'b' | 'l' | 'r') => [...this.keys].some((k) => KEY_MAP[k] === c);
    const forward = (has('f') ? 1 : 0) - (has('b') ? 1 : 0) + -this.joystick.y;
    const strafe = (has('r') ? 1 : 0) - (has('l') ? 1 : 0) + this.joystick.x;
    const snap: InputSnapshot = {
      forward: Math.max(-1, Math.min(1, forward)),
      strafe: Math.max(-1, Math.min(1, strafe)),
      run: this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.runToggle,
      lookX: this.lookX,
      lookY: this.lookY,
    };
    this.lookX = 0;
    this.lookY = 0;
    return snap;
  }

  get moving(): boolean {
    return this.keys.size > 0 || Math.hypot(this.joystick.x, this.joystick.y) > 0.05;
  }
}
