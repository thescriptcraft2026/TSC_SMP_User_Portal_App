import * as React from 'react';
import Svg, { Circle, Path } from 'react-native-svg';

type Props = {
  size?: number;
  color?: any;
};

/**
 * Reusable Votes checkmark-circle badge matching the Web Portal SVG.
 */
function Vote({ size = 14, ...props }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" {...props}>
      <Circle
        cx={12}
        cy={12}
        r={10.5}
        fill="#22c55e"
        stroke="#15803d"
        strokeWidth={1.5}
      />
      <Path
        d="M7.5 12.5L10.5 15.5L16.5 9"
        stroke="#ffffff"
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export default Vote;
