import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { ErrorStateMatcher } from '@angular/material/core';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { FieldKey, SettingsService } from '../settings.service';
import { SlicerService } from '../slicer.service';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatTooltipModule } from '@angular/material/tooltip';

@Component({
  selector: 'app-settings-panel',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatExpansionModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatSlideToggleModule,
    MatTooltipModule,
  ],
  styles: `
    :host { display: block; padding: 1rem; }
    mat-form-field { width: 100%; }
    .stack { display: flex; flex-direction: column; padding-top: 0.5rem; }
    h2 { font: var(--mat-sys-title-medium); margin: 0 0 0.75rem; }
    .note { font: var(--mat-sys-body-small); color: var(--mat-sys-on-surface-variant); margin: 0.75rem 0; }
    .file-row { display: flex; align-items: center; gap: 0.75rem; margin-bottom: 1rem; }
    .file-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--mat-sys-on-surface-variant); }
    input[type='file'] { display: none; }

    /* Hide the small spinner arrows on number inputs */
    input[type='number'] { appearance: textfield; -moz-appearance: textfield; }
    input[type='number']::-webkit-outer-spin-button,
    input[type='number']::-webkit-inner-spin-button { -webkit-appearance: none; margin: 0; }
    :host ::ng-deep .small-toggle .mdc-label {
      padding-left: 0.4rem;
    }
  `,
  template: `
    @if (slicer.waiting()) {
      <h2>Layer Settings</h2>
      <div class="stack">
        <mat-form-field matTooltip="Direction of the zigzag lines on the selected layer, from 0° to 180°, measured counterclockwise from the horizontal axis. It only affects the selected layer.">
          <mat-label>Zigzag Direction (°)</mat-label>
          <input matInput type="number" step="any"
                 [ngModel]="slicer.layerDirection()"
                 (ngModelChange)="slicer.onLayerDirection($event)"
                 [errorStateMatcher]="layerMatcher">
          <mat-error>{{ slicer.layerDirectionError() }}</mat-error>
        </mat-form-field>

        <mat-slide-toggle class="small-toggle" [ngModel]="slicer.layerFromImage()" (ngModelChange)="slicer.onLayerFromImage($event)" 
        matTooltip="
        Take the direction from an image instead of a single angle, so it can vary across the layer. Black is 0° and white is 180°.
        ">
          Load Directions from Image
        </mat-slide-toggle>

        @if (slicer.layerFromImage()) {
          <p class="note">
            Upload an image where <strong>black is 0°</strong> and <strong>white is 180°</strong>.
            Angles are measured counterclockwise from the horizontal axis. Use
            <strong>Download Reference Image</strong> for a spatial reference.
          </p>
          <div class="file-row">
            <button mat-stroked-button type="button" (click)="slicer.downloadReferenceImage()" 
            matTooltip="Saves a top view of the current layer. Use it as a template to draw the direction image.
            ">
              <mat-icon>image</mat-icon> Download Reference Image
            </button>
          </div>
          <div class="file-row">
            <button mat-stroked-button type="button" (click)="layerImage.click()" matTooltip="
            A PNG or JPEG with the directions for this layer. It should cover the same area as the reference image.
            ">
              <mat-icon>upload</mat-icon> Upload Directions
            </button>
            <span class="file-name">{{ slicer.layerImageName() }}</span>
            <input #layerImage type="file" accept=".png,.jpg,.jpeg"
                   (change)="slicer.onLayerImage(layerImage.files?.[0] ?? null)">
          </div>
        }
      </div>
    } @else {
      <mat-accordion multi>
        <mat-expansion-panel expanded>
          <mat-expansion-panel-header>
            <mat-panel-title>Slicer Settings</mat-panel-title>
          </mat-expansion-panel-header>
          <div class="stack">
            <mat-form-field 
              matTooltip="Nozzle diameter in mm. The layer height is set to half the nozzle diameter.
              A larger diameter results in fewer layers and a coarser toolpath (slicing is significantly faster and uses less memory), making it a quick way to preview the result.">
              <mat-label>Nozzle Diameter (mm)</mat-label>
              <input matInput type="number" step="any" [disabled]="slicer.busy()"
                     [(ngModel)]="s.nozzleWidth" [errorStateMatcher]="matchers.nozzleWidth">
              <mat-error>{{ s.errors().nozzleWidth }}</mat-error>
            </mat-form-field>

            <mat-form-field matTooltip="Pattern used to fill the interior of the part. Infill patterns allow trade-offs between strength, material usage, and print time.">
              <mat-label>Infill Type</mat-label>
              <mat-select [disabled]="slicer.busy()" [(ngModel)]="s.infillType">
                <mat-option [value]="0" matTooltip="Solid all the way through. The strongest option, and the slowest to print.">Full</mat-option>
                <mat-option [value]="1" matTooltip="Outer walls only, with no infill. The fastest and lightest option, but it may collapse.">Hollow</mat-option>
                <mat-option [value]="2" matTooltip="Crossing straight lines.">Grid</mat-option>
                <mat-option [value]="3" matTooltip="3D cubic lattice.">Cubic</mat-option>
                <mat-option [value]="4" matTooltip="Curved paths that provides balanced strength in all directions.">Gyroid</mat-option>
              </mat-select>
            </mat-form-field>
            <mat-form-field
              matTooltip="The zigzag direction of the layers cycles through 0°, 45°, 90° and 135°. This number shifts 
              where the cycle starts: 1 starts at 45°, 2 at 90°, and so on.
              ">
              <mat-label>Zigzag Direction Offset</mat-label>
              <input matInput type="number" [disabled]="slicer.busy()"
                     [(ngModel)]="s.zigzagOffset" [errorStateMatcher]="matchers.zigzagOffset">
              <mat-error>{{ s.errors().zigzagOffset }}</mat-error>
            </mat-form-field>

            <mat-checkbox [disabled]="slicer.busy()" [(ngModel)]="s.geodesic" 
              matTooltip="When disabled, each layer is printed as a single continuous line, which may leave small gaps in the outer perimeter.
                          When enabled, geodesic lines are used for the outer perimeters, eliminating these gaps at the cost of additional travel moves.">
              Geodesic Perimeters
            </mat-checkbox>

            <mat-checkbox [disabled]="slicer.busy()" [(ngModel)]="s.layerFields" matTooltip="
            Pauses the slicing process after computing the layers, waiting for additional user input. You can either specify the zigzag direction for each layer or define a custom, spatially varying printing direction using an image.
            ">
              Custom Toolpath Directions
            </mat-checkbox>
          </div>
        </mat-expansion-panel>

        <mat-expansion-panel expanded>
          <mat-expansion-panel-header>
            <mat-panel-title>Optimization Parameters</mat-panel-title>
          </mat-expansion-panel-header>
          <div class="stack">
            <mat-form-field matTooltip="
              Determines the layer and tool orientations. The layer normal is aligned with the tool direction.
              ">
              <mat-label>Tool Orientation</mat-label>
              <mat-select [disabled]="slicer.busy()" [(ngModel)]="s.toolOrientation" (ngModelChange)="slicer.requestRender()">
                <mat-option [value]="0" matTooltip="The layers follow the top and bottom surfaces, and the orientation is blended smoothly through the rest of the part.">Conformal (smoothly interpolated)</mat-option>
                <mat-option [value]="1" matTooltip="Conformal on the top and bottom surfaces, planar elsewhere. Layers follow these surfaces for only a few layers, then become flat. The number of Conformal Covers controls how many layers remain conformal.">Conformal (covers only, planar otherwise)</mat-option>
                <mat-option [value]="2" matTooltip="Tilts the build direction to minimize overhangs, reducing the need for supports.">Support-Free</mat-option>
                <mat-option [value]="3" matTooltip="Oriented according to the nearest conformal surface: each region takes the orientation of its nearest conformal surface.">Closest Conformal Surface</mat-option>
              </mat-select>
            </mat-form-field>

            <mat-form-field [matTooltip]="s.toolOrientation() === 2
              ? 'Maximum tilt of the build direction. Overhangs are made printable by tilting, up to this limit. A higher value handles more overhangs.'
              : 'Upward-facing surfaces shallower than this angle from horizontal are treated as conformal. Raising it extends conformal printing to steeper surfaces, which means more tilt.'">
              <mat-label>
                {{ s.toolOrientation() === 2 ? 'Maximum Tilt Angle (°)' : 'Max Top Surface Tilt (°)' }}
              </mat-label>
              <input matInput type="number" step="any" [disabled]="slicer.busy()"
                     [(ngModel)]="s.topAngle" [errorStateMatcher]="matchers.topAngle" (ngModelChange)="slicer.requestRender()">
              <mat-error>{{ s.errors().topAngle }}</mat-error>
            </mat-form-field>

            @if (s.toolOrientation() !== 2) {
              <mat-form-field matTooltip="The same limit for downward-facing surfaces (the underside of the part).">
                <mat-label>Max Bottom Surface Tilt (°)</mat-label>
                <input matInput type="number" step="any" [disabled]="slicer.busy()"
                       [(ngModel)]="s.bottomAngle" [errorStateMatcher]="matchers.bottomAngle" (ngModelChange)="slicer.requestRender()">
                <mat-error>{{ s.errors().bottomAngle }}</mat-error>
              </mat-form-field>
            }

            @if (s.toolOrientation() === 1) {
              <mat-form-field matTooltip="How many layers deep the conformal skin goes below the top and bottom surfaces before the layers become flat. More covers means a thicker conformal region.">
                <mat-label>Number of Conformal Covers</mat-label>
                <input matInput type="number" [disabled]="slicer.busy()"
                       [(ngModel)]="s.numberOfCover" [errorStateMatcher]="matchers.numberOfCover">
                <mat-error>{{ s.errors().numberOfCover }}</mat-error>
              </mat-form-field>
            }
          </div>
        </mat-expansion-panel>

        <mat-expansion-panel expanded>
          <mat-expansion-panel-header>
            <mat-panel-title>Collision Avoidance</mat-panel-title>
          </mat-expansion-panel-header>
          <div class="stack">
            <mat-form-field matTooltip="Full opening angle of the cone that models the nozzle and carriage, measured across the cone, not from its axis (it is not the half angle).
            Printed material inside this cone would hit the tool, so the slicer splits the layers to avoid it. Use a larger angle for a bulkier toolhead: it is safer, but may need more splitting.">
              <mat-label>Collision Cone Angle (°)</mat-label>
              <input matInput type="number" step="any" [disabled]="slicer.busy()"
                     [(ngModel)]="s.collisionAngle" [errorStateMatcher]="matchers.collisionAngle">
              <mat-error>{{ s.errors().collisionAngle }}</mat-error>
            </mat-form-field>
            <mat-checkbox [disabled]="slicer.busy()" [(ngModel)]="s.upCollisionCheck" 
            matTooltip="Checks collisions with the nozzle kept vertical instead of along the tilted tool direction. Use it with a 3-axis printer, where the nozzle cannot tilt.">
              3-Axis Collision Check
            </mat-checkbox>
          </div>
        </mat-expansion-panel>
      </mat-accordion>
    }
  `,
})
export class SettingsPanel {
  protected readonly s = inject(SettingsService);
  protected readonly slicer = inject(SlicerService);

  /** Show a field's error once the user has touched or edited it. */
  private matcher(key: FieldKey): ErrorStateMatcher {
    return {
      isErrorState: (control) =>
        this.s.errors()[key] !== null && !!(control?.touched || control?.dirty),
    };
  }

  protected readonly matchers: Record<FieldKey, ErrorStateMatcher> = {
    nozzleWidth: this.matcher('nozzleWidth'),
    zigzagOffset: this.matcher('zigzagOffset'),
    topAngle: this.matcher('topAngle'),
    bottomAngle: this.matcher('bottomAngle'),
    numberOfCover: this.matcher('numberOfCover'),
    collisionAngle: this.matcher('collisionAngle'),
  };

  protected readonly layerMatcher: ErrorStateMatcher = {
    isErrorState: (control) =>
      this.slicer.layerDirectionError() !== null && !!(control?.touched || control?.dirty),
  };
}