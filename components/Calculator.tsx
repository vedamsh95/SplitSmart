import React, { useState } from 'react';
import { Delete, History, Users, Calendar, ArrowRight, Layers, Trash2, CheckCircle2, User, Check, Grid } from 'lucide-react';
import { Person, Group } from '../types';

export interface BatchItem {
    id: string;
    amount: number;
    description: string;
    payerId: string;
    involvedIds: string[];
    date: string;
}

interface CalculatorProps {
  onClose?: () => void;
  onSelectValue?: (value: number) => void;
  isEmbed?: boolean;
  people?: Person[];
  groups?: Group[];
  onSaveBatch?: (items: BatchItem[]) => void;
}

const Calculator: React.FC<CalculatorProps> = ({ onClose, onSelectValue, isEmbed = false, people = [], groups = [], onSaveBatch }) => {
  const [display, setDisplay] = useState('0');
  const [expression, setExpression] = useState('');
  const [history, setHistory] = useState<string[]>([]);
  const [showHistory, setShowHistory] = useState(false);

  // Batch / Builder State
  const [batchItems, setBatchItems] = useState<BatchItem[]>([]);
  const [showBatchList, setShowBatchList] = useState(false);
  
  // Current Item Config
  const [billName, setBillName] = useState('');
  const [payerId, setPayerId] = useState<string>('me');
  const [involvedIds, setInvolvedIds] = useState<string[]>(people.map(p => p.id));
  const [billDate, setBillDate] = useState(new Date().toISOString().split('T')[0]);

  const handlePress = (val: string) => {
    if (val === '=') {
      try {
        // eslint-disable-next-line no-eval
        const res = eval(expression + display).toString();
        setHistory(prev => [`${expression}${display} = ${res}`, ...prev].slice(0, 10));
        setDisplay(res);
        setExpression('');
      } catch (e) {
        setDisplay('Error');
        setExpression('');
      }
    } else if (val === 'C') {
      setDisplay('0');
      setExpression('');
      if (expression === '') {
          setBillName('');
      }
    } else if (val === 'DEL') {
      setDisplay(prev => prev.length > 1 ? prev.slice(0, -1) : '0');
    } else if (['+', '-', '*', '/'].includes(val)) {
      setExpression(expression + display + val);
      setDisplay('0');
    } else {
      setDisplay(prev => prev === '0' ? val : prev + val);
    }
  };

  const handleAddToBatch = () => {
      const val = parseFloat(display);
      if (isNaN(val) || val <= 0) return;
      
      const newItem: BatchItem = {
          id: crypto.randomUUID(),
          amount: val,
          description: billName || 'Item',
          payerId,
          involvedIds: [...involvedIds],
          date: billDate
      };
      
      setBatchItems(prev => [...prev, newItem]);
      
      // Reset for next item
      setDisplay('0');
      setBillName('');
      // Keep date, payer, and split selection as user might be entering multiple similar bills
  };

  const handleFinishBatch = () => {
      if (onSaveBatch) {
          onSaveBatch(batchItems);
          setBatchItems([]);
          setShowBatchList(false);
      }
  };

  const removeBatchItem = (id: string) => {
      setBatchItems(prev => prev.filter(i => i.id !== id));
  };

  const toggleInvolved = (id: string) => {
    setInvolvedIds(prev => {
        if (prev.includes(id)) {
            // Don't allow empty split
            if (prev.length === 1) return prev; 
            return prev.filter(p => p !== id);
        } else {
            return [...prev, id];
        }
    });
  };

  const activateGroup = (group: Group) => {
      // Exclusive Select
      setInvolvedIds([...group.memberIds]);
  };

  const toggleAll = () => {
    if (involvedIds.length === people.length) {
        setInvolvedIds([]);
    } else {
        setInvolvedIds(people.map(p => p.id));
    }
  };

  const buttons = [
    'C', 'DEL', '%', '/',
    '7', '8', '9', '*',
    '4', '5', '6', '-',
    '1', '2', '3', '+',
    '0', '.', 'H', '='
  ];

  return (
    <div className={`flex flex-col bg-white h-full ${!isEmbed ? '' : ''}`}>
      {!isEmbed && (
         <div className="p-4 bg-gray-50 border-b flex justify-between items-center z-20 shadow-sm min-h-[72px]">
             <div>
                 <h2 className="text-xl font-bold text-gray-800">Smart Builder</h2>
                 <p className="text-xs text-gray-500">Log & Split Expenses</p>
             </div>
             {batchItems.length > 0 && (
                 <button 
                    onClick={() => setShowBatchList(!showBatchList)}
                    className="flex items-center gap-2 bg-indigo-600 text-white px-4 py-2 rounded-full text-sm font-bold shadow-md hover:bg-indigo-700 transition-all"
                 >
                     <Layers className="w-4 h-4" />
                     <span>{batchItems.length}</span>
                 </button>
             )}
         </div>
      )}
      
      {/* Scrollable area for Display and List */}
      <div className="flex-1 flex flex-col relative overflow-hidden bg-gray-900">
         
         {/* Batch List Overlay */}
         {showBatchList && !isEmbed && (
             <div className="absolute inset-0 bg-gray-100 z-30 overflow-y-auto p-4 animate-in slide-in-from-top-10">
                 <div className="flex justify-between items-center mb-4">
                     <h3 className="font-bold text-lg">Queued Items ({batchItems.length})</h3>
                     <button onClick={() => setShowBatchList(false)} className="text-indigo-600 font-medium">Close</button>
                 </div>
                 <div className="space-y-3 pb-20">
                     {batchItems.map(item => (
                         <div key={item.id} className="bg-white p-3 rounded-xl shadow-sm border border-gray-200 flex justify-between items-center">
                             <div>
                                 <div className="font-bold text-gray-800">{item.description}</div>
                                 <div className="text-xs text-gray-500 mt-1">
                                     <span className="bg-indigo-50 text-indigo-700 px-1.5 py-0.5 rounded text-[10px] font-medium mr-2">
                                         {new Date(item.date).toLocaleDateString()}
                                     </span>
                                     <span>By {item.payerId === 'me' ? 'Me' : people.find(p=>p.id===item.payerId)?.name}</span>
                                 </div>
                             </div>
                             <div className="flex items-center gap-3">
                                 <span className="font-mono font-bold">${item.amount.toFixed(2)}</span>
                                 <button onClick={() => removeBatchItem(item.id)} className="text-red-400 hover:text-red-600"><Trash2 className="w-4 h-4"/></button>
                             </div>
                         </div>
                     ))}
                     {batchItems.length > 0 && (
                         <button 
                            onClick={handleFinishBatch}
                            className="w-full py-4 bg-indigo-600 text-white font-bold rounded-xl shadow-lg mt-4 flex items-center justify-center gap-2"
                         >
                             <CheckCircle2 className="w-5 h-5"/>
                             Process {batchItems.length} Expenses
                         </button>
                     )}
                 </div>
             </div>
         )}

        {/* Display */}
        <div className={`flex-1 p-6 flex flex-col justify-end items-end text-white relative z-10 transition-all ${showHistory ? 'justify-start' : ''}`}>
            {showHistory ? (
                <div className="w-full h-full overflow-y-auto text-right space-y-2 pr-2">
                    <div className="text-xs text-gray-400 mb-2 border-b border-gray-700 pb-1 flex justify-between">
                        <span>History</span>
                        <button onClick={() => setShowHistory(false)} className="text-indigo-400">Close</button>
                    </div>
                    {history.map((h, i) => (
                        <div key={i} className="text-gray-300 text-lg">{h}</div>
                    ))}
                    {history.length === 0 && <div className="text-gray-500 italic">No history</div>}
                </div>
            ) : (
                <>
                    <div className="text-gray-400 text-sm h-6">{expression}</div>
                    <div className="text-5xl font-light tracking-tight break-all">{display}</div>
                </>
            )}
        </div>
      </div>

      {/* Builder Controls - Only in standalone mode */}
      {!isEmbed && (
          <div className="bg-white border-t border-gray-100 p-2 space-y-2 z-20 shadow-[0_-5px_15px_rgba(0,0,0,0.05)]">
              {/* Row 1: Who and Date */}
              <div className="flex gap-2">
                  {/* Date Picker */}
                 <div className="relative">
                     <input 
                        type="date" 
                        value={billDate}
                        onChange={(e) => setBillDate(e.target.value)}
                        className="absolute inset-0 opacity-0 w-full h-full z-10"
                     />
                     <div className="h-10 pl-2 pr-3 bg-gray-100 rounded-lg flex items-center text-xs font-bold text-gray-700 border border-gray-200">
                         <Calendar className="w-4 h-4 mr-1.5 text-indigo-500" />
                         {new Date(billDate).toLocaleDateString(undefined, {month:'short', day:'numeric'})}
                     </div>
                 </div>
                 
                 {/* Paid By Dropdown */}
                 <div className="relative flex-1">
                     <select 
                        value={payerId}
                        onChange={(e) => setPayerId(e.target.value)}
                        className="absolute inset-0 opacity-0 w-full h-full z-10"
                     >
                         <option value="me">Me</option>
                         {people.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                     </select>
                     <div className="h-10 px-3 bg-gray-100 rounded-lg flex items-center justify-between text-xs font-bold text-gray-700 border border-gray-200">
                        <div className="flex items-center">
                            <span className="text-gray-400 font-normal mr-1">By:</span>
                            {payerId === 'me' ? 'Me' : people.find(p => p.id === payerId)?.name}
                        </div>
                        <User className="w-3 h-3 ml-1 opacity-50"/>
                     </div>
                 </div>
              </div>

              {/* Row 2: Split Chips */}
              <div className="flex items-center gap-1 overflow-x-auto no-scrollbar py-1">
                 <span className="text-[10px] font-bold text-gray-400 uppercase mr-1">Split:</span>
                 <button
                    onClick={toggleAll}
                    className={`h-7 px-3 rounded-md text-[10px] font-bold whitespace-nowrap transition-all border ${involvedIds.length === people.length ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-200'}`}
                 >
                     ALL
                 </button>

                 {/* Groups Section */}
                 {groups.length > 0 && (
                     <>
                        <div className="w-px h-4 bg-gray-300 mx-1"></div>
                        {groups.map(g => {
                             // Check if fully and exclusively selected for visual state
                             const isSelected = g.memberIds.length === involvedIds.length && g.memberIds.every(id => involvedIds.includes(id));
                             return (
                                <button
                                    key={g.id}
                                    onClick={() => activateGroup(g)}
                                    className={`h-7 px-2.5 rounded-md text-[10px] font-bold whitespace-nowrap transition-all border flex items-center ${isSelected ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-gray-500 border-gray-200'}`}
                                >
                                    <Grid className="w-3 h-3 mr-1" />
                                    {g.name}
                                </button>
                             )
                        })}
                        <div className="w-px h-4 bg-gray-300 mx-1"></div>
                     </>
                 )}

                 {people.map(p => {
                     const isSelected = involvedIds.includes(p.id);
                     return (
                         <button
                            key={p.id}
                            onClick={() => toggleInvolved(p.id)}
                            className={`h-7 px-2.5 rounded-md text-[10px] font-bold whitespace-nowrap transition-all border flex items-center ${isSelected ? 'bg-indigo-100 text-indigo-700 border-indigo-200' : 'bg-white text-gray-400 border-gray-200'}`}
                         >
                             {isSelected && <Check className="w-3 h-3 mr-1" />}
                             {p.name}
                         </button>
                     )
                 })}
              </div>

              {/* Row 3: Input and Add */}
              <div className="flex gap-2">
                  <input 
                     type="text" 
                     placeholder="Description (e.g. Milk)"
                     value={billName}
                     onChange={(e) => setBillName(e.target.value)}
                     className="flex-1 p-3 rounded-lg text-sm bg-gray-50 border border-gray-200 focus:bg-white focus:ring-2 focus:ring-indigo-500 outline-none font-medium"
                  />
                  <button 
                     onClick={handleAddToBatch}
                     className="bg-indigo-600 text-white px-5 rounded-lg font-bold text-sm shadow-md active:bg-indigo-700 flex items-center"
                  >
                      <Plus className="w-4 h-4 mr-1"/> ADD
                  </button>
              </div>
          </div>
      )}

      {/* Keypad */}
      <div className={`grid grid-cols-4 gap-px bg-gray-200 pb-safe-bottom`}>
        {buttons.map(btn => (
          <button
            key={btn}
            onClick={() => {
                if (btn === 'H') {
                    setShowHistory(!showHistory);
                } else {
                    handlePress(btn);
                }
            }}
            className={`
              h-14 text-xl font-medium active:bg-gray-300 transition-colors
              ${['/', '*', '-', '+', '='].includes(btn) ? 'bg-indigo-50 text-indigo-600' : 'bg-white text-gray-800'}
              ${btn === '=' ? 'bg-indigo-600 text-white active:bg-indigo-700' : ''}
            `}
          >
            {btn === 'DEL' ? <Delete className="mx-auto w-5 h-5" /> : btn === 'H' ? <History className="mx-auto w-5 h-5" /> : btn}
          </button>
        ))}
      </div>
      
      {/* Footer Action for Embed only */}
      {onSelectValue && isEmbed && (
        <button 
          onClick={() => {
              const val = parseFloat(display);
              if (!isNaN(val)) onSelectValue(val);
          }}
          className="bg-green-600 text-white p-4 font-bold text-lg w-full active:bg-green-700"
        >
          Use Value ({display})
        </button>
      )}
    </div>
  );
};

function Plus({ className }: { className?: string }) {
    return (
        <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className={className}><path d="M5 12h14"/><path d="M12 5v14"/></svg>
    )
}

export default Calculator;