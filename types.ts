export interface Person {
  id: string;
  name: string;
}

export interface Group {
  id: string;
  name: string;
  memberIds: string[];
}

export enum SplitType {
  EQUAL = 'EQUAL',
  EXACT = 'EXACT',
  PERCENTAGE = 'PERCENTAGE'
}

export interface SplitShare {
  personId: string;
  amount: number; // For EXACT, this is the amount. For PERCENTAGE, this is the %. For EQUAL, this is calculated.
  manuallySet?: boolean;
}

export interface Payer {
  personId: string;
  amount: number;
}

export interface Expense {
  id: string;
  description: string;
  amount: number;
  payerId?: string; // Deprecated, but kept for backward compatibility if needed
  payers?: Payer[]; // New standard for multi-payer
  date: string; // ISO string
  splitType: SplitType;
  shares: SplitShare[];
  createdAt: number;
}

export interface Balance {
  from: string; // Person ID
  to: string;   // Person ID
  amount: number;
}

export type View = 'dashboard' | 'bills' | 'add' | 'calculator' | 'people';

export interface AppData {
  people: Person[];
  groups: Group[];
  expenses: Expense[];
}