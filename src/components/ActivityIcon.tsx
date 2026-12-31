/**
 * Activity icon. Stored emoji keys and legacy emoji characters both render
 * as an ih-* glyph in a pastel tile. Unknown values use ih-pin on lilac.
 */

import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { Activity } from '../types';
import { snapIconSize, categoryColor, categoryTileColor } from '../constants/designTokens';
import { ACTIVITY_ICON_INK, resolveActivityIcon } from '../constants/activityIcons';
import { IhIcon } from './icons/IhIcon';
import IconTile from './IconTile';
import { useDesignTheme } from '../contexts/ThemeContext';

interface ActivityIconProps {
  activity?: Pick<Activity, 'emojiKey' | 'category'> | null;
  /** Tile size in px. Flat mode uses this as the glyph box and snaps it to 16/20/24/32. */
  size?: number;
  style?: StyleProp<ViewStyle>;
  /** Monochrome glyph, no pastel tile or circular badge. */
  flat?: boolean;
  color?: string;
  /** Keep the requested glyph box instead of snapping up to 16/20/24/32. */
  exact?: boolean;
}

export default function ActivityIcon({
  activity,
  size = 44,
  style,
  flat = false,
  color,
  exact = false,
}: ActivityIconProps) {
  const { tokens } = useDesignTheme();
  const resolved = resolveActivityIcon(activity?.emojiKey);
  if (flat) {
    const glyph = exact ? size : snapIconSize(Math.min(size, 32));
    return (
      <IhIcon name={resolved.icon} size={glyph} exact={exact} color={color ?? '#0F1419'} />
    );
  }
  const tileColor = categoryTileColor(activity?.category, tokens) ?? resolved.tile;
  const inkColor = categoryColor(activity?.category).ink;
  return (
    <IconTile
      name={resolved.icon}
      size={size}
      tileColor={tileColor}
      iconColor={inkColor}
      style={style}
    />
  );
}
