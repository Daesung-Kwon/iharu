/**
 * Activity icon. Stored emoji keys and legacy emoji characters both render
 * as an ih-* glyph in a pastel tile. Unknown values use ih-pin on lilac.
 */

import React from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import { Activity } from '../types';
import { snapIconSize } from '../constants/designTokens';
import { ACTIVITY_ICON_INK, resolveActivityIcon } from '../constants/activityIcons';
import { IhIcon } from './icons/IhIcon';
import IconTile from './IconTile';

interface ActivityIconProps {
  activity?: Pick<Activity, 'emojiKey'> | null;
  /** Tile size in px. Flat mode uses this as the glyph box and snaps it to 16/20/24/32. */
  size?: number;
  style?: StyleProp<ViewStyle>;
  /** Monochrome glyph, no pastel tile or circular badge. */
  flat?: boolean;
  color?: string;
}

export default function ActivityIcon({
  activity,
  size = 44,
  style,
  flat = false,
  color,
}: ActivityIconProps) {
  const resolved = resolveActivityIcon(activity?.emojiKey);
  if (flat) {
    return (
      <ViewIcon name={resolved.icon} size={snapIconSize(Math.min(size, 32))} color={color ?? ACTIVITY_ICON_INK} style={style} />
    );
  }
  return (
    <IconTile
      name={resolved.icon}
      size={size}
      tileColor={resolved.tile}
      iconColor={color}
      style={style}
    />
  );
}

function ViewIcon({
  name,
  size,
  color,
  style,
}: {
  name: string;
  size: number;
  color: string;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <IhIcon name={name} size={size} color={color} />
  );
}
