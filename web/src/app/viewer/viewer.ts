import { AfterViewInit, ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSliderModule } from '@angular/material/slider';
import { SettingsService } from '../settings.service';
import { SlicerService } from '../slicer.service';
import { MatCardModule } from '@angular/material/card';
import { MatSelectModule } from '@angular/material/select';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatAutocompleteModule } from '@angular/material/autocomplete';
import { MatInputModule } from '@angular/material/input';
import { MatTooltipModule } from '@angular/material/tooltip';

@Component({
  selector: 'app-viewer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatCardModule,
    MatFormFieldModule,
    MatIconModule,
    MatProgressBarModule,
    MatSelectModule,
    MatSliderModule,
    MatInputModule,
    MatAutocompleteModule,
    MatTooltipModule,
  ],
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      height: 100%;
      padding: 1rem;
      box-sizing: border-box;
    }
    .stage { position: relative; flex: 1; min-height: 50dvh; }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      touch-action: none;
      background: #111318;
      border: thin solid var(--mat-sys-outline-variant);
      border-radius: var(--mat-sys-corner-medium);
    }
    .icon-clip {
      overflow: clip;
    }
    .controls {
      position: absolute;
      top: 0.75rem;
      left: 0.75rem;
      right: 0.75rem;
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0.5rem 1.5rem;
      pointer-events: none;
    }
    .controls > * { pointer-events: auto; }
    .slider {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex: 1;
      min-width: 14rem;
      padding: 0 1rem;
      border-radius: var(--mat-sys-corner-full);
      background: color-mix(in srgb, var(--mat-sys-surface-container) 85%, transparent);
    }
    .slider mat-slider { flex: 1; }
    .value { min-width: 3ch; text-align: right; font-variant-numeric: tabular-nums; }
    .actions { display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; justify-content: center; }
    .file-name { color: var(--mat-sys-on-surface-variant); }
    .progress { flex: 1; min-width: 10rem; }
    .hint { color: var(--mat-sys-error); }
    input[type='file'] { display: none; }
    .output { display: flex; align-items: center; gap: 1rem; flex-wrap: wrap; }
    .output mat-form-field { min-width: 15rem; }
    .warning {
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
    }

    .warning mat-card-content { display: flex; align-items: center; gap: 0.75rem; padding-top: 1rem; }
    .action-button {
      min-width: 9rem;
    }

    .mat-button-toggle-group-appearance-standard {
      --mat-button-toggle-background-color: color-mix(in srgb, var(--mat-sys-surface-container) 85%, transparent);
      --mat-button-toggle-selected-state-background-color: var(--mat-sys-primary);
      --mat-button-toggle-selected-state-text-color: var(--mat-sys-on-primary);
    }
    .flex-grow-1 {
      flex-grow: 1;
    }

    .legend {
      position: absolute;
      right: 0.75rem;
      bottom: 0.75rem;
      margin: 0;
      padding: 0.5rem 0.75rem;
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 0.375rem;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface);
      background: color-mix(in srgb, var(--mat-sys-surface-container) 85%, transparent);
      border: thin solid var(--mat-sys-outline-variant);
      pointer-events: none; /* dragging the camera over it still works */
    }
    .legend li { display: flex; align-items: center; gap: 0.5rem; }
    .swatch {
      flex: none;
      width: 0.875rem;
      height: 0.875rem;
      border: thin solid var(--mat-sys-outline);
    }
  `,
  template: `
    <main class="stage">
      <canvas id="canvas"></canvas>

      @if (slicer.viewMode() === 'model') {
        <ul class="legend" aria-label="Model colors">
          @for (item of legend(); track item.label) {
            <li>
              <span class="swatch" [style.background]="item.color"></span>
              {{ item.label }}
            </li>
          }
        </ul>
      }

      @if (slicer.controlsVisible()) {
        <div class="controls">
          <mat-button-toggle-group
            aria-label="View mode"
            hideSingleSelectionIndicator
            [ngModel]="slicer.viewMode()"
            (ngModelChange)="slicer.setViewMode($event)">
            <mat-button-toggle value="model" matTooltip="The input mesh.">Model</mat-button-toggle>
            <mat-button-toggle value="layers" matTooltip="The computed layers, one color each. The selected layer is highlighted in grey.">Layers</mat-button-toggle>
            @if (slicer.uiState() !== 'waiting') {
              <mat-button-toggle value="gcode" matTooltip="The final toolpath.">GCode</mat-button-toggle>
            }
          </mat-button-toggle-group>

          @if (slicer.viewMode() === 'model') {
            <div class="slider" style="visibility: hidden;">
              <mat-slider>
                <input matSliderThumb>
              </mat-slider>
            </div>
          }

          @if (slicer.viewMode() === 'gcode') {
            <div class="slider">
              <span>Waypoints</span>
              <mat-slider min="0" [max]="slicer.toolpathMax()" step="1" matTooltip="Shows the toolpath up to this point.">
                <input matSliderThumb
                      [value]="slicer.toolpathValue()"
                      (input)="slicer.onToolpathSlider(+$any($event.target).value)">
              </mat-slider>
              <span class="value">{{ slicer.toolpathValue() }}</span>
            </div>
          }

          @if (slicer.viewMode() === 'layers') {
            <div class="slider">
              <span>Layers</span>
              <mat-slider min="1" [max]="slicer.layerMax()" step="1" matTooltip="Shows the layers up to this one.">
                <input matSliderThumb
                       [value]="slicer.layerValue()"
                       (input)="slicer.onLayerSlider(+$any($event.target).value)">
              </mat-slider>
              <span class="value">{{ slicer.layerValue() }}</span>
            </div>
          }
        </div>
      }
    </main>

    @if (slicer.done()) {
      <mat-card class="warning" appearance="outlined">
        <mat-card-content>
          <mat-icon class="icon-clip">warning</mat-icon>
          <span>
            <strong>Warning:</strong> Most printer profiles are untested. Incorrect toolpaths may damage your
            printer or cause print failure. Use at your own risk and always supervise the printer while printing.
          </span>
        </mat-card-content>
      </mat-card>
    }

    <div class="actions">
      <button mat-stroked-button type="button" class="action-button" [disabled]="slicer.busy() || slicer.waiting()" (click)="stl.click()"
        matTooltip="The STL file to be sliced. Requires a closed (watertight) mesh without self-intersections.
                    Inside and outside are determined using an unsigned intersection parity test.">
        <mat-icon>folder_open</mat-icon> Model STL
      </button>
      <input #stl type="file" accept=".stl" (change)="slicer.loadSTL(stl.files?.[0] ?? null)">

      @if (slicer.uiState() === 'waiting') {
        <button mat-flat-button type="button" class="action-button" (click)="slicer.resume()" [disabled]="!slicer.canResume()"
        matTooltip="Generates the toolpath using the layer directions you set.">
          <mat-icon>play_arrow</mat-icon> Continue
        </button>
      } @else {
        <button mat-flat-button type="button" class="action-button"
                [disabled]="!settings.valid() || slicer.busy()"
                (click)="slicer.slice(); slicer.weakError.set(null)"
                matTooltip="Slices the model with the current settings.">
          <mat-icon>precision_manufacturing</mat-icon> Slice
        </button>
      }

      <span class="status" role="status" [class.flex-grow-1]="slicer.uiState() !== 'slicing'">{{ slicer.status() }}</span>
      @if (slicer.busy()) {
        <mat-progress-bar class="progress" mode="determinate" [value]="slicer.progress()" />
      }

      @if (slicer.done()) {
        <mat-form-field subscriptSizing="dynamic" matTooltip="
        The printer the G-code is written for. Most profiles are untested. Polyline PLY saves the toolpath as a polyline instead of G-code.
        ">
          <mat-label>Printer Profile</mat-label>
          <input matInput type="text" autocomplete="off"
                [matAutocomplete]="profileAuto"
                [ngModel]="shownProfile()"
                (ngModelChange)="onProfileText($event)"
                (blur)="profileQuery.set(null)">
          <mat-icon matSuffix>search</mat-icon>
          <mat-autocomplete #profileAuto="matAutocomplete" autoActiveFirstOption>
            @for (p of filteredProfiles(); track p.value) {
              <mat-option [value]="p.label">{{ p.label }}</mat-option>
            }
          </mat-autocomplete>
        </mat-form-field>

        <button mat-flat-button type="button" (click)="slicer.saveProfile()" matTooltip="Save the GCode for the selected profile.">
          <mat-icon>download</mat-icon>
          {{ slicer.canPickSaveLocation ? 'Save GCode' : 'Download GCode' }}
        </button>
      }
    </div>

    @if (!settings.valid() && slicer.uiState() !== 'waiting') {
      <span class="hint" role="status">Fix the invalid settings to slice.</span>
    }

    @if (!slicer.canResume()) {
      <span class="hint" role="status">Fix the invalid settings to continue.</span>
    }
  `,
})
export class Viewer implements AfterViewInit {
  protected readonly settings = inject(SettingsService);
  protected readonly slicer = inject(SlicerService);

  // ---- paste the profile search members here ----
  protected readonly profileQuery = signal<string | null>(null);

  protected readonly shownProfile = computed(() =>
    this.profileQuery() ??
    this.slicer.profiles().find((p) => p.value === this.slicer.profile())?.label ??
    '');

  protected readonly filteredProfiles = computed(() => {
    const query = this.profileQuery()?.trim().toLowerCase() ?? '';
    const all = this.slicer.profiles();
    return query ? all.filter((p) => p.label.toLowerCase().includes(query)) : all;
  });

  protected onProfileText(text: string): void {
    this.profileQuery.set(text);
    const match = this.slicer.profiles().find((p) => p.label === text);
    if (match) this.slicer.profile.set(match.value);
  }

  ngAfterViewInit(): void {
    this.slicer.start();
  }

  protected readonly legend = computed(() => {
    const highlight = 'var(--mat-sys-error)';
    const normal = 'var(--mat-sys-primary)';

    if (this.settings.toolOrientation() === 2) {
      return [
        { color: highlight, label: `Overhang surface` },
        { color: normal, label: 'Other surface' },
      ];
    }
    return [
      {
        color: highlight,
        label: `Conformal surface`,
      },
      { color: normal, label: 'Other surface' },
    ];
  });
}