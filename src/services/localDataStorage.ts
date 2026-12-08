import * as SecureStore from 'expo-secure-store';
import { LocalDataController } from './localData';

export const localDataStorage = new LocalDataController(SecureStore);
