import React, { useState, useEffect } from 'react';
import { Person, SplitType, SplitShare, Group, Payer } from '../types';
import { X, Calculator as CalcIcon, Plus, Check, Calendar, Grid, AlertCircle, Users } from 'lucide-react';
import Calculator from './Calculator';

interface ExpenseFormProps {
  people: Person[];
  groups?: Group[];
  onSave: (data: any) => void;
  onCancel: () => void;
  initialData?: any;
  onAddPerson: (name: string) => Person;
}

const ExpenseForm: React.FC<ExpenseFormProps> = ({ people, groups = [], onSave, onCancel, initialData, onAddPerson }) => {
  const [description, setDescription] = useState(initialData?.description || '');
  const [amount, setAmount] = useState<number | ''>(initialData?.amount || '');
  
  // Payer State
  const [payerMode, setPayerMode] = useState<'single' | 'multiple'>(initialData?.payers?.length > 1 ? 'multiple' : 'single');
  const [singlePayerId, setSinglePayerId] = useState(initialData?.payerId || initialData?.payers?.[0]?.personId || 'me');
  const [multiPayers, setMultiPayers] = useState<{[key: string]: number}>(
      initialData?.payers?.reduce((acc: any, p: Payer) => ({...acc, [p.personId]: p.amount}), {}) || {}
  );

  const [splitType, setSplitType] = useState<SplitType>(initialData?.splitType || SplitType.EQUAL);
  const [date, setDate] = useState(initialData?.date ? new Date(initialData.date).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]);
  
  const [involvedIds, setInvolvedIds] = useState<string[]>(
    initialData?.involvedIds || [] 
  );
  
  const [manualShares, setManualShares] = useState<{[key: string]: number}>(
    initialData?.shares?.reduce((acc: any, s: SplitShare) => ({...acc, [s.personId]: s.amount}), {}) || {}
  );

  const [showCalculator, setShowCalculator] = useState(false);
  const [newPersonName, setNewPersonName] = useState('');
  const [showAddPerson, setShowAddPerson] = useState(false);
  const [showValidationModal, setShowValidationModal] = useState(false);

  useEffect(() => {
    if (initialData?.involvedNames) {
      const ids: string[] = [];
      initialData.involvedNames.forEach((name: string) => {
        const lowerName = name.toLowerCase();
        let person = people.find(p => p.name.toLowerCase() === lowerName);
        if (['me', 'i', 'myself'].includes(lowerName)) {
            person = people.find(p => p.id === 'me');
        }

        if (person) {
          ids.push(person.id);
        } else {
          const newPerson = onAddPerson(name);
          ids.push(newPerson.id);
        }
      });
      const uniqueIds = Array.from(new Set(ids));
      if (uniqueIds.length > 0) setInvolvedIds(uniqueIds);
      
      if (initialData.payerName) {
         const lowerPayer = initialData.payerName.toLowerCase();
         if (['me', 'i'].includes(lowerPayer)) {
             setSinglePayerId('me');
         } else {
             const p = people.find(per => per.name.toLowerCase() === lowerPayer);
             if (p) setSinglePayerId(p.id);
         }
      }
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialData]);

  const togglePerson = (id: string) => {
    if (involvedIds.includes(id)) {
        setInvolvedIds(prev => prev.filter(p => p !== id));
    } else {
      setInvolvedIds(prev => [...prev, id]);
    }
  };

  const activateGroup = (group: Group) => {
      setInvolvedIds([...group.memberIds]);
  };

  const handleCreatePerson = () => {
      if(newPersonName.trim()) {
          const p = onAddPerson(newPersonName);
          setInvolvedIds(prev => [...prev, p.id]);
          setNewPersonName('');
          setShowAddPerson(false);
      }
  }

  const getDistributedShares = (): SplitShare[] => {
    const numPeople = involvedIds.length;
    const totalAmount = Number(amount) || 0;

    if (numPeople === 0) return [];

    if (splitType === SplitType.EQUAL) {
      const share = totalAmount / numPeople;
      return involvedIds.map(id => ({ personId: id, amount: share }));
    } 
    
    return involvedIds.map(id => ({
        personId: id,
        amount: manualShares[id] || 0
    }));
  };

  const handleSave = () => {
    if (!description || !amount) return;
    if (involvedIds.length === 0) {
        setShowValidationModal(true);
        return;
    }
    
    // Validate Payers
    let finalPayers: Payer[] = [];
    if (payerMode === 'single') {
        finalPayers = [{ personId: singlePayerId, amount: Number(amount) }];
    } else {
        const totalPaid = Object.values(multiPayers).reduce((a: number, b: number) => a + b, 0);
        if (Math.abs(totalPaid - Number(amount)) > 0.01) {
             alert(`Paid amounts ($${totalPaid}) do not match total ($${amount})`);
             return;
        }
        finalPayers = Object.entries(multiPayers)
            .filter(([_, amt]) => (amt as number) > 0)
            .map(([pid, amt]) => ({ personId: pid, amount: amt as number }));
            
        if (finalPayers.length === 0) {
            alert("Please select who paid.");
            return;
        }
    }
    
    // Validate Splits
    if (splitType === SplitType.EXACT) {
        const totalShare = involvedIds.reduce((sum, id) => sum + (manualShares[id] || 0), 0);
        if (Math.abs(totalShare - Number(amount)) > 0.01) {
            alert(`Split amounts (${totalShare}) do not match total (${amount})`);
            return;
        }
    }
    
    if (splitType === SplitType.PERCENTAGE) {
        const totalPercent = involvedIds.reduce((sum, id) => sum + (manualShares[id] || 0), 0);
        if (Math.abs(totalPercent - 100) > 0.1) {
            alert(`Percentages (${totalPercent}%) must equal 100%`);
            return;
        }
        const shares = involvedIds.map(id => ({
            personId: id,
            amount: (Number(amount) * (manualShares[id] || 0)) / 100
        }));
        onSave({ 
            description, 
            amount: Number(amount), 
            payerId: finalPayers[0].personId, // Backwards compat
            payers: finalPayers,
            splitType, 
            shares, 
            date: new Date(date).toISOString() 
        });
        return;
    }

    onSave({
      description,
      amount: Number(amount),
      payerId: finalPayers[0].personId, // Backwards compat
      payers: finalPayers,
      splitType,
      shares: getDistributedShares(),
      date: new Date(date).toISOString()
    });
  };

  return (
    <div className="flex flex-col h-full bg-gray-50 animate-in fade-in">
      <div className="flex items-center justify-between p-4 border-b border-gray-100 bg-white">
        <button onClick={onCancel} className="text-gray-500 font-medium">Cancel</button>
        <h2 className="text-lg font-bold text-gray-800">{initialData ? 'Edit Expense' : 'Add Expense'}</h2>
        <button 
          onClick={handleSave}
          disabled={!description || !amount}
          className="text-indigo-600 font-bold disabled:opacity-50"
        >
          Save
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4 pb-32">
        
        {/* Card 1: Main Info */}
        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm space-y-4">
            <div>
                <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Description</label>
                <input
                    type="text"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Lunch at Burger King"
                    className="w-full text-lg font-medium outline-none placeholder:text-gray-300"
                />
            </div>

            <div className="h-px bg-gray-100 w-full" />

            <div className="flex gap-4">
                <div className="flex-1">
                    <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Date</label>
                    <input 
                        type="date"
                        value={date}
                        onChange={(e) => setDate(e.target.value)}
                        className="w-full text-sm font-medium outline-none bg-transparent"
                    />
                </div>
                <div className="w-px bg-gray-100" />
                <div className="flex-1">
                    <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Amount</label>
                    <div className="flex items-center">
                        <span className="text-gray-400 mr-1">$</span>
                        <input
                            type="number"
                            inputMode="decimal"
                            value={amount}
                            onChange={(e) => setAmount(e.target.value === '' ? '' : parseFloat(e.target.value))}
                            className="w-full text-lg font-bold outline-none placeholder:text-gray-300"
                            placeholder="0.00"
                        />
                        <button onClick={() => setShowCalculator(true)} className="text-indigo-600 ml-2">
                            <CalcIcon className="w-5 h-5" />
                        </button>
                    </div>
                </div>
            </div>
        </div>

        {/* Card 2: Payer */}
        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm">
          <div className="flex justify-between items-center mb-3">
              <label className="block text-xs font-bold text-gray-400 uppercase">Paid by</label>
              <button 
                onClick={() => setPayerMode(payerMode === 'single' ? 'multiple' : 'single')}
                className="text-[10px] font-bold text-indigo-600 bg-indigo-50 px-2 py-1 rounded-md"
              >
                  {payerMode === 'single' ? 'Switch to Multi-Payer' : 'Switch to Single Payer'}
              </button>
          </div>
          
          {payerMode === 'single' ? (
              <div className="flex gap-2 overflow-x-auto no-scrollbar">
                {people.map(person => (
                  <button
                    key={person.id}
                    onClick={() => setSinglePayerId(person.id)}
                    className={`
                      px-4 py-2 rounded-full text-sm font-bold whitespace-nowrap transition-colors
                      ${singlePayerId === person.id 
                        ? 'bg-indigo-600 text-white shadow-md shadow-indigo-200' 
                        : 'bg-gray-50 border border-gray-100 text-gray-600'}
                    `}
                  >
                    {person.name}
                  </button>
                ))}
              </div>
          ) : (
              <div className="space-y-2">
                  {people.map(person => (
                      <div key={person.id} className="flex items-center justify-between p-2 rounded-lg border border-gray-50 hover:bg-gray-50">
                          <span className="text-sm font-medium text-gray-700">{person.name}</span>
                          <div className="flex items-center gap-1">
                              <span className="text-xs text-gray-400">$</span>
                              <input 
                                  type="number"
                                  className="w-20 p-1 text-right text-sm border rounded"
                                  placeholder="0"
                                  value={multiPayers[person.id] || ''}
                                  onChange={(e) => setMultiPayers({...multiPayers, [person.id]: parseFloat(e.target.value)})}
                              />
                          </div>
                      </div>
                  ))}
                  <div className="text-right text-xs font-bold text-gray-400 mt-2">
                      Total Paid: ${Object.values(multiPayers).reduce((a: number,b: number) => a+(b||0), 0).toFixed(2)} / ${Number(amount)||0}
                  </div>
              </div>
          )}
        </div>

        {/* Card 3: Split */}
        <div className="bg-white p-4 rounded-xl border border-gray-100 shadow-sm relative">
          <label className="block text-xs font-bold text-gray-400 uppercase mb-3">Split Method</label>
          <div className="flex p-1 bg-gray-100 rounded-lg mb-4">
             {Object.values(SplitType).map((type) => (
                 <button
                    key={type}
                    onClick={() => setSplitType(type)}
                    className={`flex-1 py-1.5 text-xs font-bold rounded-md capitalize transition-all ${splitType === type ? 'bg-white text-indigo-600 shadow-sm' : 'text-gray-500'}`}
                 >
                     {type.toLowerCase()}
                 </button>
             ))}
          </div>

          <div className="space-y-3">
            <div className="flex items-center justify-between mb-2">
                <span className="text-sm font-bold text-gray-700">
                    Involved 
                    {involvedIds.length === 0 && <span className="text-red-500 ml-2 text-xs">(Select someone!)</span>}
                </span>
                <button onClick={() => setShowAddPerson(!showAddPerson)} className="text-indigo-600 text-xs font-bold flex items-center bg-indigo-50 px-2 py-1 rounded-md">
                    <Plus className="w-3 h-3 mr-1" /> New Person
                </button>
            </div>
            
            {showAddPerson && (
                <div className="flex gap-2 mb-4 animate-in fade-in slide-in-from-top-2">
                    <input 
                        className="flex-1 p-2 border rounded-lg text-sm" 
                        placeholder="Name"
                        value={newPersonName}
                        onChange={e => setNewPersonName(e.target.value)}
                    />
                    <button onClick={handleCreatePerson} className="p-2 bg-indigo-600 text-white rounded-lg"><Check className="w-4 h-4"/></button>
                </div>
            )}
            
            {groups.length > 0 && (
                <div className="flex gap-2 flex-wrap mb-4 pb-2 border-b border-gray-50">
                    {groups.map(g => {
                        const isSelected = g.memberIds.length === involvedIds.length && g.memberIds.every(id => involvedIds.includes(id));
                        return (
                            <button
                                key={g.id}
                                onClick={() => activateGroup(g)}
                                className={`text-[10px] px-3 py-1.5 rounded-full border flex items-center gap-1 font-bold transition-all ${isSelected ? 'bg-purple-600 text-white border-purple-600 shadow-md' : 'bg-white text-gray-500 border-gray-200 hover:border-purple-300'}`}
                            >
                                <Grid className="w-3 h-3" />
                                {g.name}
                            </button>
                        );
                    })}
                </div>
            )}

            <div className="grid grid-cols-1 gap-2">
              {people.map(person => {
                const isSelected = involvedIds.includes(person.id);
                return (
                  <div key={person.id} className={`flex items-center p-3 rounded-lg border transition-all ${isSelected ? 'border-indigo-200 bg-indigo-50/50' : 'border-gray-100 bg-white opacity-60'}`}>
                    <button 
                        onClick={() => togglePerson(person.id)}
                        className={`w-5 h-5 rounded-full border flex items-center justify-center mr-3 transition-colors ${isSelected ? 'bg-indigo-600 border-indigo-600' : 'border-gray-300 bg-white'}`}
                    >
                        {isSelected && <Check className="w-3 h-3 text-white" />}
                    </button>
                    <div className="flex-1 font-bold text-sm text-gray-800">{person.name}</div>
                    {isSelected && splitType !== SplitType.EQUAL && (
                        <div className="flex items-center gap-1 w-24">
                             {splitType === SplitType.PERCENTAGE && <span className="text-xs text-gray-500">%</span>}
                             {splitType === SplitType.EXACT && <span className="text-xs text-gray-500">$</span>}
                             <input 
                                type="number"
                                className="w-full text-right p-1 bg-white border rounded text-sm font-bold"
                                value={manualShares[person.id] || ''}
                                onChange={(e) => setManualShares({...manualShares, [person.id]: parseFloat(e.target.value)})}
                                placeholder="0"
                             />
                        </div>
                    )}
                    {isSelected && splitType === SplitType.EQUAL && (
                         <div className="text-sm font-bold text-gray-500">
                             ${(Number(amount) / involvedIds.length || 0).toFixed(2)}
                         </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {showCalculator && (
        <div className="absolute inset-0 z-[60] bg-white flex flex-col">
            <div className="flex justify-between items-center p-4 bg-gray-50 border-b">
                <h3 className="font-bold">Calculator</h3>
                <button onClick={() => setShowCalculator(false)} className="text-indigo-600 font-medium">Close</button>
            </div>
            <div className="flex-1">
                <Calculator 
                    isEmbed 
                    onSelectValue={(val) => {
                        setAmount(val);
                        setShowCalculator(false);
                    }} 
                />
            </div>
        </div>
      )}

      {showValidationModal && (
          <div className="absolute inset-0 z-[70] bg-black/20 backdrop-blur-sm flex items-center justify-center p-6 animate-in fade-in">
              <div className="bg-white p-6 rounded-2xl shadow-xl w-full max-w-sm text-center">
                  <div className="w-12 h-12 bg-red-100 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
                      <AlertCircle className="w-6 h-6" />
                  </div>
                  <h3 className="text-lg font-bold text-gray-900 mb-2">Who is splitting this?</h3>
                  <p className="text-gray-500 mb-6 text-sm">You must select at least one person or a group to split this expense with.</p>
                  <button onClick={() => setShowValidationModal(false)} className="w-full py-3 bg-indigo-600 text-white font-bold rounded-xl">
                      Okay, I'll select someone
                  </button>
              </div>
          </div>
      )}
    </div>
  );
};

export default ExpenseForm;