import { AppData, Person, Expense } from '../types';

const STORAGE_KEY = 'splitsmart_v1_data';

const DEFAULT_DATA: AppData = {
  people: [
    { id: 'me', name: 'Me' }
  ],
  groups: [],
  expenses: []
};

export const loadData = (): AppData => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_DATA;
    const parsed = JSON.parse(raw);
    // Ensure all keys exist for backward compatibility
    return {
        ...DEFAULT_DATA,
        ...parsed,
        groups: parsed.groups || [] // Fallback for old data
    };
  } catch (e) {
    console.error("Failed to load data", e);
    return DEFAULT_DATA;
  }
};

export const saveData = (data: AppData): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch (e) {
    console.error("Failed to save data", e);
  }
};

export const generateId = (): string => {
  return crypto.randomUUID();
};