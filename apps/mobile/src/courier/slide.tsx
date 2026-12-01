import { useRef, useState } from 'react';
import { Animated, PanResponder, Platform, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Button, C } from '../ui';

const KNOB = 52;

/** Slide to confirm, so a stray tap can't finish a trip. Screen readers activate it like a button; on web it is one. */
export function SlideConfirm({ title, button, disabled, onPress }: { title: string; button: string; disabled?: boolean; onPress: () => void }) {
  const x = useRef(new Animated.Value(0)).current;
  const [width, setWidth] = useState(0);
  // the responder is created once, so it reads the latest values from here
  const live = useRef({ disabled, onPress, max: 0 });
  live.current = { disabled, onPress, max: Math.max(0, width - KNOB - 8) };
  const reset = () => Animated.spring(x, { toValue: 0, useNativeDriver: false, bounciness: 0 }).start();
  const pan = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => !live.current.disabled,
    onMoveShouldSetPanResponder: (_, g) => !live.current.disabled && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderTerminationRequest: () => false,
    onPanResponderMove: (_, g) => x.setValue(Math.max(0, Math.min(live.current.max, g.dx))),
    onPanResponderRelease: (_, g) => {
      const done = !live.current.disabled && live.current.max > 0 && g.dx >= live.current.max * 0.85;
      reset();
      if (done) live.current.onPress();
    },
    onPanResponderTerminate: reset,
  })).current;
  if (Platform.OS === 'web') return <Button title={button} disabled={disabled} onPress={onPress} />;
  return (
    <View accessible accessibilityRole="button" accessibilityLabel={button} accessibilityState={{ disabled: !!disabled }} accessibilityActions={[{ name: 'activate' }]} onAccessibilityAction={() => { if (!disabled) onPress(); }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ height: KNOB + 8, borderRadius: 999, backgroundColor: disabled ? C.ink3 : C.brand, justifyContent: 'center', marginVertical: 6 }}>
      <Text style={{ textAlign: 'center', color: C.white, fontWeight: '800', fontSize: 16, paddingHorizontal: KNOB + 8 }}>{title}</Text>
      <Animated.View {...pan.panHandlers} style={{ position: 'absolute', left: 4, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: C.white, alignItems: 'center', justifyContent: 'center', transform: [{ translateX: x }] }}>
        <Ionicons name="chevron-forward" size={26} color={disabled ? C.ink3 : C.brand} />
      </Animated.View>
    </View>
  );
}
