/**
 * Level registry. Imports the campaign JSON and exposes it as validated
 * {@link LevelSpec}s in play order. Loading throws if any level is malformed so
 * a bad edit fails fast (and is covered by tests).
 */

import { LevelSpec } from '../sim/types';
import { validateLevel } from './schema';

import level01 from './levels/level-01.json';
import level02 from './levels/level-02.json';
import level03 from './levels/level-03.json';
import level04 from './levels/level-04.json';
import level05 from './levels/level-05.json';
import level06 from './levels/level-06.json';
import level07 from './levels/level-07.json';
import level08 from './levels/level-08.json';
import level09 from './levels/level-09.json';
import level10 from './levels/level-10.json';
import level11 from './levels/level-11.json';
import level12 from './levels/level-12.json';
import level13 from './levels/level-13.json';
import level14 from './levels/level-14.json';
import level15 from './levels/level-15.json';
import level16 from './levels/level-16.json';
import level17 from './levels/level-17.json';
import adv01 from './levels/adv-01.json';
import adv02 from './levels/adv-02.json';
import adv03 from './levels/adv-03.json';
import adv04 from './levels/adv-04.json';
import adv05 from './levels/adv-05.json';
import adv06 from './levels/adv-06.json';
import adv07 from './levels/adv-07.json';
import adv08 from './levels/adv-08.json';
import adv09 from './levels/adv-09.json';
import adv10 from './levels/adv-10.json';
import adv11 from './levels/adv-11.json';
import adv12 from './levels/adv-12.json';
import adv13 from './levels/adv-13.json';

const RAW_LEVELS: unknown[] = [
  level01, level02, level03, level04, level05,
  level06, level07, level08, level09, level10,
  // 2.0 — sequential (tick-based) levels
  level11, level12, level13, level14, level15, level16, level17,
  // Advanced chapter — complex/optimization puzzles
  adv01, adv02, adv03, adv04, adv05, adv06, adv07, adv08,
  adv09, adv10, adv11, adv12, adv13,
];

export function loadLevels(raw: unknown[]): LevelSpec[] {
  return raw.map((r, i) => {
    const result = validateLevel(r);
    if (!result.ok) {
      const detail = result.errors.map((e) => `${e.path}: ${e.message}`).join('; ');
      throw new Error(`invalid level at index ${i}: ${detail}`);
    }
    return result.level;
  });
}

export const LEVELS: LevelSpec[] = loadLevels(RAW_LEVELS);

export function getLevel(id: string): LevelSpec | undefined {
  return LEVELS.find((l) => l.id === id);
}
