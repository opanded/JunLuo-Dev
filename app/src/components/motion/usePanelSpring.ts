import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PanResponder, type GestureResponderHandlers, type PanResponderGestureState } from 'react-native';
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

/** Width of the left-edge strip that can start a swipe-open gesture (dp). */
const EDGE_WIDTH = 28;
/** Extra touch tolerance added to the edge strip so near-edge swipes still count (dp). */
const EDGE_SLOP = 12;
/** Bias added to the measured panel width so the drop shadow stays hidden at p=0. */
const TRAVEL_BIAS = 16;
/** Fallback travel used until the panel's first onLayout reports its real width. */
const FALLBACK_TRAVEL = 420;
/** |vx| (dp/ms) at which a flick overrides the position-based snap decision. */
const FLICK_VELOCITY = 0.4;
/** Minimum |dx| for a drag to claim the gesture, and how horizontal-dominant it must be. */
const DRAG_MIN_DX = 10;
const DRAG_DOMINANCE = 1.5;

export type PanelSpringOptions = {
  /**
   * Called when a drag / flick gesture commits a new open target, so the owning
   * component can keep its `open` state in sync (the prop alone would otherwise
   * lag behind the gesture by one commit).
   */
  onOpenChange?: (open: boolean) => void;
};

export type PanelSpring = {
  /** 0 (closed) -> 1 (open). The single spring driver both styles derive from. */
  progress: SharedValue<number>;
  /** Clamped scrim / layer opacity; the clamp keeps spring overshoot from flashing. */
  scrimStyle: AnimatedStyle;
  /** Panel slides in from the left edge with a 0.98 -> 1 scale settle. */
  panelStyle: AnimatedStyle;
  /** Mount gate: true while open or still exiting. */
  mounted: boolean;
  /** Spread on the drawer panel so a horizontal drag moves it with the finger. */
  panHandlers: GestureResponderHandlers;
  /** Spread on the screen root so a left-edge swipe opens the drawer with the finger. */
  edgePanHandlers: GestureResponderHandlers;
  /** Attach to the panel's onLayout so travel matches the measured panel width. */
  onPanelLayout: (event: { nativeEvent: { layout: { width: number } } }) => void;
};

/**
 * The drawer spring shared by the chat feature drawer and the side drawers
 * (memory, letters, "with you", schedule) — MOTION_DESIGN.md §2.2.
 *
 * One `progress` value drives every layer, so a drawer costs a single animation
 * driver: `scrimStyle` fades the scrim and `panelStyle` carries the translateX +
 * scale. Timing comes only from `springSpec.panel`.
 *
 * Two mounting modes:
 * - Always-mounted overlay (ChatDrawer): keep the layer rendered and gate input
 *   with `pointerEvents`; ignore `mounted`.
 * - Mount-gated overlay: render `{mounted && <layer>}`. Opening springs in;
 *   closing springs out and unmounts only when the spring finishes naturally
 *   (`finished`), so reopening mid-exit reverses in place instead of unmounting
 *   underneath the gesture.
 *
 * Gesture handling (both modes):
 * - `panHandlers` on the panel makes an open drawer follow a horizontal drag
 *   (drag-to-close). Taps and vertical scrolls pass through; only a
 *   horizontal-dominant move claims the gesture.
 * - `edgePanHandlers` on the screen root makes a left-edge swipe open the closed
 *   drawer with the finger. It claims only horizontal-dominant moves that start
 *   near the left edge, so taps and vertical scrolls are untouched.
 * - On release, a fast flick (|vx| > FLICK_VELOCITY) decides by direction; a slow
 *   drag snaps by midpoint (p >= 0.5). Reduced motion lands instantly.
 */
export function usePanelSpring(open: boolean, options?: PanelSpringOptions): PanelSpring {
  const reduceMotion = useReducedMotion();
  const progress = useSharedValue(open ? 1 : 0);
  const travel = useSharedValue(FALLBACK_TRAVEL);
  const [mounted, setMounted] = useState(open);

  const committed = useRef(open);
  const dragStartProgress = useRef(0);
  const onOpenChangeRef = useRef(options?.onOpenChange);
  onOpenChangeRef.current = options?.onOpenChange;

  const applyTarget = useCallback((target: boolean) => {
    // A gesture already committed this target through applyTarget; the prop
    // catching up must not restart the spring or re-fire onOpenChange.
    if (committed.current === target) return;
    committed.current = target;
    onOpenChangeRef.current?.(target);
    if (reduceMotion) {
      progress.value = target ? 1 : 0;
      setMounted(target);
      return;
    }
    if (target) {
      setMounted(true);
      progress.value = withSpring(1, springSpec.panel);
    } else {
      progress.value = withSpring(0, springSpec.panel, (finished) => {
        // The callback crosses back through runOnJS; only a natural finish may
        // unmount, so a fast reopen (interrupted, finished=false) reverses.
        if (finished) runOnJS(setMounted)(false);
      });
    }
  }, [progress, reduceMotion]);

  // Prop-driven open/close (buttons, back handler). Gesture-driven changes went
  // through applyTarget, so `committed` already matches and this is a no-op.
  useEffect(() => {
    applyTarget(open);
  }, [open, applyTarget]);

  const shouldClaimDrag = useCallback(
    (gs: { dx: number; dy: number }) =>
      Math.abs(gs.dx) > DRAG_MIN_DX && Math.abs(gs.dx) > Math.abs(gs.dy) * DRAG_DOMINANCE,
    [],
  );

  const settle = useCallback((gs: { vx: number }) => {
    const target = Math.abs(gs.vx) > FLICK_VELOCITY ? gs.vx > 0 : progress.value >= 0.5;
    applyTarget(target);
  }, [applyTarget, progress]);

  const beginDrag = useCallback(() => {
    dragStartProgress.current = progress.value;
  }, [progress]);

  const moveDrag = useCallback((_evt: unknown, gs: { dx: number }) => {
    const p = dragStartProgress.current + gs.dx / travel.value;
    progress.value = Math.min(1, Math.max(0, p));
  }, [progress, travel]);

  const panelPanHandlers = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    onMoveShouldSetPanResponder: (_evt, gs) => shouldClaimDrag(gs),
    onPanResponderGrant: beginDrag,
    onPanResponderMove: moveDrag,
    onPanResponderRelease: (_evt, gs) => settle(gs),
    onPanResponderTerminate: (_evt, gs) => settle(gs),
  }).panHandlers, [beginDrag, moveDrag, settle, shouldClaimDrag]);

  // The edge test must look at where the gesture STARTED (`x0`), never at the
  // current finger position (`moveX`): a fast swipe leaves the 40dp strip on
  // its very first move event, so a moveX test makes fast edge flicks fail
  // while slow ones pass. x0 stays fixed for the whole gesture.
  const edgeClaim = (_evt: unknown, gs: PanResponderGestureState) =>
    !committed.current && gs.x0 <= EDGE_WIDTH + EDGE_SLOP && shouldClaimDrag(gs);

  const edgePanHandlers = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => false,
    // Bubble path: reached when no inner responder grabbed the touch on start.
    onMoveShouldSetPanResponder: edgeClaim,
    // Capture path: inner ScrollViews / drag responders (schedule quadrants,
    // task lists) claim the touch on START and then starve every bubble-phase
    // ask, so an edge swipe that begins on their content never reaches the
    // root. Capture runs top-down before the children, and the x0 + horizontal
    // guards keep every other gesture (vertical scrolls, taps) untouched.
    onMoveShouldSetPanResponderCapture: edgeClaim,
    onPanResponderGrant: beginDrag,
    onPanResponderMove: moveDrag,
    onPanResponderRelease: (_evt, gs) => settle(gs),
    onPanResponderTerminate: (_evt, gs) => settle(gs),
  }).panHandlers, [beginDrag, moveDrag, settle, shouldClaimDrag, edgeClaim]);

  const onPanelLayout = useCallback((event: { nativeEvent: { layout: { width: number } } }) => {
    travel.value = event.nativeEvent.layout.width + TRAVEL_BIAS;
  }, [travel]);

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, Math.max(0, progress.value)),
  }));

  const panelStyle = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      transform: [
        { translateX: -travel.value * (1 - p) },
        { scale: 0.98 + 0.02 * p },
      ],
    };
  });

  return { progress, scrimStyle, panelStyle, mounted, panHandlers: panelPanHandlers, edgePanHandlers, onPanelLayout };
}
