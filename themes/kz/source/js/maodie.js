/**
 * The cat, in several moods.
 *
 * A registry of pre-rendered character-grid clips and nothing else — the
 * player lives in frames.js and the frames themselves in one generated
 * module each, produced by tools/asciify.mjs from GIFs that are not
 * committed. The text is the asset.
 *
 * Every `load` is its own static `import()` rather than one built from the
 * clip's name. A computed specifier would be a single line, and it would
 * also be invisible to anything that reads this file to find out what it
 * depends on. Only the clip that was asked for is ever fetched.
 */

import { createFramePlayer } from './frames.js';

/**
 * `poster` is the frame a visitor who prefers reduced motion is left
 * looking at, so it is chosen rather than defaulted: the point of the
 * scream is the open mouth, which is nowhere near the first frame.
 */
const CLIPS = {
  scream: {
    desc: 'opening its mouth and screaming',
    poster: 27,
    load: () => import('./maodie-scream-frames.js')
  },
  stare: {
    desc: 'staring you down, blinking',
    poster: 14,
    load: () => import('./maodie-stare-frames.js')
  },
  ride: {
    desc: 'riding a small red motorcycle',
    poster: 1,
    load: () => import('./maodie-ride-frames.js')
  },
  sit: {
    desc: 'sitting up, thinking about it',
    poster: 24,
    load: () => import('./maodie-sit-frames.js')
  },
  stand: {
    desc: 'standing on its hind legs like a person',
    poster: 13,
    load: () => import('./maodie-stand-frames.js')
  },
  wave: {
    desc: 'being pointed at by a yellow hand',
    poster: 2,
    load: () => import('./maodie-wave-frames.js')
  },
  stick: {
    desc: 'a head on a stick figure',
    poster: 2,
    load: () => import('./maodie-stick-frames.js')
  }
};

export const CLIP_NAMES = Object.keys(CLIPS);
export const DEFAULT_CLIP = 'scream';

export const clipDesc = name => CLIPS[name].desc;

export function createClip(name, options) {
  const clip = CLIPS[name];
  const opts = options || {};
  return createFramePlayer({
    label: 'a cat ' + clip.desc + ', in characters',
    poster: clip.poster,
    still: opts.still,
    load: clip.load
  });
}
