import { useEffect, type ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import AsleepArt from '../../assets/vector/images/baiyun-status/asleep.svg';
import CalmArt from '../../assets/vector/images/baiyun-status/calm.svg';
import HappyArt from '../../assets/vector/images/baiyun-status/happy.svg';
import GiftCloud from '../../assets/vector/images/hand-authored/gift-cloud.svg';
import WalletCloud from '../../assets/vector/images/hand-authored/wallet-cloud.svg';
import WithYouCloud from '../../assets/vector/images/hand-authored/with-you-cloud.svg';
import { colors } from '../theme/colors';
import { curve, splash } from '../theme/motion';
import { AppText as Text } from './AppText';
import { Breathing, SoftFloat } from './motion';

const easeSoft = Easing.bezier(curve.soft[0], curve.soft[1], curve.soft[2], curve.soft[3]);
const easeEnter = Easing.bezier(curve.enter[0], curve.enter[1], curve.enter[2], curve.enter[3]);

/** Wake-up portrait size (dp); large enough that the mood change reads at a glance. */
const PORTRAIT = 196;

type DriftProps = { progress: SharedValue<number>; offset: number; x: number; height: number; size: number };

function Bubble({ progress, offset, x, height, size }: DriftProps) {
  const style = useAnimatedStyle(() => {
    const t = (progress.value * 1.4 + offset) % 1;
    return {
      width: size,
      height: size,
      borderRadius: size,
      opacity: 0.16 + 0.3 * (1 - t),
      transform: [
        { translateX: x + Math.sin(t * Math.PI * 2 + offset * 5) * 12 },
        { translateY: height * (0.92 - t * 0.9) },
      ],
    };
  });
  return <Animated.View style={[styles.bubble, style]} />;
}

function Mote({ progress, offset, x, height, size }: DriftProps) {
  const style = useAnimatedStyle(() => ({
    width: size,
    height: size,
    borderRadius: size,
    opacity: 0.2 + 0.18 * Math.sin(progress.value * Math.PI * 2 * 2 + offset * 7),
    transform: [
      { translateX: x + Math.cos(progress.value * Math.PI * 2 + offset * 3) * 18 },
      { translateY: height * (0.12 + offset * 0.75) + Math.sin(progress.value * Math.PI * 2 + offset * 4) * 9 },
    ],
  }));
  return <Animated.View style={[styles.bubble, style]} />;
}

type SceneryProps = {
  progress: SharedValue<number>;
  left: number;
  top: number;
  size: number;
  opacity: number;
  phase: number;
  children: ReactNode;
};

/** A hand-drawn cloud prop drifting on the shared ambient clock. */
function SceneryCloud({ progress, left, top, size, opacity, phase, children }: SceneryProps) {
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: Math.sin(progress.value * Math.PI * 2 + phase) * 10 },
      { translateY: Math.cos(progress.value * Math.PI * 2 + phase * 1.6) * 6 },
    ],
  }));
  return (
    <Animated.View style={[styles.cloud, { left, top, width: size, height: size, opacity }, style]}>
      {children}
    </Animated.View>
  );
}

export type StartupSplashProps = {
  visible: boolean;
  onFinished: () => void;
};

/**
 * Warm-up layer shown while the app restores its state.
 *
 * The scene is built from our own hand-drawn vector art: the white-cloud
 * portrait wakes up (`asleep` -> `calm` -> `happy`, one beat per third of the
 * hold) while three cloud props, bubbles and motes drift on one ambient clock.
 */
export function StartupSplash({ visible, onFinished }: StartupSplashProps) {
  const { width, height } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const ambient = useSharedValue(0);
  const reveal = useSharedValue(0);
  const firstSwap = useSharedValue(0);
  const secondSwap = useSharedValue(0);
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reduceMotion) {
      ambient.value = 0.5;
      return;
    }
    ambient.value = withRepeat(
      withTiming(1, { duration: splash.ambientPeriod * 1.4, easing: easeSoft }),
      -1,
      true,
    );
  }, [ambient, reduceMotion]);

  useEffect(() => {
    reveal.value = reduceMotion
      ? 1
      : withTiming(1, { duration: splash.enterMs, easing: easeEnter });
  }, [reveal, reduceMotion]);

  useEffect(() => {
    if (reduceMotion) return;
    firstSwap.value = withDelay(
      splash.moodStepMs,
      withTiming(1, { duration: splash.moodFadeMs, easing: easeSoft }),
    );
    secondSwap.value = withDelay(
      splash.moodStepMs * 2,
      withTiming(1, { duration: splash.moodFadeMs, easing: easeSoft }),
    );
  }, [firstSwap, reduceMotion, secondSwap]);

  useEffect(() => {
    if (visible) return;
    opacity.value = withTiming(
      0,
      { duration: reduceMotion ? 1 : splash.fadeOutMs, easing: easeSoft },
      (finished) => { if (finished) runOnJS(onFinished)(); },
    );
  }, [onFinished, opacity, reduceMotion, visible]);

  const rootStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  const portraitStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion ? 1 : reveal.value,
    transform: [{ scale: reduceMotion ? 1 : 0.94 + 0.06 * reveal.value }],
  }));
  const asleepStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion ? 0 : 1 - firstSwap.value,
  }));
  const calmStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion ? 0 : firstSwap.value * (1 - secondSwap.value),
  }));
  const happyStyle = useAnimatedStyle(() => ({
    opacity: reduceMotion ? 1 : secondSwap.value,
  }));

  return (
    <Animated.View
      pointerEvents={visible ? 'auto' : 'none'}
      style={[styles.root, rootStyle, { backgroundColor: colors.nightDeep }]}
    >
      <SceneryCloud left={width * 0.06} opacity={0.16} phase={0.3} progress={ambient} size={150} top={height * 0.2}>
        <WithYouCloud height={150} width={150} />
      </SceneryCloud>
      <SceneryCloud left={width * 0.6} opacity={0.12} phase={2.2} progress={ambient} size={138} top={height * 0.62}>
        <GiftCloud height={138} width={138} />
      </SceneryCloud>
      <SceneryCloud left={width * 0.1} opacity={0.1} phase={4.1} progress={ambient} size={116} top={height * 0.74}>
        <WalletCloud height={116} width={116} />
      </SceneryCloud>
      <Breathing delay={0} index={0}>
        <SoftFloat delay={320} index={1}>
          <Animated.View style={portraitStyle}>
            <View style={styles.portrait}>
              <Animated.View style={[styles.moodLayer, asleepStyle]}>
                <AsleepArt height={PORTRAIT} width={PORTRAIT} />
              </Animated.View>
              <Animated.View style={[styles.moodLayer, calmStyle]}>
                <CalmArt height={PORTRAIT} width={PORTRAIT} />
              </Animated.View>
              <Animated.View style={[styles.moodLayer, happyStyle]}>
                <HappyArt height={PORTRAIT} width={PORTRAIT} />
              </Animated.View>
            </View>
          </Animated.View>
        </SoftFloat>
      </Breathing>
      {Array.from({ length: 9 }, (_, index) => (
        <Bubble
          key={`b${index}`}
          height={height}
          offset={index * 0.11}
          progress={ambient}
          size={5 + (index % 3) * 3}
          x={(index * 137) % width}
        />
      ))}
      {Array.from({ length: 14 }, (_, index) => (
        <Mote
          key={`m${index}`}
          height={height}
          offset={(index + 1) / 15}
          progress={ambient}
          size={2 + (index % 2)}
          x={(index * 97) % width}
        />
      ))}
      <Text style={styles.caption}>白云正在醒来…</Text>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
  },
  cloud: {
    position: 'absolute',
    left: 0,
    top: 0,
  },
  portrait: {
    width: PORTRAIT,
    height: PORTRAIT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  moodLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bubble: {
    position: 'absolute',
    left: 0,
    top: 0,
    backgroundColor: '#BDE2FF',
  },
  caption: {
    position: 'absolute',
    bottom: 72,
    color: 'rgba(255,255,255,0.72)',
    fontSize: 14,
    letterSpacing: 1,
  },
});
