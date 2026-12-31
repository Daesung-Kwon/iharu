import React from 'react';

function host(name) {
  const Comp = (props) => React.createElement(name, props, props.children);
  Comp.displayName = name;
  return Comp;
}

export const View = host('View');
export const Text = host('Text');
export const Pressable = host('Pressable');
export const StyleSheet = {
  create: (styles) => styles,
  absoluteFillObject: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 },
  flatten: (style) => style,
};
export const Platform = {
  OS: 'ios',
  select: (spec) => spec.ios ?? spec.default,
};
export const PanResponder = {
  create: () => ({ panHandlers: {} }),
};
export const Vibration = {
  vibrate: () => undefined,
};

export default {
  View,
  Text,
  Pressable,
  StyleSheet,
  Platform,
};
