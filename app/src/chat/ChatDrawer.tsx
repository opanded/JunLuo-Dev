import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import { Pressable, View, type GestureResponderHandlers } from 'react-native';
import Animated from 'react-native-reanimated';
import { layout } from '../theme/tokens';
import type { EdgeInsets } from 'react-native-safe-area-context';
import type { Navigate } from '../types/navigation';
import { AppText as Text } from '../components/AppText';
import { usePanelSpring } from '../components/motion/usePanelSpring';
import { styles } from '../screens/ChatScreen.styles';

export type ChatDrawerHandle = {
  close: () => void;
  isOpen: () => boolean;
  open: () => void;
};

export type ChatDrawerProps = {
  insets: EdgeInsets;
  navigate: Navigate;
  onSearchHistory: () => void;
  /**
   * The edge-swipe handlers must live on an ancestor of the screen content
   * (the keyboard-avoiding root), which is outside this component. The hook
   * memoizes them, so this fires once after mount and the parent can spread
   * them onto its root View.
   */
  onEdgeHandlersChange?: (handlers: GestureResponderHandlers) => void;
};

export const ChatDrawer = memo(forwardRef<ChatDrawerHandle, ChatDrawerProps>(function ChatDrawer(
  {
    insets,
    navigate,
    onSearchHistory,
    onEdgeHandlersChange,
  },
  ref,
) {
  const [open, setOpen] = useState(false);
  const openRef = useRef(false);

  // Gesture commits (flick / drag past midpoint) call this so the prop and the
  // imperative handle stay in sync with what the finger decided.
  const handleOpenChange = useCallback((next: boolean) => {
    openRef.current = next;
    setOpen(next);
  }, []);

  const drawer = usePanelSpring(open, { onOpenChange: handleOpenChange });

  useEffect(() => {
    onEdgeHandlersChange?.(drawer.edgePanHandlers);
  }, [drawer.edgePanHandlers, onEdgeHandlersChange]);

  const closeDrawer = () => {
    openRef.current = false;
    setOpen(false);
  };

  const openDrawer = () => {
    openRef.current = true;
    setOpen(true);
  };

  useImperativeHandle(ref, () => ({
    close: closeDrawer,
    isOpen: () => openRef.current,
    open: openDrawer,
  }));

  const closeAndNavigate = (target: Parameters<Navigate>[0]) => {
    closeDrawer();
    navigate(target);
  };

  // N1-a：抽屉只保留聊天专属入口。往来 / 与你 / 日程 仍是首页网格入口，
  // 模型连接（ai-settings）仍可经首页 → 设置 → “白云与连接”进入。
  return (
    <Animated.View pointerEvents={open ? 'auto' : 'none'} style={[styles.drawerLayer, drawer.scrimStyle]}>
      <Pressable accessibilityLabel="关闭功能栏" onPress={closeDrawer} style={styles.drawerScrim} />
      <Animated.View
        onLayout={drawer.onPanelLayout}
        {...drawer.panHandlers}
        style={[
          styles.drawerPanel,
          drawer.panelStyle,
          {
            paddingBottom: Math.max(insets.bottom + 18, 32),
            paddingTop: Math.max(insets.top, 24),
            // RATIO_AUDIT C 组：82% 在 800dp 下约 656dp；宽屏给抽屉一个上限。
            maxWidth: layout.chatDrawerMaxWidth,
          },
        ]}
      >
        <View style={styles.drawerActions}>
          <Pressable onPress={() => { closeDrawer(); onSearchHistory(); }} style={styles.newChatButton}>
            <Text style={styles.newChatText}>搜索聊天记录</Text>
          </Pressable>
        </View>
        <Text style={styles.drawerHeading}>功能</Text>
        <View style={styles.sessionScroll}>
          <Pressable onPress={() => closeAndNavigate('memory-current-states')} style={styles.drawerFooterButton}>
            <Text style={styles.drawerFooterText}>近况</Text>
          </Pressable>
          <Pressable onPress={() => closeAndNavigate('memory-understandings')} style={[styles.drawerFooterButton, { marginTop: 9 }]}>
            <Text style={styles.drawerFooterText}>认识</Text>
          </Pressable>
        </View>
        <View style={styles.drawerFooter}>
          <Pressable
            onPress={() => closeAndNavigate('favorites')}
            style={({ pressed }) => [styles.drawerFooterButton, pressed ? styles.drawerFooterButtonPressed : null]}
          >
            {({ pressed }) => <Text style={[styles.drawerFooterText, pressed ? styles.drawerFooterTextPressed : null]}>♡  爱心语料</Text>}
          </Pressable>
          <Pressable
            onPress={() => closeAndNavigate('memory')}
            style={({ pressed }) => [styles.drawerFooterButton, pressed ? styles.drawerFooterButtonPressed : null]}
          >
            {({ pressed }) => <Text style={[styles.drawerFooterText, pressed ? styles.drawerFooterTextPressed : null]}>◇  记忆本</Text>}
          </Pressable>
          <Pressable
            onPress={() => closeAndNavigate('home')}
            style={({ pressed }) => [styles.drawerFooterButton, pressed ? styles.drawerFooterButtonPressed : null]}
          >
            {({ pressed }) => <Text style={[styles.drawerFooterText, pressed ? styles.drawerFooterTextPressed : null]}>⌂  返回主页</Text>}
          </Pressable>
        </View>
      </Animated.View>
    </Animated.View>
  );
}));
