import React, { useEffect, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import * as SplashScreen from 'expo-splash-screen';
import { AppNavigator } from './src/navigation/AppNavigator';
import { bindTabDeepLinks, flushQueuedTab } from './src/navigation/tabDeepLink';
import { RootStackParamList } from './src/types';
import { ActivityProvider } from './src/contexts/ActivityContext';
import { ScheduleProvider } from './src/contexts/ScheduleContext';
import { WeeklyPromiseProvider } from './src/contexts/WeeklyPromiseContext';
import { RewardExpansionProvider } from './src/contexts/RewardExpansionContext';
import { ThemeProvider } from './src/contexts/ThemeContext';
import { ThemeReadySignal } from './src/contexts/ThemeContext';
import {
    createSplashGate,
    setFirstScreenLayoutListener,
    SPLASH_FADE_MS,
    SPLASH_SAFETY_TIMEOUT_MS,
} from './src/utils/splashGate';
import AppUpdatePrompt from './src/components/AppUpdatePrompt';
import { useAppUpdateBlocker } from './src/hooks/useAppUpdateBlocker';
import { useAndroidOrientationLock } from './src/hooks/useAndroidOrientationLock';

// 스플래시 스크린을 유지하도록 설정
SplashScreen.preventAutoHideAsync();
// 첫 화면으로 넘어갈 때 200ms 단발 페이드 (기본 테마 캔버스 #FFFFFF와의 색 차이를 부드럽게)
SplashScreen.setOptions({ duration: SPLASH_FADE_MS, fade: true });



const navigationRef = createNavigationContainerRef<RootStackParamList>();

export default function App() {
    useAndroidOrientationLock();
    // 예전 JS 스플래시 오버레이는 400ms 페이드인 뒤 스스로 사라져, 네이티브 스플래시가
    // 먼저 숨겨진 뒤 첫 화면이 그려지기 전까지 심볼 없는 크림 화면이 보였다.
    // 이제는 네이티브 스플래시만 쓰고, 첫 화면 레이아웃 + 테마 준비 뒤에 숨긴다.
    const [splashVisible, setSplashVisible] = useState(true);
    useAppUpdateBlocker('splash', splashVisible);

    const gateRef = React.useRef<ReturnType<typeof createSplashGate> | null>(null);
    if (gateRef.current === null) {
        gateRef.current = createSplashGate(() => SplashScreen.hideAsync(), () => setSplashVisible(false));
    }
    const splashGate = gateRef.current;

    useEffect(() => {
        const timer = setTimeout(() => splashGate.forceHide(), SPLASH_SAFETY_TIMEOUT_MS);
        return () => clearTimeout(timer);
    }, []);

    useEffect(() => bindTabDeepLinks(navigationRef), []);

    // 자식의 onLayout은 부모의 useEffect보다 먼저 올 수 있어 렌더 중에 등록한다.
    setFirstScreenLayoutListener(() => splashGate.onFirstLayout());

    return (
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#FFFBF2' }}>
            <SafeAreaProvider>
                <ThemeProvider>
                <ThemeReadySignal onReady={() => splashGate.onThemeReady()} />
                <NavigationContainer
                    ref={navigationRef}
                    onReady={() => flushQueuedTab(navigationRef)}
                >
                        <ActivityProvider>
                            <ScheduleProvider>
                            <WeeklyPromiseProvider>
                            <RewardExpansionProvider>
                                <StatusBar style="auto" />
                                <AppNavigator />
                                <AppUpdatePrompt />
                            </RewardExpansionProvider>
                            </WeeklyPromiseProvider>
                            </ScheduleProvider>
                        </ActivityProvider>
                </NavigationContainer>
                </ThemeProvider>
            </SafeAreaProvider>
        </GestureHandlerRootView>
    );
}
