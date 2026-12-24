/**
 * 하루 해님. Celebration modal uses the cheer face at about 120pt.
 * Layers can render apart so the popup can animate rays, body, and face independently.
 */

import React from 'react';
import Svg, { Circle, Ellipse, Path, Rect } from 'react-native-svg';
import {
  HARU_BODY,
  HARU_COLORS,
  HARU_FACES,
  HARU_RAY,
  HARU_VIEWBOX,
  HaruMood,
  HaruShape,
} from './haruSunGeometry';

export type HaruSunLayer = 'all' | 'rays' | 'body' | 'face';

type HaruSunProps = {
  mood?: HaruMood;
  size?: number;
  layer?: HaruSunLayer;
};

type LayerProps = {
  size?: number;
};

function FaceShape({ shape, index }: { shape: HaruShape; index: number }) {
  if (shape.tag === 'circle') {
    return (
      <Circle
        key={index}
        cx={shape.cx}
        cy={shape.cy}
        r={shape.r}
        fill={shape.fill}
        stroke={shape.stroke}
        strokeWidth={shape.strokeWidth}
        opacity={shape.opacity}
        strokeLinecap="round"
      />
    );
  }
  if (shape.tag === 'ellipse') {
    return (
      <Ellipse
        key={index}
        cx={shape.cx}
        cy={shape.cy}
        rx={shape.rx}
        ry={shape.ry}
        fill={shape.fill}
        stroke={shape.stroke}
        strokeWidth={shape.strokeWidth}
        strokeLinecap="round"
      />
    );
  }
  return (
    <Path
      key={index}
      d={shape.d}
      fill={shape.fill}
      stroke={shape.stroke}
      strokeWidth={shape.strokeWidth}
      strokeLinecap="round"
    />
  );
}

function HaruSvg({ size, children }: { size: number; children: React.ReactNode }) {
  return (
    <Svg
      width={size}
      height={size}
      viewBox={`0 0 ${HARU_VIEWBOX} ${HARU_VIEWBOX}`}
      accessible={false}
      pointerEvents="none"
    >
      {children}
    </Svg>
  );
}

function Rays() {
  return (
    <>
      {HARU_RAY.angles.map((angle) => (
        <Rect
          key={angle}
          x={HARU_RAY.x}
          y={HARU_RAY.y}
          width={HARU_RAY.width}
          height={HARU_RAY.height}
          rx={HARU_RAY.rx}
          fill={HARU_COLORS.ray}
          transform={`rotate(${angle} ${HARU_RAY.origin} ${HARU_RAY.origin})`}
        />
      ))}
    </>
  );
}

function Body() {
  return <Circle cx={HARU_BODY.cx} cy={HARU_BODY.cy} r={HARU_BODY.r} fill={HARU_COLORS.body} />;
}

function Face({ mood }: { mood: HaruMood }) {
  return (
    <>
      {HARU_FACES[mood].map((shape, index) => (
        <FaceShape key={index} shape={shape} index={index} />
      ))}
    </>
  );
}

export function HaruSunRays({ size = 120 }: LayerProps) {
  return (
    <HaruSvg size={size}>
      <Rays />
    </HaruSvg>
  );
}

export function HaruSunBody({ size = 120 }: LayerProps) {
  return (
    <HaruSvg size={size}>
      <Body />
    </HaruSvg>
  );
}

export function HaruSunFace({ mood = 'cheer', size = 120 }: { mood?: HaruMood; size?: number }) {
  return (
    <HaruSvg size={size}>
      <Face mood={mood} />
    </HaruSvg>
  );
}

export function HaruSun({ mood = 'cheer', size = 120, layer = 'all' }: HaruSunProps) {
  if (layer === 'rays') return <HaruSunRays size={size} />;
  if (layer === 'body') return <HaruSunBody size={size} />;
  if (layer === 'face') return <HaruSunFace mood={mood} size={size} />;

  return (
    <HaruSvg size={size}>
      <Rays />
      <Body />
      <Face mood={mood} />
    </HaruSvg>
  );
}
