/**
 * DraggableActivityCard 컴포넌트
 * 드래그 가능한 활동 카드 (일정 만들기 화면용)
 * Soft Pop 3D (Claymorphism) 디자인 적용
 */

import React, { useRef, useEffect } from 'react';
import { View, Text, StyleSheet, Animated, Pressable } from 'react-native';
import { UiIcon } from './icons/UiIcon';
import { Activity } from '../types';
import ActivityIcon from './ActivityIcon';
import { SoftPopColors } from '../constants/theme';
import { activityMarker } from '../constants/designTokens';
import { useDesignTheme } from '../contexts/ThemeContext';

interface DraggableActivityCardProps {
    activity: Activity;
    onDragStart?: () => void;
    onDragEnd?: () => void;
    onPress?: () => void;
    isDragging?: boolean;
    /** Horizontal phone strip; list remains the tablet two-pane row. */
    variant?: 'list' | 'chip';
}

export default function DraggableActivityCard({
    activity,
    onDragStart,
    onDragEnd,
    onPress,
    isDragging = false,
    variant = 'list',
}: DraggableActivityCardProps) {
    const isChip = variant === 'chip';
    const { tokens } = useDesignTheme();
    const marker = activityMarker(activity.category, tokens);

    const scaleAnim = useRef(new Animated.Value(1)).current;
    const opacityAnim = useRef(new Animated.Value(1)).current;

    const handlePress = () => {
        if (isChip) {
            onPress?.();
            return;
        }
        if (!isDragging) {
            onPress?.();
        }
    };

    const handleLongPress = () => {
        console.log('Card long pressed:', activity.name);
        onDragStart?.();
        scaleAnim.setValue(1);
        Animated.timing(opacityAnim, {
            toValue: 1,
            duration: 180,
            useNativeDriver: true,
        }).start();
    };

    useEffect(() => {
        if (isDragging) {
            scaleAnim.setValue(1);
            Animated.timing(opacityAnim, {
                toValue: 1,
                duration: 180,
                useNativeDriver: true,
            }).start();
        } else {
            scaleAnim.setValue(1);
            Animated.timing(opacityAnim, {
                toValue: 1,
                duration: 180,
                useNativeDriver: true,
            }).start();
            onDragEnd?.();
        }
    }, [isDragging]);

    const animatedStyle = {
        transform: [{ scale: scaleAnim }],
        opacity: opacityAnim,
    };

    return (
        <Pressable
            onPress={handlePress}
            onLongPress={handleLongPress}
            delayLongPress={isChip ? 200 : 500} // Horizontal chip scroller steals a 500ms press
            style={isChip ? styles.chipPressable : undefined}
        >
            {({ pressed }) => (
                <Animated.View
                    style={[
                        styles.card,
                        isChip && styles.chip,
                        styles.tabletCard,
                        animatedStyle,
                        isDragging && styles.cardDragging,
                        pressed && !isDragging && styles.cardPressed,
                    ]}
                >
                    {!isChip && (
                        <View pointerEvents="none" style={[styles.categoryBar, { backgroundColor: marker.ink }]} />
                    )}
                    {isDragging && (
                        <View style={[styles.draggingBadge, isChip && styles.chipDraggingBadge]}>
                            <Text style={styles.draggingBadgeText}>선택</Text>
                        </View>
                    )}

                    <View style={[styles.leftGroup, isChip && styles.chipIconGroup]}>
                        {!isChip && (
                            <View style={styles.dragHandle}>
                                <UiIcon
                                    name="drag-handle"
                                    size={22}
                                    color={isDragging ? SoftPopColors.primary : SoftPopColors.textSecondary}
                                />
                            </View>
                        )}
                        <View style={[styles.emojiContainer, isChip && styles.chipEmoji]}>
                            <ActivityIcon
                                activity={activity}
                                size={isChip ? 44 : 48}
                                flat={!tokens.tintCards}
                                color={tokens.tintCards ? undefined : marker.ink}
                            />
                        </View>
                    </View>

                    <View style={[styles.infoContainer, isChip && styles.chipInfo]}>
                        <Text
                            style={[styles.name, isChip && styles.chipName]}
                            numberOfLines={1}
                            ellipsizeMode="tail"
                            adjustsFontSizeToFit
                            minimumFontScale={0.85}
                            lineBreakStrategyIOS="hangul-word"
                        >
                            {activity.name}
                        </Text>
                        <View style={styles.durationContainer}>
                            <UiIcon
                                name="schedule"
                                size={isChip ? 12 : 16}
                                color={SoftPopColors.textSecondary}
                            />
                            <Text style={[styles.duration, isChip && styles.chipDuration]}>
                                {activity.durationMinutes}분
                            </Text>
                        </View>
                    </View>
                </Animated.View>
            )}
        </Pressable>
    );
}

const styles = StyleSheet.create({
    tabletCard: {
        backgroundColor: '#F7F9F9',
        borderWidth: 1,
        borderColor: '#EBEBEB',
        overflow: 'hidden',
    },
    categoryBar: {
        position: 'absolute',
        left: 0,
        top: 12,
        bottom: 12,
        width: 4,
        borderTopRightRadius: 2,
        borderBottomRightRadius: 2,
    },
    card: {
        flexDirection: 'row',
        alignItems: 'center',
        borderRadius: 16,
        padding: 20,
        marginBottom: 12,
        backgroundColor: SoftPopColors.white,
        borderWidth: 2,
        borderColor: SoftPopColors.white,
        // Soft floating effect
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0,
        shadowRadius: 8,
        elevation: 0,
        minHeight: 88,
    },
    cardPressed: {
        transform: [{ translateY: 2 }],
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0,
        shadowRadius: 4,
        elevation: 0,
    },
    leftGroup: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 4, // 드래그 핸들과 이모지를 최대한 붙임
    },
    dragHandle: {
        justifyContent: 'center',
        paddingRight: 0, // 패딩 제거
    },
    emojiContainer: {
        justifyContent: 'center',
        alignItems: 'center',
    },
    infoContainer: {
        flex: 1,
        gap: 8,
        marginLeft: 12, // 왼쪽 그룹과 텍스트 영역 사이 간격만 유지
    },
    name: {
        fontSize: 17,
        fontWeight: '600',
        color: SoftPopColors.text,
        lineHeight: 22,
                flexShrink: 1,
        width: '100%',
    },
    durationContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 8,
    },
    duration: {
        fontSize: 14,
        color: SoftPopColors.textSecondary,
        lineHeight: 20,
            },
    cardDragging: {
        borderWidth: 4,
        borderColor: SoftPopColors.primary,
        backgroundColor: SoftPopColors.todaySurface,
        // Strong shadow for dragging
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0,
        shadowRadius: 12,
        elevation: 0,
    },
    draggingBadge: {
        position: 'absolute',
        top: 8,
        right: 8,
        backgroundColor: SoftPopColors.primary,
        borderRadius: 12,
        paddingHorizontal: 12,
        paddingVertical: 8,
        // 3D effect
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0,
        shadowRadius: 4,
        elevation: 0,
    },
    draggingBadgeText: {
        fontSize: 12,
        color: SoftPopColors.white,
        fontWeight: '700',
            },
    chipDraggingBadge: {
        top: 4,
        right: 4,
        paddingHorizontal: 8,
        paddingVertical: 4,
    },
    chipPressable: {
        width: 112,
    },
    chip: {
        width: 112,
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 12,
        marginBottom: 0,
        minHeight: 0,
        gap: 4,
    },
    chipIconGroup: {
        justifyContent: 'center',
    },
    chipEmoji: {
        alignItems: 'center',
        justifyContent: 'center',
    },
    chipInfo: {
        flex: 0,
        alignItems: 'center',
        marginLeft: 0,
        gap: 2,
        width: '100%',
    },
    chipName: {
        fontSize: 13,
        lineHeight: 18,
        textAlign: 'center',
        width: '100%',
    },
    chipDuration: {
        fontSize: 12,
        lineHeight: 16,
    },
});

