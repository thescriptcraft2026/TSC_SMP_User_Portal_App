import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';

// Temporary iOS touch diagnostics. Overlay never participates in hit testing.
export default function HomeLayerOutline({ label, color }: { label: string; color: string }) {
  if (Platform.OS !== 'ios') return null;
  return (
    <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { borderWidth: 2, borderColor: color, zIndex: 999999 }]}>
      <Text style={{ position: 'absolute', top: 0, left: 0, backgroundColor: color, color: '#000', fontSize: 9 }}>{label}</Text>
    </View>
  );
}
