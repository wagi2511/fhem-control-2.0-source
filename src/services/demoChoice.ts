import { localDataStorage } from './localDataStorage';
import { DEMO_CHOICE_KEY } from './storageKeys';

export type DemoChoice = 'demo' | 'server';

export async function loadDemoChoice(): Promise<DemoChoice | null> {
  const value = await localDataStorage.getItemAsync(DEMO_CHOICE_KEY);
  return value === 'demo' || value === 'server' ? value : null;
}

export async function saveDemoChoice(choice: DemoChoice): Promise<void> {
  await localDataStorage.setItemAsync(DEMO_CHOICE_KEY, choice);
}
