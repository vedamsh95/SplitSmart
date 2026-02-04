import React from 'react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, Cell } from 'recharts';
import { Person, Balance } from '../types';

interface BalanceChartProps {
  balances: { personId: string; netBalance: number }[];
  people: Person[];
}

const BalanceChart: React.FC<BalanceChartProps> = ({ balances, people }) => {
  const data = balances.map(b => {
    const person = people.find(p => p.id === b.personId);
    return {
      name: person ? person.name : 'Unknown',
      amount: b.netBalance
    };
  }).filter(d => Math.abs(d.amount) > 0.01);

  if (data.length === 0) {
      return (
          <div className="h-40 flex items-center justify-center text-gray-400 text-sm border-2 border-dashed border-gray-200 rounded-lg">
              No active debts
          </div>
      )
  }

  return (
    <div className="h-48 w-full mt-4">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} layout="vertical" margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
          <XAxis type="number" hide />
          <YAxis type="category" dataKey="name" width={80} tick={{fontSize: 12}} />
          <Tooltip 
            cursor={{fill: 'transparent'}}
            contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}
          />
          <Bar dataKey="amount" radius={[0, 4, 4, 0]} barSize={20}>
            {data.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.amount >= 0 ? '#10b981' : '#ef4444'} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export default BalanceChart;