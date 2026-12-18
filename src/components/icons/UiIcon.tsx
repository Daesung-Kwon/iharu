/**
 * Every UI glyph goes through ih-*. Material and Ionic names stay as keys
 * so call sites can swap the component without inventing a second set.
 */

import React from 'react';
import { View } from 'react-native';
import { snapIconSize } from '../../constants/designTokens';
import type { IhIconName } from './ihIconPaths';
import { IhIcon } from './IhIcon';

const MAP: Record<string, { name: IhIconName; rotate?: string }> = {
  add: { name: 'ih-add-circle' },
  'arrow-back': { name: 'ih-chevron', rotate: '180deg' },
  'access-time': { name: 'ih-today' },
  cancel: { name: 'ih-close' },
  'card-giftcard': { name: 'ih-gift' },
  check: { name: 'ih-check' },
  'check-circle': { name: 'ih-check' },
  'chevron-left': { name: 'ih-chevron', rotate: '180deg' },
  'chevron-right': { name: 'ih-chevron' },
  close: { name: 'ih-close' },
  'content-copy': { name: 'ih-document' },
  'delete-outline': { name: 'ih-delete' },
  'error-outline': { name: 'ih-warn' },
  'event-available': { name: 'ih-plan' },
  'event-busy': { name: 'ih-plan' },
  'event-note': { name: 'ih-plan' },
  event: { name: 'ih-plan' },
  'calendar-today': { name: 'ih-today' },
  'format-list-bulleted': { name: 'ih-activity' },
  list: { name: 'ih-activity' },
  inbox: { name: 'ih-document' },
  'info-outline': { name: 'ih-info' },
  lock: { name: 'ih-lock' },
  'drag-handle': { name: 'ih-activity' },
  'open-in-new': { name: 'ih-chevron' },
  'emoji-events': { name: 'ih-star' },
  favorite: { name: 'ih-cheer' },
  school: { name: 'ih-study' },
  'sports-esports': { name: 'ih-play' },
  'menu-book': { name: 'ih-reading' },
  'directions-run': { name: 'ih-exercise' },
  restaurant: { name: 'ih-meal' },
  'self-improvement': { name: 'ih-rest' },
  palette: { name: 'ih-art' },
  'music-note': { name: 'ih-music' },
  'lock-outline': { name: 'ih-lock' },
  nightlight: { name: 'ih-nap' },
  notifications: { name: 'ih-notification' },
  'notifications-active': { name: 'ih-notification' },
  'notifications-none': { name: 'ih-notification' },
  'notifications-off': { name: 'ih-notification' },
  'play-circle': { name: 'ih-today' },
  remove: { name: 'ih-minus-circle' },
  schedule: { name: 'ih-plan' },
  search: { name: 'ih-lightbulb' },
  'time-outline': { name: 'ih-today' },
  undo: { name: 'ih-restore' },
  verified: { name: 'ih-verified' },
};

export function UiIcon({
  name,
  size = 24,
  color,
}: {
  name: string;
  size?: number;
  color?: string;
}) {
  const mapped = MAP[name] ?? { name: 'ih-pin' as IhIconName };
  const snapped = snapIconSize(size);
  const icon = <IhIcon name={mapped.name} size={snapped} color={color} />;
  if (!mapped.rotate) return icon;
  return (
    <View accessible={false} style={{ transform: [{ rotate: mapped.rotate }] }}>
      {icon}
    </View>
  );
}
