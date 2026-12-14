import Svg, { Circle, Path, Rect } from 'react-native-svg'

export function KalahubMark({ size = 40 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64" fill="none" accessibilityLabel="Kalahub leaf and K mark">
      <Rect x="2" y="2" width="60" height="60" rx="20" fill="#284F3B" />
      <Path d="M20 16v32" stroke="#F7F5EB" strokeWidth="5" strokeLinecap="round" />
      <Path d="M23 32c4-10 13-16 25-15-2 11-10 18-22 18" fill="#F2C447" />
      <Path d="M23 33c11-1 20 5 23 16-12 3-21-3-24-15" fill="#E8EDDD" />
      <Path d="M27 32c5-5 10-9 16-11M28 35c6 1 11 4 15 9" stroke="#284F3B" strokeWidth="1.7" strokeLinecap="round" />
      <Circle cx="49" cy="12" r="2" fill="#F2C447" />
    </Svg>
  )
}
