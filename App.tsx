import React, { useEffect } from 'react';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { Text } from 'react-native';
import { AppNavigator } from './src/navigation/AppNavigator';
import { bindTabDeepLinks, flushQueuedTab } from './src/navigation/tabDeepLink';
import { RootStackParamList } from './src/types';
import { ActivityProvider } from './src/contexts/ActivityContext';
import { ScheduleProvider } from './src/contexts/ScheduleContext';
import { WeeklyPromiseProvider } from './src/contexts/WeeklyPromiseContext';
import { RewardExpansionProvider } from './src/contexts/RewardExpansionContext';
import CustomSplashScreen from './src/screens/SplashScreen';
import AppUpdatePrompt from './src/components/AppUpdatePrompt';
import { useAppUpdateBlocker } from './src/hooks/useAppUpdateBlocker';
import { useAndroidOrientationLock } from './src/hooks/useAndroidOrientationLock';

// 스플래시 스크린을 유지하도록 설정
SplashScreen.preventAutoHideAsync();

const navigationRef = createNavigationContainerRef<RootStackParamList>();

export default function App() {
    useAndroidOrientationLock();
    // 주아체 폰트 로드
    // 주의: 폰트 파일이 없으면 에러가 발생할 수 있으므로, 
    // assets/fonts/ 폴더에 BMJUA_ttf.ttf 파일을 추가해야 합니다.
    const [fontsLoaded, fontError] = useFonts({
        'BMJUA': require('./assets/fonts/BMJUA_ttf.ttf'),
    });

    const [isSplashFinished, setIsSplashFinished] = React.useState(false);
    useAppUpdateBlocker('splash', !isSplashFinished || (!fontsLoaded && !fontError));
    useEffect(() => {
        if (fontsLoaded) {
            if (__DEV__) {
                console.log('✅ 주아체 폰트 로드 성공: BMJUA');
            }
            // 전역 Text 컴포넌트에 폰트 적용
            // @ts-ignore
            if (Text.defaultProps) {
                // @ts-ignore
                Text.defaultProps.style = { fontFamily: 'BMJUA' };
            }
            SplashScreen.hideAsync();
        } else if (fontError) {
            if (__DEV__) {
                console.warn('❌ 주아체 폰트 로드 실패:', fontError);
                console.warn('시스템 기본 폰트를 사용합니다.');
            }
            SplashScreen.hideAsync();
        }
    }, [fontsLoaded, fontError]);

    useEffect(() => bindTabDeepLinks(navigationRef), []);

    // 폰트가 로드되기 전에는 null 반환 (네이티브 스플래시 스크린 표시)
    if (!fontsLoaded && !fontError) {
        return null;
    }

    // 폰트 로드 에러가 있어도 앱은 계속 실행 (시스템 폰트 사용)
    if (fontError && __DEV__) {
        console.warn('주아체 폰트 로드 실패:', fontError);
        console.warn('시스템 기본 폰트를 사용합니다. assets/fonts/BMJUA_ttf.ttf 파일을 확인하세요.');
    }

    return (
        <GestureHandlerRootView style={{ flex: 1 }}>
            <SafeAreaProvider>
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
                                {!isSplashFinished && (
                                    <CustomSplashScreen onFinish={() => setIsSplashFinished(true)} />
                                )}
                            </RewardExpansionProvider>
                            </WeeklyPromiseProvider>
                            </ScheduleProvider>
                        </ActivityProvider>
                </NavigationContainer>
            </SafeAreaProvider>
        </GestureHandlerRootView>
    );
}
