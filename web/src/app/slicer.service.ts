import { Injectable, computed, effect, signal } from '@angular/core';
import { SettingsService } from './settings.service';

export type UiState = 'idle' | 'slicing' | 'waiting' | 'done';
export type ViewMode = 'model' | 'layers' | 'gcode';

@Injectable({ providedIn: 'root' })
export class SlicerService {
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);
  readonly weakError = signal<string | null>(null);

  readonly uiState = signal<UiState>('idle');
  readonly status = signal('');
  readonly progress = signal(0);

  readonly viewMode = signal<ViewMode>('model');
  readonly controlsVisible = signal(false);
  readonly toolpathMax = signal(100);
  readonly toolpathValue = signal(0);
  readonly layerMax = signal(100);
  readonly layerValue = signal(1);

  readonly canResume = computed(() => this.layerDirectionError() === null);

  readonly busy = computed(() => this.uiState() === 'slicing');
  readonly waiting = computed(() => this.uiState() === 'waiting');
  readonly stlFile = signal<File | null>(null);

  readonly done = computed(() => this.uiState() === 'done');

  readonly profiles = signal<{ value: string; label: string }[]>([
    { value: 'ratrig5', label: 'Custom Rat Rig 5-Axis' },
    { value: 'ratrig3', label: 'Custom Rat Rig 3-Axis' },
    { value: 'meshply', label: 'Polyline PLY' },
  ]);
  readonly profile = signal('ratrig5');
  readonly canPickSaveLocation = 'showSaveFilePicker' in window;

  // ---- per-layer settings (used while waiting) ----
  readonly layerDirection = signal<number | null>(0);
  readonly layerFromImage = signal(false);
  readonly layerImageName = signal('');
  private readonly imageNames = new Map<number, string>();

  readonly layerDirectionError = computed(() => {
    const v = this.layerDirection();
    if (v === null || !Number.isFinite(v)) return 'Invalid value';
    return null;
  });

  // Read by gl.js every frame.
  private readonly view = {
    viewMode: 'model', topAngle: 30, bottomAngle: 2, toolOrientation: 0, layerValue: 1, toolpathValue: 0,
  };
  private started = false;
  private loading64 = false;

  private fallbackActive(): boolean {
    return new URLSearchParams(location.search).get('wasm') === '32';
  }

  constructor(private readonly settings: SettingsService) {
    const w = window as any;
    w.atomView = this.view;

    // Called from C++ (EM_ASM) and from gl.js / atom-bridge.js.
    w.atomUI = {
      setStatus: (s: string) => { this.status.set(s); this.progress.set(0); },
      setProgress: (p: number) => this.progress.set(p),
      setState: (s: UiState) => this.applyState(s),
      showError: (m: string) => this.fail(m),
      showWeakError : (m: string) => { this.weakError.set(m); },
      setToolpathRange: (n: number) => { this.toolpathMax.set(n); this.toolpathValue.set(n); },
      setLayerRange: (n: number, direction: number) => {
        this.layerMax.set(n);
        this.layerValue.set(n);
        this.layerDirection.set(direction);
        this.layerFromImage.set(false);
        this.layerImageName.set('');
        this.imageNames.clear();
      },
    };

    window.addEventListener('error', (e) => {
      if (this.loading64 && !this.fallbackActive()) {
        this.loading64 = false;
        console.warn('The wasm64 build failed to start, reloading with wasm32:', e.message);
        const url = new URL(location.href);
        url.searchParams.set('wasm', '32');
        location.replace(url);
        return;
      }
      this.fail(e.error?.message || e.message)
    });
    window.addEventListener('unhandledrejection', (e) => this.fail(e.reason?.message || String(e.reason)));

    effect(() => { this.view.viewMode = this.viewMode(); });
    effect(() => { this.view.topAngle = this.settings.topAngle() ?? 0; });
    effect(() => { this.view.bottomAngle = this.settings.bottomAngle() ?? 0; });
    effect(() => { this.view.toolOrientation = this.settings.toolOrientation(); });
    effect(() => { this.view.layerValue = this.layerValue(); });
    effect(() => { this.view.toolpathValue = this.toolpathValue(); });
  }

  private get bridge() { return (window as any).AtomBridge; }
  private get layerIndex(): number { return this.layerValue() - 1; }

  /** Call once the <canvas id="canvas"> exists. */
  start(): void {
    if (this.started) return;
    this.started = true;

    if (!crossOriginIsolated) {
      this.fail('The page is not cross-origin isolated. Serve it with the COOP/COEP headers.');
      return;
    }

    const w = window as any;
    w.atomWasm64 = !this.fallbackActive();
    w.Module = {
      onRuntimeInitialized: () => {
        const names: string[] = w.AtomBridge.init();
        this.profiles.update((p) => [
          ...p,
          ...names.filter(Boolean).map((n) => ({ value: n, label: n.replaceAll('_', ' ') })),
        ]);
        this.loading.set(false);
      },
      onAbort: (msg: string) => this.fail(msg),
    };

    this.loadScripts(['gl.js', 'atom-bridge.js']).then(() => {
      if (typeof w.requestRender !== 'function') {
        throw new Error('The 3D viewer failed to start. WebGL may be unavailable.');
      }
      this.loading64 = true;
      this.loadScripts([this.fallbackActive() ? 'slicer32.js' : 'slicer.js']).then(() => this.loading64 = false)
    }).catch((e) => this.fail(e.message));
  }

  slice(): void {
    const s = this.settings;
    if (!s.valid()) return;
    this.imageNames.clear();
    this.bridge.slice({
      nozzleWidth: s.nozzleWidth(),
      topAngle: s.topAngle(),
      bottomAngle: s.bottomAngle(),
      numberOfCover: s.numberOfCover(),
      collisionAngle: s.collisionAngle(),
      zigzagOffset: s.zigzagOffset(),
      upCollisionCheck: s.upCollisionCheck(),
      geodesicPerimeters: s.geodesic(),
      infillType: s.infillType(),
      toolOrientation: s.toolOrientation(),
      layerFields: s.layerFields(),
    }, this.stlFile());
  }

  resume(): void {
    if (!this.canResume()) return;
    this.bridge.resume();
  }

  saveProfile(): void {
    this.bridge.saveProfile(this.profile());
  }

  async loadSTL(file: File | null): Promise<void> {
    this.stlFile.set(file);
    if (!file) return;
    await this.bridge.loadSTL(file);
    this.viewMode.set('model');
  }

  // ---------------------------------------------------------------- per layer

  /** Layer slider moved: load that layer's saved settings into the panel. */
  onLayerSlider(value: number): void {
    this.layerValue.set(value);
    this.view.layerValue = value;
    this.requestRender();
    const i = this.layerIndex;
    this.layerImageName.set(this.imageNames.get(i) ?? '');
    this.layerDirection.set(this.bridge.getLayerDirection(i));
    this.layerFromImage.set(!!this.bridge.getLayerFromImage(i));
  }

  onLayerDirection(value: number | null): void {
    this.layerDirection.set(value);
    if (this.layerDirectionError() === null) {
      this.bridge.setLayerDirection(this.layerIndex, value);
    }
  }

  onLayerFromImage(checked: boolean): void {
    this.layerFromImage.set(checked);
    this.bridge.setLayerFromImage(this.layerIndex, checked);
  }

  async onLayerImage(file: File | null): Promise<void> {
    if (!file) return;
    this.imageNames.set(this.layerIndex, file.name);
    this.layerImageName.set(file.name);
    await this.bridge.loadLayerImage(file, this.layerIndex);
  }

  /** Saves a screenshot of the current layer to use as a drawing reference. */
  downloadReferenceImage(): void {
    (window as any).downloadScreenShot();
  }

  requestRender(): void {
    (window as any).requestRender?.();
  }

  onToolpathSlider(value: number): void {
    this.toolpathValue.set(value);
    this.view.toolpathValue = value;
    this.requestRender();
  }

  setViewMode(mode: ViewMode): void {
    this.viewMode.set(mode);
    this.view.viewMode = mode;
    this.requestRender();
  }

  // ---------------------------------------------------------------- internals

  private applyState(state: UiState): void {
    this.uiState.set(state);
    if (state === 'waiting') {
      this.viewMode.set('layers');
      this.controlsVisible.set(true);
    } else if (state === 'done') {
      this.progress.set(0);
      this.viewMode.set('gcode');
      this.controlsVisible.set(true);
    }
  }

  private async loadScripts(srcs: string[]): Promise<void> {
    for (const src of srcs) {
      await new Promise<void>((resolve, reject) => {
        const el = document.createElement('script');
        el.src = src;
        el.onload = () => resolve();
        el.onerror = () => reject(new Error(`Failed to load ${src}`));
        document.body.appendChild(el);
      });
    }
  }

  private fail(message: string): void {
    if (message === "ResizeObserver loop completed with undelivered notifications.") return;
    this.error.set(message);
    this.loading.set(false);
  }
}