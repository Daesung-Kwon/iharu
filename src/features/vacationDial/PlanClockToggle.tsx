import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { IhIcon } from '../../components/icons/IhIcon';
import { useDesignTheme } from '../../contexts/ThemeContext';
import { MIN_TOUCH_TARGET } from '../../hooks/layoutMetrics';
import {
  CLOCK_TOGGLE_CLOCK_ICON,
  CLOCK_TOGGLE_LIST_ICON,
  CLOCK_TOGGLE_TO_CLOCK,
  CLOCK_TOGGLE_TO_LIST,
} from './focus';

type Props = {
  clockOpen: boolean;
  onToggle: () => void;
};

export default function PlanClockToggle({ clockOpen, onToggle }: Props) {
  const { tokens } = useDesignTheme();
  return (
    <Pressable
      testID="plan-clock-toggle"
      onPress={onToggle}
      accessibilityRole="button"
      accessibilityLabel={clockOpen ? CLOCK_TOGGLE_TO_LIST : CLOCK_TOGGLE_TO_CLOCK}
      accessibilityState={{ selected: clockOpen }}
      style={({ pressed }) => [styles.hit, pressed && styles.pressed]}
    >
      <IhIcon
        name={clockOpen ? CLOCK_TOGGLE_LIST_ICON : CLOCK_TOGGLE_CLOCK_ICON}
        size={24}
        color={tokens.text.primary}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: {
    width: MIN_TOUCH_TARGET,
    height: MIN_TOUCH_TARGET,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.7,
  },
});
