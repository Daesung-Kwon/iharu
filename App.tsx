import React, { useEffect } from 'react';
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
import CustomSplashScreen from './src/screens/SplashScreen';
import AppUpdatePrompt from './src/components/AppUpdatePrompt';
import { useAppUpdateBlocker } from './src/hooks/useAppUpdateBlocker';

// 스플래시 스크린을 유지하도록 설정
SplashScreen.preventAutoHideAsync();

const navigationRef = createNavigationContainerRef<RootStackParamList>();

export default function App() {
    const [isSplashFinished, setIsSplashFinished] = React.useState(false);
    useAppUpdateBlocker('splash', !isSplashFinished);
    useEffect(() => {
        SplashScreen.hideAsync().catch(() => {});
    }, []);

    useEffect(() => bindTabDeepLinks(navigationRef), []);

    return (
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#FFFBF2' }}>
            <SafeAreaProvider>
                <ThemeProvider>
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
                </ThemeProvider>
            </SafeAreaProvider>
        </GestureHandlerRootView>
    );
}
