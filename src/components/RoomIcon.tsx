import Ionicons from '@expo/vector-icons/Ionicons';
import type { Room } from '../types/fhem';

const names: Record<Room['icon'], React.ComponentProps<typeof Ionicons>['name']> = {
  print: 'print-outline', energy: 'flash-outline', garage: 'car-outline',
  heat: 'thermometer-outline', logic: 'git-branch-outline', solar: 'sunny-outline',
  system: 'hardware-chip-outline', water: 'water-outline', weather: 'partly-sunny-outline',
};

export function RoomIcon({ type, color, size = 22 }: { type: Room['icon']; color: string; size?: number }) {
  return <Ionicons name={names[type]} size={size} color={color} />;
}
