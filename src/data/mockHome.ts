import type { Room } from '../types/fhem';

// Synthetic offline preview data. No device names or readings from a real home.
export const rooms: Room[] = [
  {
    id: 'demo-living',
    name: 'Demo Living Room',
    icon: 'energy',
    devices: [
      { name: 'Demo Lamp', readings: [{ name: 'state', value: 'off', status: 'inactive' }] },
      { name: 'Demo Temperature', readings: [{ name: 'temperature', value: '21', unit: '°C' }] },
    ],
  },
  {
    id: 'demo-garden',
    name: 'Demo Garden',
    icon: 'water',
    devices: [{ name: 'Demo Sensor', readings: [{ name: 'humidity', value: '50', unit: '%' }] }],
  },
];
