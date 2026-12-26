/**
 * 프로필 화면
 * Soft Pop 3D (Claymorphism) 디자인 적용
 * 필수 기능만 구현 (개인정보 수집 최소화)
 */

import React, { useState, useCallback, useRef, useReducer, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Alert, Switch, Image, Platform, AppState, Linking, Animated } from 'react-native';
import ScreenContainer from '../components/ScreenContainer';
import { IhIcon } from '../components/icons/IhIcon';
import type { IhIconName } from '../components/icons/ihIconPaths';
import Constants from 'expo-constants';
import * as Sharing from 'expo-sharing';
import * as DocumentPicker from 'expo-document-picker';
// SDK 54: the legacy API (documentDirectory, read/writeAsStringAsync) lives in /legacy;
// the main entry has no documentDirectory and its legacy methods throw.
import * as FileSystem from 'expo-file-system/legacy';
import { exportAllData, importAllData, clearAllData, parseBackupData } from '../services/storage';
import {
  requestNotificationPermissions,
  loadNotificationsMasterEnabled,
  saveNotificationsMasterEnabled,
  loadNotificationSettings,
  loadNotificationLeadMinutes,
  saveNotificationLeadMinutes,
  cancelAllNotifications,
  rescheduleUpcomingNotifications,
} from '../services/notificationService';
import { allowanceParentGateOpen, getRate, recordPayout, setAllowanceParentGate, setRate } from '../services/allowanceStore';
import {
  loadPlanAheadToggleState,
  turnPlanAheadOff,
  turnPlanAheadOn,
} from '../services/planAheadNotification';
import {
  PLAN_AHEAD_SETTINGS_COPY,
  planAheadShowsSettingsLine,
  planAheadToggleAccessibilityLabel,
  planPlanAheadToggleTap,
  type OsNotificationPermission,
} from '../utils/planAheadNotification';
import { loadSettingsPin, saveSettingsPin, clearSettingsPin } from '../services/pinLock';
import PinLockModal from '../components/PinLockModal';
import ParentCheckModal from '../components/ParentCheckModal';
import { initialRecovery, RecoveryState } from '../utils/parentCheck';
import { NOTIFICATION_LEAD_OPTIONS, NotificationLeadMinutes } from '../utils/dateUtils';
import { useActivity } from '../contexts/ActivityContext';
import { useSchedule } from '../contexts/ScheduleContext';
import { useWeeklyPromise } from '../contexts/WeeklyPromiseContext';
import RewardExpansionSheet, { SHOW_TEST_TOGGLE } from '../components/RewardExpansionSheet';
import { useRewardExpansion } from '../contexts/RewardExpansionContext';
import { EXPANSION_COPY, showExpansionEntry } from '../utils/rewardExpansion';
import WeeklyPromiseSheet from '../components/WeeklyPromiseSheet';
import PayoutSheet from '../components/PayoutSheet';
import { ALLOWANCE_RATES, ALLOWANCE_TITLE, formatAllowanceWon, type AllowanceRate } from '../utils/allowancePoints';
import { REWARD_COPY } from '../utils/tomorrowPlan';
import { toLocalDateString } from '../utils/dateUtils';
import TermsModal from '../components/TermsModal';
import PrivacyModal from '../components/PrivacyModal';
import LicenseModal from '../components/LicenseModal';
import { THEME_OPTIONS } from '../constants/designTokens';
import { CLOCK_POSITION_OPTIONS, readClockPosition, writeClockPosition, type ClockSide } from '../utils/clockPosition';
import SettingsOptionChip from '../components/SettingsOptionChip';
import AppIconPicker from '../components/AppIconPicker';
import { useDesignTheme } from '../contexts/ThemeContext';
import { SoftPopColors } from '../constants/theme';
import { contentColumnStyle, getClayShadow, useLayout } from '../hooks/useLayout';
import { useCollapsingHeader } from '../hooks/useCollapsingHeader';
import CollapsingHeaderBar, { HEADER_ELEVATION } from '../components/CollapsingHeaderBar';
import {
  SETTINGS_BAR_TITLE,
  settingsAppHeaderEstimate,
  settingsShouldSnap,
  settingsStickyDistance,
  settingsStickyMetrics,
} from './settingsHeader';
import { getVisibleAreaPaddingBottom } from '../utils/safeArea';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { readLaunchSheet, readLaunchTab } from '../navigation/tabDeepLink';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Toast from '../components/Toast';
import { BACKUP_SHARE_CLOSED_MESSAGE, formatLastBackup } from '../utils/lastBackup';
import { DEVICE_MOVE_COPY } from '../utils/deviceMove';
import { decidePinStep, decideRestoreGate } from '../utils/pinFlow';
import { lockReducer, lockView } from '../utils/lockState';
import { useAppUpdateBlocker } from '../hooks/useAppUpdateBlocker';
import {
  getCurrentAppIcon,
  setAppIcon,
  type AppIconId,
} from '../services/appIconService';
import { appIconPickerMessage, nextAppIconAfterTap, planAppIconTap } from '../utils/appIconPicker';
import { playSelectionTick } from '../utils/feedback';

const LAST_BACKUP_KEY = '@settings.lastBackupAt';

function SettingsIcon({
  name,
  size = 24,
  color = SoftPopColors.textSecondary,
}: {
  name: IhIconName;
  size?: number;
  color?: string;
}) {
  return <IhIcon name={name} size={size} color={color} />;
}

export default function ProfileScreen() {
  const isFocused = useIsFocused();
  const { id: themeId, tokens, setTheme } = useDesignTheme();
  const [clockSide, setClockSide] = useState<ClockSide>('right');
  useEffect(() => {
    readClockPosition(AsyncStorage).then(setClockSide).catch(() => {});
  }, []);
  const { width, isCompact, isLandscape, space, scrollEndPadding, tabBarOffset, bottomChrome, cardRadius } = useLayout();
  const headerEstimate = settingsAppHeaderEstimate(space);
  const [measuredHeader, setMeasuredHeader] = useState<{ y: number; height: number } | null>(null);
  const headerBox = measuredHeader ?? headerEstimate;
  const stickyMetrics = settingsStickyMetrics({ space, cardRadius });
  const stickyDistance = settingsStickyDistance(headerBox.y, headerBox.height, stickyMetrics.compactHeight);
  const settingsCollapse = useCollapsingHeader({
    distance: stickyDistance,
    snapLayout: settingsShouldSnap(stickyDistance),
  });
  const { resetActivities, reloadFromStorage: reloadActivities } = useActivity();
  const { resetSchedules, schedules, reloadFromStorage: reloadSchedules, todayKey } = useSchedule();
  const weekly = useWeeklyPromise();
  const [showPromiseSheet, setShowPromiseSheet] = useState(false);
  const [allowanceRate, setAllowanceRate] = useState<AllowanceRate>(100);
  const [payoutOpen, setPayoutOpen] = useState(false);
  const rewardExpansion = useRewardExpansion();
  const [showExpansionSheet, setShowExpansionSheet] = useState(false);
  const [rewardHandoff, setRewardHandoff] = useState(false);
  const rewardHandoffTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Proof only: `-openSheet weeklyPromise|rewardExpansion` opens that sheet.
  // Absent arg leaves both closed. Does not purchase.
  useEffect(() => {
    const sheet = readLaunchSheet();
    if (sheet === 'weeklyPromise') setShowPromiseSheet(true);
    else if (sheet === 'rewardExpansion') setShowExpansionSheet(true);
  }, []);
  useEffect(() => () => {
    if (rewardHandoffTimer.current) clearTimeout(rewardHandoffTimer.current);
  }, []);
  // Product not loaded (unapproved / not attached to this version) and not
  // unlocked: no row, no upsell, no sheet. Free single promise is unchanged.
  const expansionShown = showExpansionEntry({
    unlocked: rewardExpansion.expansion.unlocked,
    store: rewardExpansion.storeAvailability,
    qa: SHOW_TEST_TOGGLE,
  });
  const expansionSummary = rewardExpansion.expansion.unlocked
    ? EXPANSION_COPY.unlockedSummary + (rewardExpansion.expansion.source === 'test' ? ' (테스트)' : '')
    : EXPANSION_COPY.lockedSummary;
  const managed = weekly.managed;
  const openExpansionFromPromise = () => {
    setShowPromiseSheet(false);
    setRewardHandoff(true);
    if (rewardHandoffTimer.current) clearTimeout(rewardHandoffTimer.current);
    // iOS cannot present a Modal while another one is still closing.
    rewardHandoffTimer.current = setTimeout(() => {
      setShowExpansionSheet(true);
      setRewardHandoff(false);
    }, 450);
  };
  const [notificationEnabled, setNotificationEnabled] = useState(false);
  // Effective switch: stored intent AND an OS grant. Starts off so a denial
  // never flashes on before the permission read returns.
  const [planAheadOn, setPlanAheadOn] = useState(false);
  const [planAheadHint, setPlanAheadHint] = useState(false);
  const [planAheadLabel, setPlanAheadLabel] = useState('내일 준비하기');
  const planAheadGen = useRef(0);
  const planAheadSnap = useRef<{ preference: boolean; permission: OsNotificationPermission } | null>(null);
  const [showTerms, setShowTerms] = useState(false);
  const [showPrivacy, setShowPrivacy] = useState(false);
  const [showLicense, setShowLicense] = useState(false);
  const [leadMinutes, setLeadMinutes] = useState<NotificationLeadMinutes>(5);
  const [storedPin, setStoredPin] = useState<string | null>(null);
  const [lockState, dispatchLock] = useReducer(lockReducer, 'loading');
  const view = lockView(lockState);
  const [pinModal, setPinModal] = useState<'unlock' | 'set' | 'confirm' | 'remove' | 'recover' | null>(null);
  useAppUpdateBlocker('settings-lock', isFocused && (view === 'gate' || view === 'placeholder'));
  useAppUpdateBlocker('pin', pinModal !== null);
  useAppUpdateBlocker(
    'reward',
    showPromiseSheet || showExpansionSheet || rewardHandoff || payoutOpen,
  );
  const [recovery, setRecovery] = useState<RecoveryState>(initialRecovery);
  const [pendingPin, setPendingPin] = useState('');
  const restoreAfterPin = useRef(false);
  const beginRestoreRef = useRef<() => Promise<void>>(async () => {});
  const [pinError, setPinError] = useState('');
  const [lastBackupAt, setLastBackupAt] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState('');
  const [toastVisible, setToastVisible] = useState(false);
  const [toastAction, setToastAction] = useState<{ label: string; onPress: () => void } | undefined>();
  const [appIcon, setAppIconId] = useState<AppIconId>('default');
  const showToast = (message: string, action?: { label: string; onPress: () => void }) => {
    setToastMessage(message);
    setToastAction(action);
    setToastVisible(true);
  };

  const appVersion = Constants.expoConfig?.version || '1.0.0';
  const appName = Constants.expoConfig?.name || 'i하루';

  React.useEffect(() => {
    const loadSettings = async () => {
      // PIN first: until it is known the screen shows a neutral placeholder.
      const pin = await loadSettingsPin();
      setStoredPin(pin);
      dispatchLock({ type: 'LOADED', hasPin: Boolean(pin) });
      const enabled = await loadNotificationsMasterEnabled();
      setNotificationEnabled(enabled);
      try {
        setAllowanceRate(await getRate());
      } catch {
        // Default 100 won stays until the ledger can be read.
      }
      setLeadMinutes(await loadNotificationLeadMinutes());
      setLastBackupAt(await AsyncStorage.getItem(LAST_BACKUP_KEY));
      setAppIconId(await getCurrentAppIcon());
    };
    loadSettings();
  }, []);

  // Leaving the tab or backgrounding the app re-locks and closes any PIN
  // step, so the gate is already up when the screen is seen again.
  const leave = useCallback(() => {
    restoreAfterPin.current = false;
    dispatchLock({ type: 'LEAVE' });
    setPinModal(null);
    setPendingPin('');
    setPinError('');
  }, []);
  useFocusEffect(useCallback(() => leave, [leave]));
  const applyPlanAhead = useCallback((snap: Awaited<ReturnType<typeof loadPlanAheadToggleState>>) => {
    planAheadSnap.current = { preference: snap.preference, permission: snap.permission };
    setPlanAheadOn(snap.show);
    setPlanAheadHint(planAheadShowsSettingsLine(snap.preference, snap.permission));
    setPlanAheadLabel(planAheadToggleAccessibilityLabel(snap.preference, snap.permission));
  }, []);

  const openPlanAheadSettings = useCallback(() => {
    Linking.openSettings();
  }, []);

  // Read only. Scheduling on foreground lives in ScheduleContext (`sync`),
  // which never calls requestPermissions.
  const refreshPlanAhead = useCallback(async () => {
    const seen = planAheadGen.current;
    try {
      const snap = await loadPlanAheadToggleState();
      if (seen !== planAheadGen.current) return;
      applyPlanAhead(snap);
    } catch {
      // Keep the switch. The next foreground reads again.
    }
  }, [applyPlanAhead]);

  useEffect(() => {
    void refreshPlanAhead();
  }, [refreshPlanAhead]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background') leave();
      // Live update while Settings is open. Does not prompt.
      if (next === 'active') void refreshPlanAhead();
    });
    return () => sub.remove();
  }, [leave, refreshPlanAhead]);

  useEffect(() => {
    setAllowanceParentGate(view === 'settings');
    if (view !== 'settings') setPayoutOpen(false);
    return () => setAllowanceParentGate(false);
  }, [view]);

  useEffect(() => {
    if (view !== 'settings') return;
    void refreshPlanAhead();
  }, [view, refreshPlanAhead]);

  const openUnlock = () => {
    setPinError('');
    setPinModal('unlock');
  };

  // Forgot PIN. From the unlock modal, let it finish closing first: iOS
  // won't present a second modal while one is still dismissing.
  const openRecover = (fromModal: boolean) => {
    setPinError('');
    if (!fromModal) {
      setPinModal('recover');
      return;
    }
    setPinModal(null);
    setTimeout(() => setPinModal('recover'), 450);
  };

  const openSetPin = () => {
    setPinError('');
    setPinModal('set');
  };

  const handleRecovered = async () => {
    setStoredPin(null);
    setPendingPin('');
    dispatchLock({ type: 'RECOVERED' });
    setPinModal(null);
    setRecovery(initialRecovery);
    showToast('잠금을 껐어요. 새 비밀번호를 정해 주세요', {
      label: '정하기',
      onPress: openSetPin,
    });
    try {
      await clearSettingsPin();
    } catch {
      showToast('잠금을 끄지 못했어요. 다시 시도해 주세요');
    }
  };

  const handleNotificationToggle = async (value: boolean) => {
    if (value) {
      const hasPermission = await requestNotificationPermissions();
      if (!hasPermission) {
        Alert.alert(
          '알림 권한 필요',
          '알림을 사용하려면 설정에서 권한을 허용해주세요.',
          [
            { text: '취소', style: 'cancel' },
            { text: '설정 열기', onPress: () => Linking.openSettings() },
          ]
        );
        return;
      }
      setNotificationEnabled(true);
      await saveNotificationsMasterEnabled(true);
      const settings = await loadNotificationSettings();
      await rescheduleUpcomingNotifications(schedules, settings);
      return;
    }

    setNotificationEnabled(false);
    await saveNotificationsMasterEnabled(false);
    await cancelAllNotifications();
  };

  const handlePlanAheadToggle = async (value: boolean) => {
    const snap = planAheadSnap.current;
    if (snap && planPlanAheadToggleTap(value, snap.preference, snap.permission) === 'open-settings') {
      openPlanAheadSettings();
      return;
    }
    planAheadGen.current += 1;
    if (!value) {
      setPlanAheadOn(false);
      setPlanAheadHint(false);
      setPlanAheadLabel('내일 준비하기');
      try {
        await turnPlanAheadOff();
      } catch {
        showToast('내일 준비 알림을 끄지 못했어요');
      }
    } else {
      try {
        await turnPlanAheadOn();
      } catch {
        showToast('내일 준비 알림을 켜지 못했어요');
      }
    }
    planAheadGen.current += 1;
    const seen = planAheadGen.current;
    try {
      const snap = await loadPlanAheadToggleState();
      if (seen !== planAheadGen.current) return;
      applyPlanAhead(snap);
    } catch {
      // The next foreground read corrects the switch.
    }
  };

  const handleLeadMinutes = async (minutes: NotificationLeadMinutes) => {
    setLeadMinutes(minutes);
    await saveNotificationLeadMinutes(minutes);
    if (notificationEnabled) {
      const settings = await loadNotificationSettings();
      await rescheduleUpcomingNotifications(schedules, settings);
    }
  };

  const handlePinSubmit = async (pin: string) => {
    const decision = decidePinStep({ mode: pinModal === 'recover' ? null : pinModal, pin, storedPin, pendingPin });
    switch (decision.kind) {
      case 'ignore':
        return;
      case 'error':
        setPinError(decision.message);
        return;
      case 'unlocked': {
        const resumeRestore = restoreAfterPin.current;
        restoreAfterPin.current = false;
        setPinError('');
        dispatchLock({ type: 'UNLOCK_OK' });
        setPinModal(null);
        // Let the PIN modal finish closing before the restore confirm.
        if (resumeRestore && allowanceParentGateOpen()) {
          setTimeout(() => { void beginRestoreRef.current(); }, 450);
        }
        return;
      }
      case 'toConfirm':
        setPinError('');
        setPendingPin(decision.pendingPin);
        setPinModal('confirm');
        return;
      case 'save': {
        // Close first so the screen responds at once; then persist.
        setPinError('');
        setPendingPin('');
        setStoredPin(decision.pin);
        dispatchLock({ type: 'ENABLED' });
        setPinModal(null);
        showToast('설정을 잠갔어요');
        try {
          await saveSettingsPin(decision.pin);
        } catch {
          setStoredPin(null);
          dispatchLock({ type: 'DISABLED' });
          showToast('잠금을 저장하지 못했어요. 다시 시도해 주세요');
        }
        return;
      }
      case 'clear': {
        const previous = storedPin;
        setPinError('');
        setStoredPin(null);
        dispatchLock({ type: 'DISABLED' });
        setPinModal(null);
        showToast('설정 잠금을 껐어요');
        try {
          await clearSettingsPin();
        } catch {
          setStoredPin(previous);
          dispatchLock({ type: 'ENABLED' });
          showToast('잠금을 끄지 못했어요. 다시 시도해 주세요');
        }
        return;
      }
    }
  };

  const handleAppIconTap = async (id: AppIconId) => {
    if (planAppIconTap(appIcon, id) === 'noop') return;
    const result = await setAppIcon(id);
    setAppIconId(nextAppIconAfterTap(appIcon, result));
    if (result.ok && result.changed) {
      playSelectionTick();
      return;
    }
    const message = appIconPickerMessage(result);
    if (message) showToast(message);
  };

  // 데이터 백업
  const handleBackup = async () => {
    try {
      console.log('백업 시작...');
      const data = await exportAllData();

      if (!data) {
        showToast('백업하지 못했어요. 다시 시도해 주세요');
        return;
      }

      const activityCount = data.activities.length;
      const scheduleCount = data.schedules.length;
      const hasDeletedDefaults = data.deletedDefaultIds.length > 0;
      const hasNotificationSettings = Object.keys(data.notificationSettings).length > 0;
      const hasNonDefaultMaster = data.notificationsEnabled === false;
      const hasNonDefaultLead = data.notificationLeadMinutes !== 5;
      const hasPin = Boolean(data.settingsPin);

      if (
        activityCount === 0
        && scheduleCount === 0
        && !hasDeletedDefaults
        && !hasNotificationSettings
        && !hasNonDefaultMaster
        && !hasNonDefaultLead
        && !hasPin
      ) {
        showToast('백업할 활동이나 일정이 아직 없어요');
        return;
      }

      console.log('백업 데이터:', {
        activities: activityCount,
        schedules: scheduleCount,
        version: data.version,
      });

      const jsonString = JSON.stringify(data, null, 2);
      const timestamp = toLocalDateString(new Date()).replace(/-/g, '');
      const fileName = `i하루-백업-${timestamp}.json`;

      // documentDirectory 사용 (사용자가 접근 가능한 위치)
      const directory = FileSystem.documentDirectory || FileSystem.cacheDirectory;

      if (!directory) {
        // 웹 환경 등의 경우
        showToast('이 기기에서는 백업 파일을 만들 수 없어요');
        return;
      }

      const fileUri = `${directory}${fileName}`;
      console.log('파일 저장 위치:', fileUri);

      // 파일 저장
      await FileSystem.writeAsStringAsync(fileUri, jsonString, {
        encoding: FileSystem.EncodingType.UTF8,
      });

      console.log('파일 저장 완료:', fileUri);

      // 공유 창으로 파일 앱·클라우드 등에 저장. iOS/Android 모두 공유 창은 사용자가
      // 실제로 저장했는지(취소했는지) 알려 주지 않으므로 "저장했어요"라고 하지 않는다.
      const isSharingAvailable = await Sharing.isAvailableAsync();
      if (!isSharingAvailable) {
        showToast('이 기기에서는 백업 파일을 내보낼 수 없어요');
        return;
      }

      // "마지막 백업 파일 만든 날"은 파일을 만들고 공유 창을 연 시각 (저장 여부는 알 수 없음).
      const createdAt = new Date().toISOString();
      await AsyncStorage.setItem(LAST_BACKUP_KEY, createdAt);
      setLastBackupAt(createdAt);

      try {
        await Sharing.shareAsync(fileUri, {
          mimeType: 'application/json',
          dialogTitle: '백업 파일 저장',
          UTI: 'public.json', // iOS
        });
        showToast(BACKUP_SHARE_CLOSED_MESSAGE);
      } catch (shareError: any) {
        console.error('공유 오류:', shareError);
        showToast('공유 창을 열지 못했어요. 다시 시도해 주세요');
      }
    } catch (error: any) {
      console.error('Backup error:', error);
      const errorMessage = error?.message || '알 수 없는 오류';
      showToast(`백업하지 못했어요: ${errorMessage}`);
    }
  };

  // 데이터 복원. A set PIN is entered again before the file picker.
  const beginRestore = async () => {
    try {
      Alert.alert(
        '데이터 복원',
        '기존 데이터가 모두 삭제되고 백업 파일의 데이터로 대체됩니다. 계속하시겠습니까?',
        [
          { text: '취소', style: 'cancel' },
          {
            text: '복원',
            style: 'destructive',
            onPress: async () => {
              try {
                const result = await DocumentPicker.getDocumentAsync({
                  type: 'application/json',
                  copyToCacheDirectory: true,
                });

                if (result.canceled) return;

                if (!result.assets || result.assets.length === 0) {
                  showToast('파일을 고르지 못했어요');
                  return;
                }

                const fileUri = result.assets[0].uri;

                // 파일 읽기
                const fileContent = await FileSystem.readAsStringAsync(fileUri, {
                  encoding: FileSystem.EncodingType.UTF8,
                });

                const data = parseBackupData(fileContent);
                if (!data) {
                  showToast('i하루 백업 파일이 아니에요');
                  return;
                }

                const success = await importAllData(data);
                if (success) {
                  const [, restoredSchedules] = await Promise.all([
                    reloadActivities(),
                    reloadSchedules(),
                    weekly.reload(),
                    rewardExpansion.reload(),
                  ]);
                  const enabled = await loadNotificationsMasterEnabled();
                  setNotificationEnabled(enabled);
                  setLeadMinutes(await loadNotificationLeadMinutes());
                  // The device PIN was not part of the restore. Leave the
                  // in-memory lock and storedPin as they are so they still
                  // match storage without a relaunch.
                  await cancelAllNotifications();
                  if (enabled) {
                    await rescheduleUpcomingNotifications(
                      restoredSchedules,
                      data.notificationSettings
                    );
                  }
                  showToast('복원했어요');
                } else {
                  showToast('복원하지 못했어요. 다시 시도해 주세요');
                }
              } catch (error) {
                console.error('Restore error:', error);
                showToast('백업 파일을 읽지 못했어요');
              }
            }
          }
        ]
      );
    } catch (error) {
      console.error('Restore error:', error);
      showToast('복원하지 못했어요. 다시 시도해 주세요');
    }
  };
  beginRestoreRef.current = beginRestore;

  const handleRestore = () => {
    if (decideRestoreGate(storedPin != null) === 'needPin' || (storedPin != null && !allowanceParentGateOpen())) {
      restoreAfterPin.current = true;
      setPinError('');
      setPinModal('unlock');
      return;
    }
    void beginRestore();
  };

  // 데이터 초기화
  const handleReset = () => {
    const P = DEVICE_MOVE_COPY.resetPrompt;
    Alert.alert(P.title, P.body, [
      { text: P.cancel, style: 'cancel' },
      { text: P.backupFirst, onPress: () => { void handleBackup(); } },
      { text: P.skip, style: 'destructive', onPress: confirmReset },
    ]);
  };

  const confirmReset = () => {
    Alert.alert(
      '데이터 초기화',
      '모든 활동과 일정 데이터가 삭제됩니다. 이 작업은 되돌릴 수 없습니다. 계속하시겠습니까?',
      [
        { text: '취소', style: 'cancel' },
        {
          text: '초기화',
          style: 'destructive',
          onPress: async () => {
            try {
              await clearAllData();
              resetActivities();
              resetSchedules();
              await weekly.reload();
              setNotificationEnabled(await loadNotificationsMasterEnabled());
              setLeadMinutes(await loadNotificationLeadMinutes());
              const pin = await loadSettingsPin();
              setStoredPin(pin);
              dispatchLock({ type: 'DATA_REPLACED', hasPin: Boolean(pin) });
              await cancelAllNotifications();
              Alert.alert('완료', '모든 데이터가 삭제되었습니다.');
            } catch (error) {
              console.error('Reset error:', error);
              Alert.alert('초기화 실패', '데이터 초기화 중 오류가 발생했습니다.');
            }
          }
        }
      ]
    );
  };

  return (
    <ScreenContainer style={isLandscape && styles.containerLandscape}>
      {view === 'placeholder' ? (
        <View style={[styles.lockGate, { paddingBottom: getVisibleAreaPaddingBottom(bottomChrome) }]} accessibilityLabel="설정 불러오는 중" />
      ) : view === 'gate' ? (
        <Pressable
          // Centred on the part of the screen the tab bar and ad don't cover.
          style={[styles.lockGate, { padding: space, paddingBottom: space + getVisibleAreaPaddingBottom(bottomChrome) }]}
          onPress={openUnlock}
          accessibilityRole="button"
          accessibilityLabel="설정이 잠겨 있어요. 잠금 풀기"
        >
          <IhIcon name="ih-lock" size={32} color={tokens.text.primary} />
          <Text style={styles.lockTitle}>설정이 잠겨 있어요</Text>
          <Text style={styles.lockMessage}>부모님만 바꿀 수 있게 잠가 두었어요.</Text>
          <View style={styles.lockButton}>
            <Text style={styles.lockButtonText}>잠금 풀기</Text>
          </View>
          <Pressable
            onPress={() => openRecover(false)}
            style={styles.forgotLink}
            accessibilityRole="button"
            hitSlop={8}
          >
            <Text style={styles.forgotLinkText}>비밀번호를 잊었어요</Text>
          </Pressable>
        </Pressable>
      ) : (
      <>
      <Animated.View
        pointerEvents={settingsCollapse.compactActive ? 'box-none' : 'none'}
        style={{
          opacity: settingsCollapse.motionProgress,
          // Paint above the scroll view that follows (a sibling wins without a zIndex).
          zIndex: 2,
          elevation: HEADER_ELEVATION,
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            right: 0,
            height: stickyMetrics.insetTop + stickyMetrics.compactHeight + 12,
            backgroundColor: tokens.bg.canvas,
          }}
        />
        <CollapsingHeaderBar
          testID="settings-header"
          metrics={stickyMetrics}
          expandedHeight={stickyMetrics.expandedHeight}
          accessoryHeight={0}
          shadow={getClayShadow(true)}
          heightProgress={settingsCollapse.heightProgress}
          motionProgress={settingsCollapse.motionProgress}
          compactActive={false}
          faded={false}
          pinTitle
          flat
          columnMaxWidth={contentColumnStyle(width)?.maxWidth}
          large={(
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              style={styles.settingsBarTitle}
            >
              {SETTINGS_BAR_TITLE}
            </Text>
          )}
        />
      </Animated.View>
      <Animated.ScrollView
        ref={(node) => {
          settingsCollapse.scrollRef.current = node as ScrollView | null;
        }}
        style={styles.scrollView}
        contentContainerStyle={[
          styles.content,
          { padding: space, paddingBottom: scrollEndPadding },
          contentColumnStyle(width),
        ]}
        showsVerticalScrollIndicator={false}
        onScroll={settingsCollapse.onScroll}
        onScrollEndDrag={settingsCollapse.onScrollEndDrag}
        onMomentumScrollEnd={settingsCollapse.onMomentumScrollEnd}
        scrollEventThrottle={settingsCollapse.scrollEventThrottle}
      >
        {/* 알림 섹션: 맨 위. sticky 설정 바는 이 섹션 위치로 전환된다. */}
        <View
          onLayout={(event) => {
            const next = {
              y: event.nativeEvent.layout.y,
              height: event.nativeEvent.layout.height,
            };
            setMeasuredHeader((prev) => (
              prev && prev.y === next.y && prev.height === next.height ? prev : next
            ));
          }}
          style={[styles.section, isCompact && styles.sectionCompact, !isCompact && styles.sectionTabletTop]}
        >
          <Text style={[styles.sectionTitle, { color: tokens.text.primary }, !isCompact && styles.sectionTitleTabletTop]}>설정</Text>

          {/* 알림 설정 */}
          <Pressable
            testID="settings-notification"
            accessibilityRole="switch"
            accessibilityLabel="알림"
            accessibilityState={{ checked: notificationEnabled }}
            onPress={() => { void handleNotificationToggle(!notificationEnabled); }}
            style={styles.settingItem}
          >
            <View
              style={styles.notificationLabel}
              importantForAccessibility="no-hide-descendants"
              accessibilityElementsHidden
            >
              <SettingsIcon name="ih-notification" />
              <Text style={styles.settingText}>알림</Text>
            </View>
            <View pointerEvents="none" importantForAccessibility="no-hide-descendants">
              <Switch
                value={notificationEnabled}
                onValueChange={handleNotificationToggle}
                trackColor={{ false: '#D1D5DB', true: tokens.action.primary }}
                thumbColor="#FFFFFF"
                ios_backgroundColor="#D1D5DB"
              />
            </View>
          </Pressable>
          <View style={styles.settingItem}>
            <SettingsIcon name="ih-plan" />
            <View style={styles.settingTextBlock}>
              <Text style={[styles.settingText, styles.settingTextInBlock]}>내일 준비하기</Text>
              <Text style={styles.settingSubText}>매일 저녁 8:30</Text>
            </View>
            <View style={styles.planAheadSwitch}>
              <Switch
                key={planAheadOn ? 'plan-ahead-on' : 'plan-ahead-off'}
                testID="settings-plan-ahead"
                accessibilityLabel={planAheadHint ? undefined : planAheadLabel}
                accessible={!planAheadHint}
                pointerEvents={planAheadHint ? 'none' : 'auto'}
                value={planAheadOn}
                onValueChange={handlePlanAheadToggle}
                trackColor={{ false: '#D1D5DB', true: tokens.action.primary }}
                thumbColor="#FFFFFF"
                ios_backgroundColor="#D1D5DB"
              />
              {planAheadHint ? (
                <Pressable
                  testID="settings-plan-ahead-toggle"
                  accessibilityRole="switch"
                  accessibilityState={{ checked: false }}
                  accessibilityLabel={planAheadLabel}
                  onPress={openPlanAheadSettings}
                  style={styles.planAheadSwitchHit}
                />
              ) : null}
            </View>
          </View>
          {planAheadHint ? (
            <View testID="settings-plan-ahead-hint" style={styles.planAheadDeniedRow}>
              <Text numberOfLines={1} style={styles.planAheadDeniedText}>{PLAN_AHEAD_SETTINGS_COPY.deniedLine}</Text>
              <Pressable
                testID="settings-plan-ahead-open-settings"
                accessibilityRole="link"
                accessibilityLabel={PLAN_AHEAD_SETTINGS_COPY.openSettings}
                onPress={openPlanAheadSettings}
                style={styles.planAheadSettingsLink}
              >
                <Text style={styles.planAheadSettingsLinkText}>{PLAN_AHEAD_SETTINGS_COPY.openSettings}</Text>
              </Pressable>
            </View>
          ) : null}
          <View style={styles.leadRow}>
            <Text style={styles.leadLabel}>알림 미리 받기</Text>
            <View style={styles.leadChips}>
              {NOTIFICATION_LEAD_OPTIONS.map((minutes) => (
                <SettingsOptionChip
                  key={minutes}
                  label={minutes === 0 ? '정각' : `${minutes}분 전`}
                  selected={leadMinutes === minutes}
                  onPress={() => handleLeadMinutes(minutes)}
                />
              ))}
            </View>
          </View>
        </View>

        {/* 보상 약속 섹션 */}
        <View
          style={[styles.section, isCompact && styles.sectionCompact]}
        >
          <Text style={[styles.sectionTitle, { color: tokens.text.primary }]}>보상 약속</Text>
          <View testID="settings-rate" accessibilityLabel={ALLOWANCE_TITLE}>
            <Text style={styles.leadLabel}>{ALLOWANCE_TITLE}</Text>
            <View style={styles.rateChips}>
              {ALLOWANCE_RATES.map((rate) => {
                const selected = allowanceRate === rate;
                return (
                  <SettingsOptionChip
                    key={rate}
                    label={formatAllowanceWon(rate)}
                    accessibilityLabel={formatAllowanceWon(rate)}
                    selected={selected}
                    onPress={() => {
                      setAllowanceRate(rate);
                      setRate(rate).then(ok => {
                        if (!ok) getRate().then(setAllowanceRate).catch(() => {});
                      });
                    }}
                  />
                );
              })}
            </View>
          </View>
          <Pressable
            testID="settings-payout"
            style={({ pressed }) => [styles.settingItem, pressed && styles.settingItemPressed]}
            onPress={() => setPayoutOpen(true)}
            accessibilityRole="button"
            accessibilityLabel={REWARD_COPY.payout}
          >
            <SettingsIcon name="ih-gift" />
            <Text style={styles.settingText}>{REWARD_COPY.payout}</Text>
            <SettingsIcon name="ih-chevron" size={24} />
          </Pressable>
          <Text style={styles.moneyNote}>{REWARD_COPY.noMoneyMoves}</Text>

          {expansionShown && (
          <Pressable
            style={({ pressed }) => [styles.settingItem, styles.settingItemLast, pressed && styles.settingItemPressed]}
            onPress={() => setShowExpansionSheet(true)}
            accessibilityRole="button"
            accessibilityLabel={`${EXPANSION_COPY.title}, ${expansionSummary}`}
          >
            <SettingsIcon name={rewardExpansion.expansion.unlocked ? 'ih-verified' : 'ih-add-circle'} />
            <View style={styles.settingTextBlock}>
              <Text style={styles.settingText}>{EXPANSION_COPY.title}</Text>
              <Text style={styles.settingSubText} numberOfLines={1}>{expansionSummary}</Text>
            </View>
            <SettingsIcon name="ih-chevron" size={24} />
          </Pressable>
          )}
        </View>

        {/* 화면 테마 섹션: 평면 라디오 2줄 */}
        <View style={[styles.section, isCompact && styles.sectionCompact]}>
          <Text style={[styles.sectionTitle, { color: tokens.text.primary }]}>화면 테마</Text>
          {THEME_OPTIONS.map((option, index) => {
            const selected = themeId === option.id;
            const last = index === THEME_OPTIONS.length - 1;
            return (
              <Pressable
                key={option.id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={option.label}
                onPress={() => setTheme(option.id)}
                style={[
                  styles.themeRow,
                  { borderBottomWidth: last ? 0 : 1, borderBottomColor: tokens.border.subtle },
                ]}
              >
                <View
                  style={[
                    styles.themeRadio,
                    { borderColor: selected ? tokens.action.primary : tokens.control.ring },
                  ]}
                >
                  {selected ? <View style={[styles.themeRadioDot, { backgroundColor: tokens.action.primary }]} /> : null}
                </View>
                <Text style={[styles.themeLabel, { color: tokens.text.primary }]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>

        <View style={[styles.section, isCompact && styles.sectionCompact]}>
          <Text style={[styles.sectionTitle, { color: tokens.text.primary }]}>시계 위치</Text>
          {/* 오른쪽 (기본) / 왼쪽 */}
          {CLOCK_POSITION_OPTIONS.map((option, index) => {
            const selected = clockSide === option.id;
            const last = index === CLOCK_POSITION_OPTIONS.length - 1;
            return (
              <Pressable
                key={option.id}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                accessibilityLabel={option.label}
                onPress={() => {
                  setClockSide(option.id);
                  writeClockPosition(AsyncStorage, option.id).catch(() => {});
                }}
                style={[
                  styles.themeRow,
                  { borderBottomWidth: last ? 0 : 1, borderBottomColor: tokens.border.subtle },
                ]}
              >
                <View
                  style={[
                    styles.themeRadio,
                    { borderColor: selected ? tokens.action.primary : tokens.control.ring },
                  ]}
                >
                  {selected ? <View style={[styles.themeRadioDot, { backgroundColor: tokens.action.primary }]} /> : null}
                </View>
                <Text style={[styles.themeLabel, { color: tokens.text.primary }]}>{option.label}</Text>
              </Pressable>
            );
          })}
        </View>

        {/* 앱 아이콘: 낮 해님 / 밤 해님 */}
        <View style={[styles.section, isCompact && styles.sectionCompact]}>
          <Text style={[styles.sectionTitle, { color: tokens.text.primary }]}>앱 아이콘</Text>
          <AppIconPicker selected={appIcon} onSelect={(id) => { void handleAppIconTap(id); }} />
        </View>

        {/* 설정 잠금 섹션: 화면 전체에서 진입점 1개 */}
        <View style={[styles.section, isCompact && styles.sectionCompact]}>
          <Text style={[styles.sectionTitle, { color: tokens.text.primary }]}>설정 잠금</Text>
          <Pressable
            style={({ pressed }) => [
              styles.settingItem,
              styles.settingItemLast,
              pressed && styles.settingItemPressed,
            ]}
            onPress={() => {
              setPinError('');
              setPinModal(storedPin ? 'remove' : 'set');
            }}
          >
            <SettingsIcon name={storedPin ? 'ih-lock' : 'ih-lock-open'} />
            <Text style={styles.settingText}>설정 잠금</Text>
            <Text style={[styles.stateText, storedPin && styles.stateTextOn]}>
              {storedPin ? '켜짐' : '꺼짐'}
            </Text>
            <SettingsIcon name="ih-chevron" size={24} />
          </Pressable>
        </View>

        {/* 앱 정보 섹션 */}
        <View style={[styles.section, isCompact && styles.sectionCompact]}>
          <Text style={[styles.sectionTitle, { color: tokens.text.primary }]}>앱 정보</Text>

          <View
            style={[styles.settingItem, { borderBottomColor: tokens.border.subtle }]}
            accessible
            accessibilityLabel={`${appName}, 버전 ${appVersion}`}
          >
            <Image
              source={require('../../assets/icon.png')}
              style={styles.appInfoIcon}
              resizeMode="contain"
            />
            <Text style={[styles.settingText, { color: tokens.text.primary }]}>{appName}</Text>
            <Text style={styles.stateText}>{appVersion}</Text>
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.settingItem,
              pressed && styles.settingItemPressed
            ]}
            onPress={() => setShowTerms(true)}
          >
            <SettingsIcon name="ih-document" />
            <Text style={styles.settingText}>이용약관</Text>
            <SettingsIcon name="ih-chevron" size={24} />
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.settingItem,
              pressed && styles.settingItemPressed
            ]}
            onPress={() => setShowPrivacy(true)}
          >
            <SettingsIcon name="ih-privacy" />
            <Text style={styles.settingText}>개인정보처리방침</Text>
            <SettingsIcon name="ih-chevron" size={24} />
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.settingItem,
              pressed && styles.settingItemPressed,
              styles.settingItemLast,
            ]}
            onPress={() => setShowLicense(true)}
          >
            <SettingsIcon name="ih-code" />
            <Text style={styles.settingText}>오픈소스 라이센스</Text>
            <SettingsIcon name="ih-chevron" size={24} />
          </Pressable>


        </View>
        {/* 기기 옮기기 섹션: 자주 쓰지 않아 맨 아래 */}
        <View style={[styles.section, isCompact && styles.sectionCompact]}>
          <Text style={[styles.sectionTitle, { color: tokens.text.primary }]}>{DEVICE_MOVE_COPY.section}</Text>

          <Pressable
            style={({ pressed }) => [
              styles.settingItem,
              pressed && styles.settingItemPressed
            ]}
            onPress={handleBackup}
          >
            <SettingsIcon name="ih-backup" />
            <View style={styles.settingTextBlock}>
              <Text style={[styles.settingText, styles.settingTextInBlock]}>{DEVICE_MOVE_COPY.backup}</Text>
              <Text style={styles.settingSubText}>{formatLastBackup(lastBackupAt)}</Text>
            </View>
            <SettingsIcon name="ih-chevron" size={24} />
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.settingItem,
              pressed && styles.settingItemPressed
            ]}
            onPress={handleRestore}
          >
            <SettingsIcon name="ih-restore" />
            <Text style={styles.settingText}>{DEVICE_MOVE_COPY.restore}</Text>
            <SettingsIcon name="ih-chevron" size={24} />
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.settingItem,
              styles.settingItemLast,
              styles.dangerItem,
              pressed && styles.settingItemPressed
            ]}
            onPress={handleReset}
          >
            <SettingsIcon name="ih-delete" color={SoftPopColors.error} />
            <Text style={[styles.settingText, styles.dangerText]}>데이터 초기화</Text>
            <SettingsIcon name="ih-chevron" size={24} />
          </Pressable>
        </View>
      </Animated.ScrollView>
      </>
      )}


      <WeeklyPromiseSheet
        visible={showPromiseSheet}
        promises={managed}
        limit={rewardExpansion.slotLimit}
        canExpand={!rewardExpansion.expansion.unlocked && expansionShown}
        today={todayKey}
        onSave={(id, input) => weekly.save(id, input, rewardExpansion.slotLimit)}
        onStop={weekly.stop}
        onOpenExpansion={openExpansionFromPromise}
        onClose={() => setShowPromiseSheet(false)}
      />

      <PayoutSheet
        visible={payoutOpen}
        onClose={() => setPayoutOpen(false)}
        onSave={(amount, memo) => recordPayout(amount, memo)}
      />

      <RewardExpansionSheet
        visible={showExpansionSheet && expansionShown}
        onClose={() => setShowExpansionSheet(false)}
        onMessage={text => showToast(text)}
      />

      <Toast
        message={toastMessage}
        visible={toastVisible}
        duration={toastAction ? 5000 : 2600}
        actionLabel={toastAction?.label}
        onAction={toastAction?.onPress}
        bottomOffset={tabBarOffset + 12}
        onHide={() => {
          setToastVisible(false);
          setToastAction(undefined);
        }}
      />

      {/* 약관 모달 */}
      <TermsModal
        visible={showTerms}
        onClose={() => setShowTerms(false)}
      />

      {/* 개인정보처리방침 모달 */}
      <PrivacyModal
        visible={showPrivacy}
        onClose={() => setShowPrivacy(false)}
      />

      {/* 오픈소스 라이센스 모달 */}
      <LicenseModal
        visible={showLicense}
        onClose={() => setShowLicense(false)}
      />

      <PinLockModal
        visible={pinModal !== null && pinModal !== 'recover'}
        onForgot={pinModal === 'unlock' ? () => {
          restoreAfterPin.current = false;
          openRecover(true);
        } : undefined}
        stepKey={pinModal ?? 'closed'}
        title={
          pinModal === 'unlock' ? '잠금 풀기'
            : pinModal === 'set' ? '잠금 숫자 4자리'
              : pinModal === 'confirm' ? '한 번 더 입력'
                : '잠금 끄기'
        }
        message={
          pinModal === 'unlock' ? '잠금 숫자 4자리를 눌러 주세요.'
            : pinModal === 'remove' ? '끄려면 지금 잠금 숫자 4자리를 눌러 주세요.'
            : pinModal === 'set' ? '아이가 설정을 바꾸지 못하게 잠가 두세요.'
            : pinModal === 'confirm' ? '같은 숫자 4자리를 다시 눌러 주세요.'
              : undefined
        }
        confirmLabel={pinModal === 'remove' ? '잠금 끄기' : '확인'}
        errorText={pinError}
        onCancel={() => {
          restoreAfterPin.current = false;
          setPinModal(null);
          setPinError('');
        }}
        onSubmit={handlePinSubmit}
      />
      <ParentCheckModal
        visible={pinModal === 'recover'}
        recovery={recovery}
        onRecoveryChange={setRecovery}
        onPass={handleRecovered}
        onCancel={() => setPinModal(null)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  themeCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 16,
    marginBottom: 16,
  },
  themeTitle: {
    fontSize: 17,
    lineHeight: 24,
    fontWeight: '700',
    marginBottom: 8,
  },
  themeRow: {
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 1,
  },
  themeRadio: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeRadioDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  themeLabel: {
    fontSize: 16,
    lineHeight: 24,
    fontWeight: '600',
    flex: 1,
  },
  appHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 16,
    backgroundColor: SoftPopColors.white,
    borderWidth: 2,
    borderColor: SoftPopColors.white,
  },
  appHeaderIcon: {
    width: 44,
    height: 44,
    borderRadius: 12,
  },
  appInfoIcon: {
    width: 36,
    height: 36,
    borderRadius: 10,
  },
  settingItemLast: {
    borderBottomWidth: 0,
  },
  appHeaderName: {
    fontSize: 24,
    color: SoftPopColors.text,
  },
  settingsBarTitle: {
    fontSize: 20,
    lineHeight: 28,
    color: SoftPopColors.text,
  },
  stateText: {
    fontSize: 16,
    color: SoftPopColors.textSecondary,
        marginRight: 4,
  },
  stateTextOn: {
    color: SoftPopColors.primary,
  },
  settingTextBlock: {
    flex: 1,
  },
  planAheadSwitch: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planAheadSwitchHit: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    minWidth: 44,
    minHeight: 44,
  },
  planAheadDeniedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingLeft: 48,
    marginTop: -8,
    marginBottom: 4,
  },
  planAheadDeniedText: {
    flexShrink: 1,
    fontSize: 13,
    color: SoftPopColors.textSecondary,
      },
  planAheadSettingsLink: {
    minHeight: 44,
    minWidth: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },
  planAheadSettingsLinkText: {
        fontSize: 15,
    color: '#1565C0',
  },
  settingTextInBlock: {
    flex: 0,
  },
  settingSubText: {
    fontSize: 13,
    color: SoftPopColors.textSecondary,
        marginTop: 2,
  },
  container: {
    flex: 1,
    backgroundColor: SoftPopColors.background, // Cream
  },
  containerLandscape: {
    paddingTop: 0,
  },
  scrollView: {
    flex: 1,
  },
  content: {
    padding: 32,
  },
  lockGate: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
  },
  lockTitle: {
    fontSize: 22,
        color: SoftPopColors.text,
  },
  lockMessage: {
    fontSize: 16,
        color: SoftPopColors.textSecondary,
    textAlign: 'center',
  },
  forgotLink: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 12,
    marginTop: 4,
  },
  forgotLinkText: {
        fontSize: 15,
    color: SoftPopColors.textSecondary,
    textDecorationLine: 'underline',
  },
  lockButton: {
    marginTop: 12,
    backgroundColor: SoftPopColors.primary,
    borderRadius: 12,
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  lockButtonText: {
    color: SoftPopColors.white,
        fontSize: 18,
  },
  leadRow: {
    paddingHorizontal: 16,
    paddingBottom: 16,
  },
  leadLabel: {
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
    color: SoftPopColors.text,
    marginBottom: 8,
  },
  leadChips: {
    flexDirection: 'row',
    gap: 8,
  },
  leadChip: {
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 16,
    backgroundColor: SoftPopColors.background,
  },
  leadChipActive: {
    backgroundColor: SoftPopColors.primary,
  },
  leadChipText: {
        color: SoftPopColors.textSecondary,
  },
  leadChipTextActive: {
    color: SoftPopColors.white,
  },
  rateChips: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 8,
  },
  rateChip: {
    minHeight: 44,
    minWidth: 72,
    paddingHorizontal: 16,
    borderRadius: 16,
    backgroundColor: SoftPopColors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rateChipOn: {
    backgroundColor: SoftPopColors.primary,
  },
  rateChipText: {
        fontSize: 16,
    color: SoftPopColors.text,
  },
  rateChipTextOn: {
    // White on primary (#FF6B6B) is 2.78:1. Ink on that fill is 4.57:1.
    color: SoftPopColors.text,
  },
  moneyNote: {
        fontSize: 13,
    lineHeight: 18,
    color: SoftPopColors.textSecondary,
    paddingHorizontal: 4,
    paddingBottom: 12,
  },
  appInfoCard: {
    backgroundColor: SoftPopColors.white,
    borderRadius: 16, // rounded-3xl
    padding: 32,
    alignItems: 'center',
    marginBottom: 32,
    borderWidth: 2,
    borderColor: SoftPopColors.white,
    // Soft floating effect
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0,
    shadowRadius: 8,
    elevation: 0,
  },
  appInfoCardCompact: {
    padding: 24,
    marginBottom: 16,
  },
  avatarContainer: {
    marginBottom: 20,
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: SoftPopColors.background,
    justifyContent: 'center',
    alignItems: 'center',
    // Soft shadow
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0,
    shadowRadius: 4,
    elevation: 0,
    overflow: 'hidden',
  },
  appIcon: {
    width: 96,
    height: 96,
    borderRadius: 48,
  },
  appName: {
    fontSize: 24,
    fontWeight: '700',
    color: SoftPopColors.text,
    marginBottom: 8,
    lineHeight: 32,
      },
  appVersion: {
    fontSize: 16,
    fontWeight: '600',
    color: SoftPopColors.textSecondary,
    lineHeight: 24,
      },
  section: {
    backgroundColor: 'transparent',
    borderWidth: 0,
    paddingHorizontal: 0,
    paddingVertical: 0,
    marginBottom: 32,
  },
  sectionCompact: {
    marginBottom: 24,
  },
  // iPad: top inset 32 (space) - 8 = 24 above the "설정" title.
  sectionTabletTop: {
    marginTop: -8,
  },
  // iPad r2 area A: 12 more off the "설정" title, so 32 - 8 - 12 = 12 below the safe area.
  sectionTitleTabletTop: {
    marginTop: -12,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    lineHeight: 24,
    color: SoftPopColors.text,
    marginBottom: 12,
      },
  notificationLabel: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  settingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 16,
    paddingHorizontal: 4,
    gap: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#EBEBEB',
  },
  settingItemPressed: {
    backgroundColor: SoftPopColors.background,
    transform: [{ scale: 0.98 }],
  },
  settingText: {
    fontSize: 18,
    fontWeight: '600',
    color: SoftPopColors.text,
    flex: 1,
    lineHeight: 24,
      },
  dangerItem: {
    borderBottomWidth: 0,
  },
  dangerText: {
    color: SoftPopColors.error,
    fontWeight: '700',
      },
});
