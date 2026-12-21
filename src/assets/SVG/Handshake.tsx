import * as React from 'react';
import Svg, { Path } from 'react-native-svg';

type Props = {
  size?: number;
  color?: any;
};

function Handshake({ size = 18, color = '#101010', ...props }: Props) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" {...props}>
      <Path
        d="M11 17L13 19A1 1 0 1 0 16 16"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M14 14L16.5 16.5A1 1 0 1 0 19.5 13.5L15.62 9.62A3 3 0 0 0 11.38 9.62L10.5 10.5A1 1 0 1 1 7.5 7.5L10.31 4.69A5.79 5.79 0 0 1 17.37 3.82L17.84 4.1A2 2 0 0 0 19.26 4.35L21 4"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M21 3L22 14H20"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M3 3L2 14L8.5 20.5A1 1 0 1 0 11.5 17.5"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <Path
        d="M3 4H11"
        stroke={color}
        strokeWidth={1.75}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export default Handshake;
