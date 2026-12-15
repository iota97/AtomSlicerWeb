import { ChangeDetectionStrategy, Component, inject, viewChild, HostListener } from '@angular/core';
import { BreakpointObserver } from '@angular/cdk/layout';
import { toSignal } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { SettingsPanel } from './settings-panel/settings-panel';
import { SlicerService } from './slicer.service';
import { Viewer } from './viewer/viewer';

@Component({
  selector: 'app-root',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    MatButtonModule,
    MatCardModule,
    MatIconModule,
    MatProgressSpinnerModule,
    MatSidenavModule,
    SettingsPanel,
    Viewer,
  ],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      height: 100dvh;
    }

    .topbar {
      flex: none;
      display: grid;
      grid-template-columns: 1fr;
      align-items: start;
      padding: 0.5rem 1rem;
      background: var(--mat-sys-surface-container);
      color: var(--mat-sys-on-surface);
    }

    /* Compact: [menu 3rem] [content] [empty 3rem], so the content is centered on the screen. */
    .topbar.compact {
      grid-template-columns: 3rem 1fr 3rem;
      padding-inline: 0.5rem;
    }
    .menu { grid-column: 1; }
    .content { min-width: 0; }
    .topbar.compact .content { grid-column: 2; }

    .bar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.25rem 0.75rem;
      min-height: 3rem;
    }
    .brand { display: flex; align-items: center; gap: 0.5rem; }
    .logo { width: 2rem; height: 2rem; object-fit: contain; }
    .title { margin: 0; font: var(--mat-sys-title-large); }

    .disclaimer {
      flex: 1 1 16rem;
      min-width: 0;
      margin: 0;
      padding-inline-start: 1.5rem;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
    }
    .disclaimer a { color: var(--mat-sys-primary); }

    .links { display: flex; flex-wrap: wrap; gap: 0.25rem; }
    .links a[mat-button] { --mat-button-text-label-text-color: var(--mat-sys-on-surface); }

    .bar.compact { justify-content: center; }
    .bar.compact .disclaimer { padding-inline: 0; text-align: center; }
    .bar.compact .links { justify-content: center; }

    mat-sidenav-container { flex: 1; min-height: 0; background: transparent; }

    mat-sidenav.settings {
      width: min(26rem, 100vw);
      border-radius: 0;
      overflow: hidden;
    }

    .overlay {
      position: fixed;
      inset: 0;
      z-index: 2000;
      display: grid;
      place-items: center;
      background: var(--mat-sys-surface);
    }
    .loading { display: flex; flex-direction: column; align-items: center; gap: 1rem; }

    .error {
      position: fixed;
      z-index: 2100;
      top: 5rem;
      left: 50%;
      transform: translateX(-50%);
      width: min(40rem, calc(100vw - 2rem));
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
    }
    .error pre { white-space: pre-wrap; word-break: break-word; font: var(--mat-sys-body-small); }
  `,
  template: `
    <header class="topbar" [class.compact]="compact()">
      @if (compact()) {
        <button mat-icon-button class="menu" type="button" aria-label="Toggle settings"
                (click)="sidenav().toggle()">
          <mat-icon>menu</mat-icon>
        </button>
      }

      <div class="content">
        <div class="bar" [class.compact]="compact()">
          <div class="brand">
            <img class="logo" src="favicon.ico" alt="" width="32" height="32">
            <h1 class="title">AtomSlicer Web</h1>
          </div>

          <p class="disclaimer">
            <strong>Note:</strong> This experimental web version differs from the SIGGRAPH
            implementation. To reproduce the paper's results, use the
            <a href="https://github.com/iota97/AtomSlicer" target="_blank" rel="noopener noreferrer">AtomSlicer repository</a>.
          </p>

          <div class="links">
            <a mat-button href="https://xavierchermain.github.io/publications/atom-slicer"
              target="_blank" rel="noopener noreferrer">
              Project Page <mat-icon iconPositionEnd>open_in_new</mat-icon>
            </a>
            <a mat-button href="https://github.com/iota97/AtomSlicerWeb"
              target="_blank" rel="noopener noreferrer">
              <mat-icon>code</mat-icon> GitHub
            </a>
          </div>
        </div>
      </div>
    </header>

    <mat-sidenav-container>
      <mat-sidenav class="settings" [mode]="compact() ? 'over' : 'side'" [opened]="!compact()">
        <app-settings-panel />
      </mat-sidenav>
      <mat-sidenav-content>
        <app-viewer />
      </mat-sidenav-content>
    </mat-sidenav-container>

    @if (s.loading()) {
      <div class="overlay" role="status" aria-live="polite">
        <div class="loading">
          <mat-spinner diameter="48" />
          <span>Loading, please wait...</span>
        </div>
      </div>
    }

    @if (s.error(); as message) {
      <mat-card class="error" role="alert">
        <mat-card-header>
          <mat-card-title>Fatal Error!</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <pre>{{ message }}</pre>
          <p>Some errors are caused by running out of memory. Reduce the model size and try again.</p>
        </mat-card-content>
        <mat-card-actions>
          <button mat-button type="button" (click)="reload()">Reload</button>
          <button mat-button type="button" (click)="s.error.set(null)">Close</button>
        </mat-card-actions>
      </mat-card>
    }

    @if (s.weakError(); as message) {
      <mat-card class="error" role="alert">
        <mat-card-header>
          <mat-card-title>Fatal Error!</mat-card-title>
        </mat-card-header>
        <mat-card-content>
          <p>{{ message }}</p>
        </mat-card-content>
        <mat-card-actions>
          <button mat-button type="button" (click)="s.weakError.set(null)">Close</button>
        </mat-card-actions>
      </mat-card>
    }
  `,
})
export class App {
  protected readonly s = inject(SlicerService);
  protected readonly sidenav = viewChild.required(MatSidenav);

  // Below 56rem (900px at the default font size) the settings become a drawer.
  protected readonly compact = toSignal(
    inject(BreakpointObserver).observe('(max-width: 56rem)').pipe(map((r) => r.matches)),
    { initialValue: false },
  );

  protected reload(): void {
    location.reload();
  }

  @HostListener('window:dragover', ['$event'])
  onDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  @HostListener('window:drop', ['$event'])
  onDrop(event: DragEvent): void {
    event.preventDefault();
    const files = event.dataTransfer?.files;
    if (!files?.length) return;
    this.handleFile(files[0]);
  }

  private handleFile(file: File): void {
    if (!file.name.toLowerCase().endsWith('.stl')) {
      return;
    }
    this.s.loadSTL(file);
  }
}