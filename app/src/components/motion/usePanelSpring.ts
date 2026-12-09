import { useEffect, useState } from 'react';
import {
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type AnimatedStyle,
  type SharedValue,
} from 'react-native-reanimated';

import { springSpec } from '../../theme/motion';

export type PanelSpring = {
  /** 0 (closed) -> 1 (open). The single spring driver both styles derive from. */
  progress: SharedValue<number>;
  /** Clamped scrim / layer opacity; the clamp keeps spring overshoot from flashing. */
  scrimStyle: AnimatedStyle;
  /** Panel slides in from -420dp with a 0.98 -> 1 scale settle. */
  panelStyle: AnimatedStyle;
  /** Mount gate for Modal drawers: true while open or still exiting. */
  mounted: boolean;
};

/**
 * The drawer spring shared by the chat feature drawer and the Modal side
 * drawers (memory, letters, "with you", schedule) — MOTION_DESIGN.md §2.2.
 *
 * One `progress` value drives every layer, so a drawer costs a single
 * animation driver: `scrimStyle` fades the scrim and `panelStyle` carries the
 * translateX + scale. Timing comes only from `springSpec.panel`.
 *
 * Two mounting modes:
 * - Always-mounted (ChatDrawer): keep the layer rendered and gate input with
 *   `pointerEvents`; ignore `mounted`.
 * - Modal drawers: render `{mounted && <Modal visible>}`. Opening springs in;
 *   closing springs out and unmounts only when the spring finishes naturally
 *   (`finished`), so reopening mid-exit reverses in place instead of
 *   unmounting underneath the gesture.
 *
 * Reduced motion lands every layer on its end state immediately.
 */
export function usePanelSpring(open: boolean): PanelSpring {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(0);
  const [mounted, setMounted] = useState(open);

  useEffect(() => {
    if (reduceMotion) {
      progress.value = open ? 1 : 0;
      setMounted(open);
      return;
    }
    if (open) {
      setMounted(true);
      progress.value = withSpring(1, springSpec.panel);
    } else {
      progress.value = withSpring(0, springSpec.panel, (finished) => {
        // The callback crosses back through runOnJS; only a natural finish may
        // unmount, so a fast reopen (interrupted, finished=false) reverses.
        if (finished) runOnJS(setMounted)(false);
      });
    }
  }, [open, progress, reduceMotion]);

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, progress.value)),
  }));

  const panelStyle = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      transform: [
        { translateX: -420 * (1 - p) },
        { scale: 0.98 + 0.02 * p },
      ],
    };
  });

  return { progress, scrimStyle, panelStyle, mounted };
}
