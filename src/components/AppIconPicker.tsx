import React from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { IhIcon } from './icons/IhIcon';
import { useDesignTheme } from '../contexts/ThemeContext';
import { APP_ICON_OPTIONS, type AppIconId } from '../services/appIconService';
import { APP_ICON_ACTIVE_BORDER, APP_ICON_PREVIEW_SIZE } from '../utils/appIconPicker';

const PREVIEWS: Record<AppIconId, number> = {
  default: require('../../assets/icon.png'),
  dark: require('../../assets/icon-dark.png'),
};

type AppIconPickerProps = {
  selected: AppIconId;
  onSelect: (id: AppIconId) => void;
};

/** Two side-by-side squircle previews. Selected icon gets an ink border and check. */
export default function AppIconPicker({ selected, onSelect }: AppIconPickerProps) {
  const { tokens } = useDesignTheme();
  return (
    <View style={styles.row} testID="settings-app-icon">
      {APP_ICON_OPTIONS.map(option => {
        const active = selected === option.id;
        return (
          <Pressable
            key={option.id}
            testID={`settings-app-icon-${option.id}`}
            accessibilityRole="radio"
            accessibilityState={{ selected: active }}
            accessibilityLabel={option.label}
            onPress={() => onSelect(option.id)}
            style={styles.choice}
          >
            <View style={styles.previewFrame}>
              <View
                style={[
                  styles.previewWrap,
                  {
                    borderColor: active ? APP_ICON_ACTIVE_BORDER : tokens.border.subtle,
                    borderWidth: active ? 2 : 1,
                  },
                ]}
              >
                <Image
                  source={PREVIEWS[option.id]}
                  style={styles.preview}
                  resizeMode="cover"
                />
              </View>
              {active ? (
                <View style={styles.check} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                  <IhIcon name="ih-check" size={16} color="#FFFFFF" />
                </View>
              ) : null}
            </View>
            <Text style={[styles.label, { color: tokens.text.primary }]}>{option.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 16,
  },
  choice: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    gap: 8,
  },
  previewFrame: {
    position: 'relative',
    width: APP_ICON_PREVIEW_SIZE,
    height: APP_ICON_PREVIEW_SIZE,
  },
  previewWrap: {
    width: APP_ICON_PREVIEW_SIZE,
    height: APP_ICON_PREVIEW_SIZE,
    borderRadius: 16,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  preview: {
    width: APP_ICON_PREVIEW_SIZE,
    height: APP_ICON_PREVIEW_SIZE,
  },
  check: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#FFFFFF',
    backgroundColor: APP_ICON_ACTIVE_BORDER,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '600',
  },
});
