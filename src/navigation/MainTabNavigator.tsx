/**
 * 메인 하단 탭 네비게이션
 * Soft Pop 3D (Claymorphism) 디자인 적용
 */

import React from 'react';
import { BottomTabBar, BottomTabBarProps, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Platform, Pressable, Text, View, StyleSheet } from 'react-native';
import { MainTabParamList } from '../types';
import { IhIcon } from '../components/icons/IhIcon';
import { TabIconId, TabIcons } from '../constants/systemIcons';
import { notifyFirstScreenLayout } from '../utils/splashGate';

// 화면 임포트
import TodayScreen from '../screens/TodayScreen';
import PlanScheduleScreen from '../screens/PlanScheduleScreen';
import ActivitiesScreen from '../screens/ActivitiesScreen';
import ProfileScreen from '../screens/ProfileScreen';
import { useDesignTheme } from '../contexts/ThemeContext';
import { useLayout } from '../hooks/useLayout';
import { MIN_TOUCH_TARGET, TAB_BAR_HIT_SLOP, tabBarMaxWidth } from '../hooks/layoutMetrics';
import { subscribeTodayChrome, todayHidesTabBar } from '../utils/todayChrome';

const Tab = createBottomTabNavigator<MainTabParamList>();

// 커스텀 탭 바 버튼 (3D 효과)
// React Navigation's UIKit icon slot is 31×28 and the item centers its child,
// so the pressable would otherwise shrink under 44pt. minWidth/minHeight plus
// hitSlop keep the HIG target. Navigation also adds padding: 5, which clips
// the 11pt label inside the SE bar (60pt with an 8pt floor); zero it after
// that style so 오늘/계획/활동/설정 stay on one line at 320pt.
const CustomTabBarButton = ({
  children,
  onPress,
  onLongPress,
  accessibilityState,
  style,
  minHeight,
  minWidth,
  testID,
  ...rest
}: any) => {
  // v7 passes aria-selected; older props used accessibilityState.selected.
  const isSelected = Boolean(accessibilityState?.selected || rest['aria-selected']);

  return (
    <Pressable
      testID={testID}
      hitSlop={TAB_BAR_HIT_SLOP}
      accessibilityState={accessibilityState}
      style={({ pressed }) => [
        tabBarStyles.tabButton,
        style, // React Navigation 기본 스타일 (flex: 1 등)은 유지
        {
          minHeight,
          minWidth,
          padding: 0,
          paddingVertical: 0,
          paddingHorizontal: 0,
          justifyContent: 'center',
        },
        isSelected && tabBarStyles.tabButtonActive,
        pressed && { opacity: 0.72 },
      ]}
      onPress={onPress}
      onLongPress={onLongPress}
    >
      {children}
    </Pressable>
  );
};

/**
 * Full-width opaque bar, docked to the bottom. No pill, blur, or shadow (v1.3).
 * On tablets the tab items stay in the centred max-width slot from 1.2.2, while the
 * bar colour and its top hairline still run edge to edge.
 */
const DockedTabBar = (props: BottomTabBarProps) => {
  const { tier } = useLayout();
  const { tokens } = useDesignTheme();
  const maxWidth = tabBarMaxWidth(tier);
  const hidden = React.useSyncExternalStore(subscribeTodayChrome, todayHidesTabBar, todayHidesTabBar);
  if (hidden) return null;
  return (
    <View
      style={[tabBarStyles.bottomStack, maxWidth != null && { backgroundColor: tokens.tab.bar }]}
      pointerEvents="box-none"
    >
      {maxWidth != null && (
        <View
          pointerEvents="none"
          style={[tabBarStyles.edgeHairline, { backgroundColor: tokens.border.subtle }]}
        />
      )}
      <View
        style={[tabBarStyles.barSlot, maxWidth != null && { maxWidth }]}
        pointerEvents="box-none"
      >
        <BottomTabBar {...props} />
      </View>
    </View>
  );
};

const TabIcon = ({
  name,
  focused,
  accent,
  inactive,
}: {
  name: TabIconId;
  focused: boolean;
  accent: string;
  inactive: string;
}) => (
  <View style={tabBarStyles.iconSlot}>
    <View style={[tabBarStyles.accentBar, { backgroundColor: focused ? accent : 'transparent' }]} />
    <IhIcon
      name={focused ? TabIcons[name].fill : TabIcons[name].outline}
      size={24}
      color={focused ? accent : inactive}
    />
  </View>
);

const tabLabelFont = Platform.select({
  ios: 'System',
  android: 'sans-serif',
  default: 'System',
});

export const MainTabNavigator: React.FC = () => <MainTabs />;

const MainTabs: React.FC = () => {
  // Tier + safe-area aware geometry (SE/home-button: tighter bar with an 8pt
  // floor; notched phones and iPad unchanged). See getTabBarChrome.
  const { tabBarChrome } = useLayout();
  const { tokens } = useDesignTheme();
  const tabLabel = (text: string) =>
    ({ focused }: { focused: boolean }) => (
      <Text
        style={{
          color: focused ? tokens.tab.labelActive : tokens.tab.labelInactive,
          fontSize: 12,
          lineHeight: 16,
          fontWeight: focused ? '700' : '600',
          marginTop: 2,
          textAlign: 'center',
          fontFamily: tabLabelFont,
        }}
      >
        {text}
      </Text>
    );

  return (
    <View style={styles.navigatorRoot} onLayout={notifyFirstScreenLayout} collapsable={false}>
    <Tab.Navigator
      tabBar={(props) => <DockedTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: tokens.tab.labelActive,
        tabBarInactiveTintColor: tokens.tab.labelInactive,
        // 실제 탭 컨텐츠는 투명/플랫하게 두고, 배경은 tabBarBackground에서만 처리
        // The wrapper in FloatingTabBar floats; the bar itself stays in its flow.
        tabBarStyle: {
          paddingBottom: tabBarChrome.paddingBottom,
          paddingTop: 0,
          height: tabBarChrome.barHeight,
          backgroundColor: tokens.tab.bar,
          borderTopWidth: 1,
          borderTopColor: tokens.border.subtle,
          elevation: 0,
          shadowOpacity: 0,
        },
        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: '600',
          marginTop: 4,
          marginBottom: 0,
          textAlign: 'center',
          fontFamily: tabLabelFont,
          includeFontPadding: false,
          // Android 폰트 정렬 개선
          ...(Platform.OS === 'android' && {
            textAlignVertical: 'center',
          }),
        },
        tabBarIconStyle: {
          marginTop: 0,
          marginBottom: 0,
        },
        tabBarItemStyle: {
          paddingVertical: 0,
          paddingHorizontal: 0,
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
        },
        tabBarButton: (props) => (
          <CustomTabBarButton
            {...props}
            minHeight={tabBarChrome.buttonMinHeight}
            minWidth={tabBarChrome.buttonMinWidth}
          />
        ),
        // 플로팅 탭 바 배경 (실제 흰색 바 + 그림자 + 라운드)
        tabBarBackground: () => (
          <View
            style={[
              tabBarStyles.tabBarBackground,
              { backgroundColor: tokens.tab.bar, borderTopColor: tokens.border.subtle },
            ]}
          />
        ),
      }}
    >
      <Tab.Screen
        name="Today"
        component={TodayScreen}
        options={{
          title: '오늘의 일정',
          tabBarLabel: tabLabel('오늘'),
          tabBarAccessibilityLabel: '오늘의 일정',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="today" focused={focused} accent={tokens.tab.accent} inactive={tokens.tab.labelInactive} />
          ),
        }}
      />
      <Tab.Screen
        name="PlanSchedule"
        component={PlanScheduleScreen}
        options={{
          title: '일정 만들기',
          tabBarLabel: tabLabel('계획'),
          tabBarAccessibilityLabel: '일정 만들기',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="plan" focused={focused} accent={tokens.tab.accent} inactive={tokens.tab.labelInactive} />
          ),
        }}
      />
      <Tab.Screen
        name="Activities"
        component={ActivitiesScreen}
        options={{
          title: '활동 관리',
          tabBarLabel: tabLabel('활동'),
          tabBarAccessibilityLabel: '활동 관리',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="activity" focused={focused} accent={tokens.tab.accent} inactive={tokens.tab.labelInactive} />
          ),
        }}
      />
      <Tab.Screen
        name="Profile"
        component={ProfileScreen}
        options={{
          title: '설정',
          tabBarLabel: tabLabel('설정'),
          tabBarAccessibilityLabel: '설정',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="settings" focused={focused} accent={tokens.tab.accent} inactive={tokens.tab.labelInactive} />
          ),
        }}
      />
    </Tab.Navigator>
    </View>
  );
};

const styles = StyleSheet.create({
  navigatorRoot: {
    flex: 1,
  },
});

const tabBarStyles = StyleSheet.create({
  bottomStack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
  },
  barSlot: {
    width: '100%',
  },
  edgeHairline: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
  },
  iconSlot: {
    alignItems: 'center',
    justifyContent: 'flex-end',
    minWidth: 32,
  },
  accentBar: {
    width: 32,
    height: 2,
    borderRadius: 1,
    marginBottom: 4,
  },
  tabBarBackground: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#EBEBEB',
  },
  tabButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 0,
    paddingHorizontal: 0,
    borderRadius: 20,
    marginHorizontal: 2,
    // Floor only. Chrome passes a taller minHeight (48 on SE, 56 elsewhere)
    // after React Navigation's style, so this cannot force 56 into the 52pt SE band.
    minHeight: MIN_TOUCH_TARGET,
    minWidth: MIN_TOUCH_TARGET,
  },
  tabButtonActive: {
    backgroundColor: 'transparent',
  },
});

