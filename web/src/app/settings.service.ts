import { Injectable, computed, signal } from '@angular/core';

export type FieldKey =
  | 'nozzleWidth'
  | 'zigzagOffset'
  | 'topAngle'
  | 'bottomAngle'
  | 'numberOfCover'
  | 'collisionAngle';

const number = (v: number | null): string | null =>
  v === null || !Number.isFinite(v) ? 'Invalid value' : null;

const range = (v: number | null, min: number, max: number): string | null =>
  number(v) ?? (v! < min || v! > max ? `Must be between ${min} and ${max}` : null);

const wholeRange = (v: number | null, min: number, max: number): string | null =>
  number(v) ?? (!Number.isInteger(v) ? 'Whole numbers only' : range(v, min, max));

@Injectable({ providedIn: 'root' })
export class SettingsService {
  readonly nozzleWidth = signal<number | null>(0.4);
  readonly infillType = signal(4);
  readonly zigzagOffset = signal<number | null>(0);
  readonly geodesic = signal(false);
  readonly layerFields = signal(false);
  readonly toolOrientation = signal(0);
  readonly topAngle = signal<number | null>(30);
  readonly bottomAngle = signal<number | null>(2);
  readonly numberOfCover = signal<number | null>(4);
  readonly collisionAngle = signal<number | null>(95);
  readonly upCollisionCheck = signal(false);

  /** One message per field, or null when the field is fine (or hidden). */
  readonly errors = computed<Record<FieldKey, string | null>>(() => {
    const orientation = this.toolOrientation();
    const nozzle = this.nozzleWidth();
    return {
      nozzleWidth: number(nozzle) ?? (nozzle! > 0 ? null : 'Must be greater than 0'),
      zigzagOffset: wholeRange(this.zigzagOffset(), 0, Number.MAX_SAFE_INTEGER),
      topAngle: range(this.topAngle(), 1, 180),
      bottomAngle: orientation !== 2 ? range(this.bottomAngle(), 1, 180) : null,
      numberOfCover: orientation === 1 ? wholeRange(this.numberOfCover(), 0, Number.MAX_SAFE_INTEGER) : null,
      collisionAngle: range(this.collisionAngle(), 45, 175),
    };
  });

  readonly valid = computed(() => Object.values(this.errors()).every((e) => e === null));
}