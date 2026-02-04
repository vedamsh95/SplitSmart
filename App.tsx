import React, { useState, useEffect, useMemo } from 'react';
import { Plus, Users, Receipt, LayoutDashboard, Calculator as CalcIcon, Trash2, Edit2, Check, Grid, X, Save, RefreshCw, ArrowRight, Banknote, ArrowLeft, History, TrendingUp, TrendingDown, ArrowDown, FileText, PieChart, Download, ArrowUpDown, ArrowUp, ArrowDown as ArrowDownIcon } from 'lucide-react';
import { AppData, Person, Group, Expense, View, Balance, SplitType, Payer } from './types';
import { loadData, saveData, generateId } from './services/storage';
import ExpenseForm from './components/ExpenseForm';
import Calculator, { BatchItem } from './components/Calculator';
import BalanceChart from './components/BalanceChart';

type ExtendedView = View | 'settlements';
type DetailTab = 'net' | 'gross' | 'history';

const App: React.FC = () => {
  const [data, setData] = useState<AppData>(loadData);
  const [currentView, setCurrentView] = useState<ExtendedView>('dashboard');
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [selectedRelationshipId, setSelectedRelationshipId] = useState<string | null>(null);
  const [activeDetailTab, setActiveDetailTab] = useState<DetailTab>('net');
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [aiDraftData, setAiDraftData] = useState<any>(null);
  
  const [peopleViewMode, setPeopleViewMode] = useState<'members' | 'groups'>('members');
  const [newMemberName, setNewMemberName] = useState('');
  
  const [editingPersonId, setEditingPersonId] = useState<string | null>(null);
  const [editNameValue, setEditNameValue] = useState('');
  
  const [editingGroupId, setEditingGroupId] = useState<string | null>(null);
  const [groupNameValue, setGroupNameValue] = useState('');
  const [groupMembersValue, setGroupMembersValue] = useState<string[]>([]);
  const [showGroupModal, setShowGroupModal] = useState(false);

  // Sort states
  const [billsSortOrder, setBillsSortOrder] = useState<'newest' | 'oldest'>('newest');
  const [historySortOrder, setHistorySortOrder] = useState<'newest' | 'oldest'>('newest');

  // Payer Install State
  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);

  useEffect(() => {
    saveData(data);
  }, [data]);

  useEffect(() => {
    const handler = (e: any) => {
      e.preventDefault();
      setDeferredPrompt(e);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) return;
    deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setDeferredPrompt(null);
    }
  };

  // Derived state: Calculate balances with Multi-Payer logic
  const balances = useMemo(() => {
    const netBalances: { [id: string]: number } = {};
    data.people.forEach(p => netBalances[p.id] = 0);

    data.expenses.forEach(exp => {
      // Handle legacy expenses or new multi-payer expenses
      const payers = exp.payers || (exp.payerId ? [{ personId: exp.payerId, amount: exp.amount }] : []);
      
      // Credit payers
      payers.forEach(p => {
          netBalances[p.personId] = (netBalances[p.personId] || 0) + p.amount;
      });

      // Debit consumers
      exp.shares.forEach(share => {
        netBalances[share.personId] = (netBalances[share.personId] || 0) - share.amount;
      });
    });

    return Object.entries(netBalances)
      .map(([id, amount]) => ({ personId: id, netBalance: amount }))
      .sort((a, b) => a.netBalance - b.netBalance);
  }, [data]);

  const totalSpent = useMemo(() => {
      return data.expenses.reduce((sum, e) => sum + e.amount, 0);
  }, [data]);

  // Calculate Specific "Who owes Whom" settlements (Simplified Debt Graph)
  const settlements = useMemo(() => {
      let debtors = balances.filter(b => b.netBalance < -0.01).map(b => ({ ...b, netBalance: -b.netBalance }));
      let creditors = balances.filter(b => b.netBalance > 0.01);
      
      debtors.sort((a, b) => b.netBalance - a.netBalance);
      creditors.sort((a, b) => b.netBalance - a.netBalance);

      const result: { from: string; to: string; amount: number }[] = [];
      let i = 0;
      let j = 0;

      while (i < debtors.length && j < creditors.length) {
          const debtor = debtors[i];
          const creditor = creditors[j];
          const amount = Math.min(debtor.netBalance, creditor.netBalance);
          
          if (amount > 0) {
              result.push({ from: debtor.personId, to: creditor.personId, amount });
          }

          debtor.netBalance -= amount;
          creditor.netBalance -= amount;

          if (debtor.netBalance < 0.01) i++;
          if (creditor.netBalance < 0.01) j++;
      }
      return result;
  }, [balances]);

  const handleAddExpense = (expenseData: any) => {
    const newExpense: Expense = {
      id: editingExpense ? editingExpense.id : generateId(),
      description: expenseData.description,
      amount: expenseData.amount,
      payerId: expenseData.payerId, // legacy support
      payers: expenseData.payers, // new support
      date: expenseData.date || new Date().toISOString(),
      splitType: expenseData.splitType,
      shares: expenseData.shares,
      createdAt: Date.now()
    };

    setData(prev => {
      if (editingExpense) {
        return {
          ...prev,
          expenses: prev.expenses.map(e => e.id === editingExpense.id ? newExpense : e)
        };
      }
      return { ...prev, expenses: [newExpense, ...prev.expenses] };
    });
    
    setEditingExpense(null);
    setAiDraftData(null);
    setCurrentView('bills');
    setSelectedPersonId(null);
    setSelectedRelationshipId(null);
  };

  const handleSaveBatchFromCalculator = (items: BatchItem[]) => {
      const newExpenses: Expense[] = items.map(item => {
          const expense: Expense = {
            id: generateId(),
            description: item.description || 'Quick Expense',
            amount: item.amount,
            payerId: item.payerId,
            payers: [{ personId: item.payerId, amount: item.amount }],
            date: new Date(item.date).toISOString(),
            splitType: SplitType.EQUAL,
            shares: [],
            createdAt: Date.now()
          };

          const uniqueInvolved = [...new Set(item.involvedIds)];
          if (uniqueInvolved.length > 0) {
              const share = item.amount / uniqueInvolved.length;
              expense.shares = uniqueInvolved.map(id => ({ personId: id, amount: share }));
          } else {
              expense.shares = [{ personId: item.payerId, amount: item.amount }];
          }

          return expense;
      });

      setData(prev => ({ ...prev, expenses: [...newExpenses, ...prev.expenses] }));
      alert(`Processed ${items.length} items successfully!`);
      setCurrentView('bills');
  };

  const handleDeleteExpense = (id: string) => {
      if (window.confirm('Delete this expense?')) {
          setData(prev => ({
              ...prev,
              expenses: prev.expenses.filter(e => e.id !== id)
          }));
      }
  };

  const handleResetExpenses = () => {
      if (window.confirm('Are you sure you want to delete ALL expenses? This cannot be undone.')) {
          setData(prev => ({
              ...prev,
              expenses: []
          }));
          setSelectedPersonId(null);
          setSelectedRelationshipId(null);
      }
  };

  // --- PERSON CRUD ---
  const handleAddPerson = (name: string): Person => {
      const newPerson = { id: generateId(), name };
      setData(prev => ({ ...prev, people: [...prev.people, newPerson] }));
      return newPerson;
  };

  const handleUpdatePerson = (id: string) => {
      if (editNameValue.trim()) {
          setData(prev => ({
              ...prev,
              people: prev.people.map(p => p.id === id ? { ...p, name: editNameValue } : p)
          }));
          setEditingPersonId(null);
          setEditNameValue('');
      }
  };

  const handleDeletePerson = (id: string) => {
      if (window.confirm('Delete this person? This will affect historical data display.')) {
           setData(prev => ({
               ...prev,
               people: prev.people.filter(p => p.id !== id),
               groups: prev.groups.map(g => ({
                   ...g,
                   memberIds: g.memberIds.filter(mid => mid !== id)
               }))
           }));
      }
  };

  // --- GROUP CRUD ---
  const openGroupModal = (group?: Group) => {
      if (group) {
          setEditingGroupId(group.id);
          setGroupNameValue(group.name);
          setGroupMembersValue(group.memberIds);
      } else {
          setEditingGroupId(null);
          setGroupNameValue('');
          setGroupMembersValue([]);
      }
      setShowGroupModal(true);
  };

  const saveGroup = () => {
      if (!groupNameValue.trim()) return;
      if (editingGroupId) {
          setData(prev => ({
              ...prev,
              groups: prev.groups.map(g => g.id === editingGroupId ? { ...g, name: groupNameValue, memberIds: groupMembersValue } : g)
          }));
      } else {
          const newGroup: Group = {
              id: generateId(),
              name: groupNameValue,
              memberIds: groupMembersValue
          };
          setData(prev => ({ ...prev, groups: [...prev.groups, newGroup] }));
      }
      setShowGroupModal(false);
  };

  const deleteGroup = (id: string) => {
      if (window.confirm('Delete this group?')) {
          setData(prev => ({
              ...prev,
              groups: prev.groups.filter(g => g.id !== id)
          }));
      }
  };

  // --- RENDERS ---

  const renderDashboard = () => (
    <div className="space-y-6 pb-20 animate-in fade-in">
      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <h1 className="text-3xl font-bold text-gray-900 mb-1">Total Expenses</h1>
        <div className="text-4xl font-black text-indigo-600 tracking-tight">
            ${totalSpent.toFixed(2)}
        </div>
        <p className="text-gray-500 text-sm mt-1">{data.expenses.length} bills tracked</p>
      </div>

      <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100">
        <div className="flex justify-between items-center mb-4">
            <h2 className="text-lg font-semibold text-gray-800">Net Balances</h2>
            <button onClick={() => setCurrentView('settlements')} className="text-xs font-bold text-indigo-600 flex items-center bg-indigo-50 px-3 py-1.5 rounded-full hover:bg-indigo-100 transition-colors">
                View Detailed Debts <ArrowRight className="w-3 h-3 ml-1" />
            </button>
        </div>
        
        <BalanceChart balances={balances} people={data.people} />
        
        <div className="mt-6 space-y-1">
            <div className="text-[10px] text-gray-400 uppercase font-bold tracking-wider mb-2">Tap person for details</div>
            {balances.map(b => {
                const p = data.people.find(person => person.id === b.personId);
                if (!p || Math.abs(b.netBalance) < 0.01) return null;
                const isOwed = b.netBalance > 0;
                return (
                    <button key={b.personId} onClick={() => setSelectedPersonId(b.personId)} className="w-full flex justify-between items-center text-sm border-b border-gray-50 py-3 last:border-0 hover:bg-gray-50 transition-colors px-2 rounded-lg">
                        <span className="font-medium text-gray-700">{p.name}</span>
                        <div className="flex items-center gap-2">
                            <span className={`font-bold ${isOwed ? 'text-green-600' : 'text-red-500'}`}>
                                {isOwed ? 'gets back' : 'owes'} ${Math.abs(b.netBalance).toFixed(2)}
                            </span>
                            <ArrowRight className="w-4 h-4 text-gray-300" />
                        </div>
                    </button>
                )
            })}
        </div>
      </div>
      
      {data.expenses.length > 0 && (
          <div className="pt-4 flex justify-center">
              <button onClick={handleResetExpenses} className="flex items-center gap-2 text-red-400 hover:text-red-600 px-4 py-2 rounded-lg text-xs font-semibold bg-red-50 hover:bg-red-100 transition-colors">
                  <RefreshCw className="w-3 h-3" /> Reset All Expenses
              </button>
          </div>
      )}
    </div>
  );

  const renderPersonDetail = () => {
    if (!selectedPersonId) return null;
    const person = data.people.find(p => p.id === selectedPersonId);
    if (!person) return null;

    const myBalance = balances.find(b => b.personId === selectedPersonId)?.netBalance || 0;
    
    // Net Settlements
    const myDebts = settlements.filter(s => s.from === selectedPersonId);
    const myReceivables = settlements.filter(s => s.to === selectedPersonId);

    // Activity Log
    const myExpenses = data.expenses
      .filter(e => {
          const payers = e.payers || (e.payerId ? [{personId: e.payerId, amount: e.amount}] : []);
          const isPayer = payers.some(p => p.personId === selectedPersonId);
          const isConsumer = e.shares.some(s => s.personId === selectedPersonId);
          return isPayer || isConsumer;
      })
      .map(e => {
        const payers = e.payers || (e.payerId ? [{personId: e.payerId, amount: e.amount}] : []);
        const paid = payers.find(p => p.personId === selectedPersonId)?.amount || 0;
        const shareObj = e.shares.find(s => s.personId === selectedPersonId);
        const shareAmount = shareObj ? shareObj.amount : 0;
        const netImpact = paid - shareAmount;
        return { ...e, paid, shareAmount, netImpact };
      })
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    // Calculate Gross Stats for Relationship List
    const relationshipStats = data.people
        .filter(p => p.id !== selectedPersonId)
        .map(other => {
            let totalOtherPaidForMe = 0;
            let totalIPaidForOther = 0;

            data.expenses.forEach(e => {
                const payers = e.payers || (e.payerId ? [{personId: e.payerId, amount: e.amount}] : []);
                const totalBillAmount = e.amount;
                
                // Other paid for Me
                const myShare = e.shares.find(s => s.personId === selectedPersonId)?.amount || 0;
                if (myShare > 0) {
                    const otherContribution = payers.find(p => p.personId === other.id)?.amount || 0;
                    if (otherContribution > 0) {
                        totalOtherPaidForMe += (otherContribution / totalBillAmount) * myShare;
                    }
                }
                
                // I paid for Other
                const otherShare = e.shares.find(s => s.personId === other.id)?.amount || 0;
                if (otherShare > 0) {
                    const myContribution = payers.find(p => p.personId === selectedPersonId)?.amount || 0;
                    if (myContribution > 0) {
                        totalIPaidForOther += (myContribution / totalBillAmount) * otherShare;
                    }
                }
            });

            return {
                otherPerson: other,
                totalOtherPaidForMe,
                totalIPaidForOther
            };
        })
        .sort((a, b) => {
            // Sort by activity amount (descending) so people with activity appear first
            const totalA = a.totalOtherPaidForMe + a.totalIPaidForOther;
            const totalB = b.totalOtherPaidForMe + b.totalIPaidForOther;
            return totalB - totalA;
        });

    return (
      <div className="bg-gray-50 h-full flex flex-col animate-in slide-in-from-right absolute inset-0 z-50 overflow-hidden">
        {/* Header */}
        <div className="bg-white border-b border-gray-100 p-4 flex items-center gap-3 shadow-sm z-10">
            <button onClick={() => setSelectedPersonId(null)} className="p-2 -ml-2 text-gray-500 hover:text-gray-800">
                <ArrowLeft className="w-6 h-6" />
            </button>
            <div>
                <h2 className="text-xl font-bold text-gray-900">{person.name}</h2>
                <p className="text-xs text-gray-400">Expense Sheet</p>
            </div>
        </div>

        {/* Tabs */}
        <div className="bg-white px-4 border-b border-gray-100 flex gap-6 overflow-x-auto no-scrollbar z-10">
             <button onClick={() => setActiveDetailTab('net')} className={`py-3 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${activeDetailTab === 'net' ? 'text-indigo-600 border-indigo-600' : 'text-gray-400 border-transparent hover:text-gray-600'}`}>
                 Net & Settle
             </button>
             <button onClick={() => setActiveDetailTab('gross')} className={`py-3 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${activeDetailTab === 'gross' ? 'text-indigo-600 border-indigo-600' : 'text-gray-400 border-transparent hover:text-gray-600'}`}>
                 Gross Relations
             </button>
             <button onClick={() => setActiveDetailTab('history')} className={`py-3 text-sm font-bold border-b-2 transition-all whitespace-nowrap ${activeDetailTab === 'history' ? 'text-indigo-600 border-indigo-600' : 'text-gray-400 border-transparent hover:text-gray-600'}`}>
                 History ({myExpenses.length})
             </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6">
            
            {/* Total Balance Summary - Always Visible */}
            <div className={`p-6 rounded-2xl shadow-sm text-white flex flex-col items-center justify-center ${myBalance >= 0 ? 'bg-gradient-to-br from-green-500 to-emerald-600' : 'bg-gradient-to-br from-red-500 to-rose-600'}`}>
                <div className="text-sm font-medium opacity-90 mb-1">Total Net Balance</div>
                <div className="text-4xl font-bold tracking-tight">
                    {myBalance >= 0 ? '+' : '-'}${Math.abs(myBalance).toFixed(2)}
                </div>
            </div>

            {/* TAB CONTENT: NET */}
            {activeDetailTab === 'net' && (
                <div className="animate-in fade-in slide-in-from-bottom-2">
                    <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-3 px-1">Settlement Plan</h3>
                    {myDebts.length === 0 && myReceivables.length === 0 ? (
                        <div className="bg-white p-8 rounded-xl border border-dashed border-gray-200 text-center text-gray-400 text-sm">
                            <Check className="w-10 h-10 mx-auto mb-2 opacity-20" />
                            No outstanding settlements.
                        </div>
                    ) : (
                        <div className="space-y-2">
                            {myDebts.map((s, i) => {
                                const to = data.people.find(p => p.id === s.to);
                                return (
                                    <button key={`owe-${i}`} onClick={() => setSelectedRelationshipId(s.to)} className="w-full bg-white p-4 rounded-xl border-l-4 border-red-500 shadow-sm flex justify-between items-center hover:bg-gray-50 transition-all active:scale-[0.98]">
                                        <div className="text-gray-700 font-medium text-left">You owe <span className="font-bold text-gray-900">{to?.name}</span> (Net)</div>
                                        <div className="text-red-600 font-bold">${s.amount.toFixed(2)}</div>
                                    </button>
                                )
                            })}
                            {myReceivables.map((s, i) => {
                                 const from = data.people.find(p => p.id === s.from);
                                 return (
                                    <button key={`get-${i}`} onClick={() => setSelectedRelationshipId(s.from)} className="w-full bg-white p-4 rounded-xl border-l-4 border-green-500 shadow-sm flex justify-between items-center hover:bg-gray-50 transition-all active:scale-[0.98]">
                                        <div className="text-gray-700 font-medium text-left"><span className="font-bold text-gray-900">{from?.name}</span> owes you (Net)</div>
                                        <div className="text-green-600 font-bold">${s.amount.toFixed(2)}</div>
                                    </button>
                                 )
                            })}
                        </div>
                    )}
                    <div className="mt-4 p-4 bg-indigo-50 rounded-xl text-xs text-indigo-700 leading-relaxed">
                        These numbers are calculated after netting out all debts to minimize the number of transactions needed.
                    </div>
                </div>
            )}

            {/* TAB CONTENT: GROSS */}
            {activeDetailTab === 'gross' && (
                <div className="animate-in fade-in slide-in-from-bottom-2 space-y-4">
                     <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider px-1">Gross Relations ({relationshipStats.length})</h3>
                     {relationshipStats.length === 0 ? (
                         <div className="text-center py-8 text-gray-400">No relationships found.</div>
                     ) : (
                         relationshipStats.map((stat, idx) => (
                             <div key={idx} onClick={() => setSelectedRelationshipId(stat.otherPerson.id)} className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 cursor-pointer hover:border-indigo-200 transition-all active:scale-[0.98]">
                                 <div className="flex justify-between items-center mb-3">
                                     <h4 className="font-bold text-gray-800 flex items-center gap-2">
                                         <span className="w-6 h-6 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center text-xs">
                                             {stat.otherPerson.name.charAt(0)}
                                         </span>
                                         {stat.otherPerson.name}
                                     </h4>
                                     <ArrowRight className="w-4 h-4 text-gray-300" />
                                 </div>
                                 <div className="grid grid-cols-2 gap-4">
                                     <div>
                                         <div className="text-[10px] uppercase font-bold text-gray-400 mb-1">You Owe Them</div>
                                         <div className={`text-lg font-bold ${stat.totalOtherPaidForMe > 0 ? 'text-red-500' : 'text-gray-400'}`}>${stat.totalOtherPaidForMe.toFixed(2)}</div>
                                     </div>
                                     <div>
                                         <div className="text-[10px] uppercase font-bold text-gray-400 mb-1">They Owe You</div>
                                         <div className={`text-lg font-bold ${stat.totalIPaidForOther > 0 ? 'text-green-600' : 'text-gray-400'}`}>${stat.totalIPaidForOther.toFixed(2)}</div>
                                     </div>
                                 </div>
                             </div>
                         ))
                     )}
                </div>
            )}

            {/* TAB CONTENT: HISTORY */}
            {activeDetailTab === 'history' && (
                <div className="animate-in fade-in slide-in-from-bottom-2">
                    <div className="flex justify-between items-center mb-3 px-1">
                        <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider">All Expenses</h3>
                        {myExpenses.length > 0 && (
                            <button
                                onClick={() => setHistorySortOrder(historySortOrder === 'newest' ? 'oldest' : 'newest')}
                                className="flex items-center gap-1.5 px-2.5 py-1 bg-white rounded-lg border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50 transition-all text-xs font-medium text-gray-700 hover:text-indigo-600 shadow-sm"
                            >
                                {historySortOrder === 'newest' ? (
                                    <>
                                        <ArrowDownIcon className="w-3 h-3" />
                                        Newest
                                    </>
                                ) : (
                                    <>
                                        <ArrowUp className="w-3 h-3" />
                                        Oldest
                                    </>
                                )}
                            </button>
                        )}
                    </div>
                    {myExpenses.length === 0 ? (
                        <div className="text-center py-8 text-gray-400">No activity yet.</div>
                    ) : (
                        <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className="w-full text-left text-sm">
                                    <thead className="bg-gray-50 text-gray-500 font-medium border-b border-gray-100">
                                        <tr>
                                            <th className="px-4 py-3">Bill</th>
                                            <th className="px-4 py-3 text-right">Total</th>
                                            <th className="px-4 py-3 text-right whitespace-nowrap">Your Share</th>
                                            <th className="px-4 py-3 text-right whitespace-nowrap">You Paid</th>
                                            <th className="px-4 py-3 text-right">Net</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-50">
                                        {[...myExpenses].sort((a, b) => {
                                            const dateA = new Date(a.date).getTime();
                                            const dateB = new Date(b.date).getTime();
                                            return historySortOrder === 'newest' ? dateB - dateA : dateA - dateB;
                                        }).map(e => (
                                            <tr key={e.id} className="hover:bg-gray-50 transition-colors">
                                                <td className="px-4 py-3">
                                                    <div className="font-bold text-gray-800">{e.description}</div>
                                                    <div className="text-[10px] text-gray-400">{new Date(e.date).toLocaleDateString()}</div>
                                                </td>
                                                <td className="px-4 py-3 text-right text-gray-500">${e.amount.toFixed(2)}</td>
                                                <td className="px-4 py-3 text-right text-gray-500">-${e.shareAmount.toFixed(2)}</td>
                                                <td className="px-4 py-3 text-right font-medium text-indigo-600">
                                                    {e.paid > 0 ? `$${e.paid.toFixed(2)}` : '-'}
                                                </td>
                                                <td className={`px-4 py-3 text-right font-bold ${e.netImpact >= 0 ? 'text-green-600' : 'text-red-500'}`}>
                                                    {e.netImpact > 0 ? '+' : ''}{e.netImpact.toFixed(2)}
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
      </div>
    );
  };

  const renderPeople = () => (
      <div className="space-y-4 pb-20 animate-in fade-in">
          <div className="bg-white p-2 rounded-xl border border-gray-100 flex p-1 mb-4">
               <button 
                  onClick={() => setPeopleViewMode('members')}
                  className={`flex-1 py-2 text-sm font-bold rounded-lg transition-all ${peopleViewMode === 'members' ? 'bg-indigo-100 text-indigo-700' : 'text-gray-500'}`}
               >
                   Members
               </button>
               <button 
                  onClick={() => setPeopleViewMode('groups')}
                  className={`flex-1 py-2 text-sm font-bold rounded-lg transition-all ${peopleViewMode === 'groups' ? 'bg-indigo-100 text-indigo-700' : 'text-gray-500'}`}
               >
                   Groups
               </button>
          </div>

          {peopleViewMode === 'members' ? (
              <div className="space-y-3">
                  {/* Add Member */}
                  <div className="flex gap-2">
                      <input 
                          type="text" 
                          placeholder="Add new person..." 
                          className="flex-1 p-3 rounded-xl border border-gray-200 focus:ring-2 focus:ring-indigo-500 outline-none"
                          value={newMemberName}
                          onChange={(e) => setNewMemberName(e.target.value)}
                          onKeyDown={(e) => {
                              if (e.key === 'Enter' && newMemberName.trim()) {
                                  handleAddPerson(newMemberName.trim());
                                  setNewMemberName('');
                              }
                          }}
                      />
                      <button 
                          onClick={() => {
                              if(newMemberName.trim()) {
                                  handleAddPerson(newMemberName.trim());
                                  setNewMemberName('');
                              }
                          }}
                          className="bg-indigo-600 text-white p-3 rounded-xl shadow-md disabled:opacity-50"
                          disabled={!newMemberName.trim()}
                      >
                          <Plus className="w-6 h-6" />
                      </button>
                  </div>

                  {/* List */}
                  {data.people.map(person => (
                      <div 
                        key={person.id} 
                        onClick={() => setSelectedPersonId(person.id)}
                        className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex justify-between items-center cursor-pointer hover:border-indigo-300 transition-all active:scale-[0.99]"
                      >
                          {editingPersonId === person.id ? (
                              <div className="flex gap-2 flex-1" onClick={(e) => e.stopPropagation()}>
                                  <input 
                                      className="flex-1 border rounded p-1" 
                                      value={editNameValue} 
                                      onChange={(e) => setEditNameValue(e.target.value)}
                                  />
                                  <button onClick={() => handleUpdatePerson(person.id)} className="text-green-600"><Check className="w-5 h-5"/></button>
                                  <button onClick={() => setEditingPersonId(null)} className="text-gray-400"><X className="w-5 h-5"/></button>
                              </div>
                          ) : (
                              <>
                                  <div className="flex items-center gap-3">
                                      <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-600 flex items-center justify-center font-bold text-sm">
                                          {person.name.charAt(0)}
                                      </div>
                                      <div className="font-bold text-gray-800">{person.name}</div>
                                  </div>
                                  <div className="flex gap-2" onClick={(e) => e.stopPropagation()}>
                                      <button onClick={() => {
                                          setEditingPersonId(person.id);
                                          setEditNameValue(person.name);
                                      }} className="p-2 text-gray-400 hover:text-indigo-600 hover:bg-gray-50 rounded-full"><Edit2 className="w-4 h-4"/></button>
                                      {person.id !== 'me' && (
                                          <button onClick={() => handleDeletePerson(person.id)} className="p-2 text-gray-400 hover:text-red-500 hover:bg-gray-50 rounded-full"><Trash2 className="w-4 h-4"/></button>
                                      )}
                                  </div>
                              </>
                          )}
                      </div>
                  ))}
              </div>
          ) : (
              <div className="space-y-3">
                  <button 
                      onClick={() => openGroupModal()}
                      className="w-full py-3 border-2 border-dashed border-indigo-200 text-indigo-600 font-bold rounded-xl flex items-center justify-center gap-2 hover:bg-indigo-50"
                  >
                      <Plus className="w-5 h-5" /> Create Group
                  </button>

                  {data.groups.map(group => (
                      <div key={group.id} className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
                          <div className="flex justify-between items-start mb-2">
                              <div className="flex items-center gap-2">
                                  <Grid className="w-5 h-5 text-purple-500" />
                                  <div className="font-bold text-gray-800">{group.name}</div>
                              </div>
                              <div className="flex gap-2">
                                  <button onClick={() => openGroupModal(group)} className="text-gray-400 hover:text-indigo-600"><Edit2 className="w-4 h-4"/></button>
                                  <button onClick={() => deleteGroup(group.id)} className="text-gray-400 hover:text-red-500"><Trash2 className="w-4 h-4"/></button>
                              </div>
                          </div>
                          <div className="flex flex-wrap gap-1">
                              {group.memberIds.map(mid => {
                                  const p = data.people.find(per => per.id === mid);
                                  return p ? <span key={mid} className="text-xs bg-gray-100 text-gray-600 px-2 py-1 rounded">{p.name}</span> : null;
                              })}
                          </div>
                      </div>
                  ))}
              </div>
          )}

          {/* Group Modal */}
          {showGroupModal && (
              <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
                  <div className="bg-white rounded-2xl w-full max-w-sm p-6 shadow-xl animate-in fade-in zoom-in-95">
                      <h3 className="text-lg font-bold mb-4">{editingGroupId ? 'Edit Group' : 'New Group'}</h3>
                      
                      <label className="block text-xs font-bold text-gray-400 uppercase mb-1">Group Name</label>
                      <input 
                          className="w-full p-3 border rounded-xl mb-4 outline-none focus:ring-2 focus:ring-purple-500"
                          value={groupNameValue}
                          onChange={(e) => setGroupNameValue(e.target.value)}
                          placeholder="e.g. Roommates"
                      />

                      <label className="block text-xs font-bold text-gray-400 uppercase mb-2">Members</label>
                      <div className="max-h-48 overflow-y-auto space-y-2 mb-6">
                          {data.people.map(p => {
                              const isSelected = groupMembersValue.includes(p.id);
                              return (
                                  <button 
                                      key={p.id}
                                      onClick={() => {
                                          if (isSelected) setGroupMembersValue(prev => prev.filter(id => id !== p.id));
                                          else setGroupMembersValue(prev => [...prev, p.id]);
                                      }}
                                      className={`w-full flex items-center justify-between p-2 rounded-lg border ${isSelected ? 'border-purple-500 bg-purple-50 text-purple-700' : 'border-gray-100 text-gray-600'}`}
                                  >
                                      <span className="font-medium">{p.name}</span>
                                      {isSelected && <Check className="w-4 h-4" />}
                                  </button>
                              )
                          })}
                      </div>

                      <div className="flex gap-2">
                          <button onClick={() => setShowGroupModal(false)} className="flex-1 py-3 text-gray-500 font-bold">Cancel</button>
                          <button onClick={saveGroup} className="flex-1 py-3 bg-purple-600 text-white rounded-xl font-bold shadow-md">Save</button>
                      </div>
                  </div>
              </div>
          )}
      </div>
  );

  const renderBilateralDetail = () => {
    // ... existing bilateral code ...
    if (!selectedPersonId || !selectedRelationshipId) return null;
      const me = data.people.find(p => p.id === selectedPersonId);
      const other = data.people.find(p => p.id === selectedRelationshipId);
      if (!me || !other) return null;

      const settlement = settlements.find(s => 
          (s.from === selectedPersonId && s.to === selectedRelationshipId) || 
          (s.from === selectedRelationshipId && s.to === selectedPersonId)
      );
      
      const settlementAmount = settlement ? settlement.amount : 0;
      const doIOwe = settlement ? settlement.from === selectedPersonId : false;

      // --- GROSS DEBT CALCULATION (Proportional Consumption) ---
      let totalOtherPaidForMe = 0; // Gross Debt (I owe Other)
      let totalIPaidForOther = 0; // Gross Credit (Other owes Me)
      
      const sharedExpenses = data.expenses.filter(e => {
          // Check involvement using Payers array and Shares
          const payers = e.payers || (e.payerId ? [{personId: e.payerId, amount: e.amount}] : []);
          
          const iPaid = payers.some(p => p.personId === selectedPersonId && p.amount > 0);
          const otherPaid = payers.some(p => p.personId === selectedRelationshipId && p.amount > 0);
          
          const iConsumed = e.shares.some(s => s.personId === selectedPersonId);
          const otherConsumed = e.shares.some(s => s.personId === selectedRelationshipId);

          // We only care if there is a cross-interaction
          return (iPaid && otherConsumed) || (otherPaid && iConsumed);
      }).map(e => {
          const payers = e.payers || (e.payerId ? [{personId: e.payerId, amount: e.amount}] : []);
          const totalBillAmount = e.amount;
          
          let myDebtToOther = 0;
          let otherDebtToMe = 0;

          // For this bill, calculate exactly how much Other paid for Me
          const myShare = e.shares.find(s => s.personId === selectedPersonId)?.amount || 0;
          if (myShare > 0) {
              // I consumed `myShare`. How much of that was funded by `Other`?
              const otherContribution = payers.find(p => p.personId === selectedRelationshipId)?.amount || 0;
              if (otherContribution > 0) {
                  // Proportional funding: (OtherPaid / TotalBill) * MyConsumption
                  const amountOtherPaidForMe = (otherContribution / totalBillAmount) * myShare;
                  myDebtToOther += amountOtherPaidForMe;
              }
          }

          // Calculate how much I paid for Other
          const otherShare = e.shares.find(s => s.personId === selectedRelationshipId)?.amount || 0;
          if (otherShare > 0) {
              const myContribution = payers.find(p => p.personId === selectedPersonId)?.amount || 0;
              if (myContribution > 0) {
                  const amountIPaidForOther = (myContribution / totalBillAmount) * otherShare;
                  otherDebtToMe += amountIPaidForOther;
              }
          }

          return { ...e, myDebtToOther, otherDebtToMe };
      }).filter(e => e.myDebtToOther > 0.001 || e.otherDebtToMe > 0.001)
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

      // Sum up totals
      sharedExpenses.forEach(e => {
          totalOtherPaidForMe += e.myDebtToOther;
          totalIPaidForOther += e.otherDebtToMe;
      });

      return (
        <div className="bg-gray-50 h-full flex flex-col animate-in slide-in-from-right absolute inset-0 z-[60] overflow-hidden">
             {/* Header */}
            <div className="bg-white border-b border-gray-100 p-4 flex items-center gap-3 shadow-sm">
                <button onClick={() => setSelectedRelationshipId(null)} className="p-2 -ml-2 text-gray-500 hover:text-gray-800">
                    <ArrowLeft className="w-6 h-6" />
                </button>
                <div>
                    <h2 className="text-xl font-bold text-gray-900">{other.name}</h2>
                    <p className="text-xs text-gray-400">Detailed Relationship</p>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-6 pb-32">
                
                {/* Section 1 & 2: Gross Breakdown (Side by Side) */}
                <div>
                     <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-3 px-1">Gross Breakdown</h3>
                     <div className="grid grid-cols-2 gap-3">
                         {/* Left: What You Owe B */}
                         <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-red-400">
                             <div className="flex items-center gap-2 mb-2">
                                 <TrendingUp className="w-4 h-4 text-red-500" />
                                 <div className="text-[10px] font-bold text-gray-400 uppercase">You Owe {other.name}</div>
                             </div>
                             <div className="text-xl font-black text-gray-800">${totalOtherPaidForMe.toFixed(2)}</div>
                             <div className="text-[10px] text-gray-400 mt-1 leading-tight">{other.name}'s share of bills you participated in.</div>
                         </div>

                         {/* Right: What B Owes You */}
                         <div className="bg-white p-4 rounded-xl shadow-sm border-l-4 border-green-400">
                             <div className="flex items-center gap-2 mb-2">
                                 <TrendingDown className="w-4 h-4 text-green-500" />
                                 <div className="text-[10px] font-bold text-gray-400 uppercase">{other.name} Owes You</div>
                             </div>
                             <div className="text-xl font-black text-gray-800">${totalIPaidForOther.toFixed(2)}</div>
                             <div className="text-[10px] text-gray-400 mt-1 leading-tight">Your share of bills {other.name} participated in.</div>
                         </div>
                     </div>
                </div>

                {/* Shared History */}
                <div>
                    <h3 className="text-sm font-bold text-gray-500 uppercase tracking-wider mb-3 px-1">Detailed History</h3>
                    {sharedExpenses.length === 0 ? (
                        <div className="bg-white p-8 rounded-xl border border-gray-100 text-center text-gray-400">
                             <History className="w-10 h-10 mx-auto mb-2 opacity-20" />
                             <p>No direct shared bills found.</p>
                        </div>
                    ) : (
                        <div className="space-y-3">
                             {sharedExpenses.map(e => (
                                 <div key={e.id} className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
                                     <div className="flex justify-between items-start mb-2">
                                         <div>
                                             <div className="font-bold text-gray-800">{e.description}</div>
                                             <div className="text-[10px] text-gray-400">{new Date(e.date).toLocaleDateString()}</div>
                                         </div>
                                         <div className="text-xs font-medium px-2 py-1 bg-gray-50 rounded text-gray-600">
                                             Bill: ${e.amount.toFixed(2)}
                                         </div>
                                     </div>
                                     
                                     {e.myDebtToOther > 0.01 && (
                                         <div className="flex justify-between items-center text-xs mt-2 pt-2 border-t border-gray-50">
                                             <span className="text-gray-500">{other.name} paid for you</span>
                                             <span className="font-bold text-red-500 flex items-center">
                                                 You owe ${e.myDebtToOther.toFixed(2)}
                                             </span>
                                         </div>
                                     )}
                                     {e.otherDebtToMe > 0.01 && (
                                         <div className="flex justify-between items-center text-xs mt-2 pt-2 border-t border-gray-50">
                                             <span className="text-gray-500">You paid for {other.name}</span>
                                             <span className="font-bold text-green-600 flex items-center">
                                                 {other.name} owes ${e.otherDebtToMe.toFixed(2)}
                                             </span>
                                         </div>
                                     )}
                                 </div>
                             ))}
                        </div>
                    )}
                </div>
            </div>

            {/* Section 3: Bottom Net Calculation */}
            <div className="absolute bottom-0 left-0 right-0 bg-white border-t border-gray-200 p-4 shadow-[0_-5px_20px_rgba(0,0,0,0.1)]">
                <div className="flex justify-between items-center mb-2">
                     <span className="text-xs font-bold text-gray-400 uppercase">Final Net Settlement</span>
                     {settlementAmount < 0.01 ? (
                         <span className="text-sm font-bold text-gray-400">Settled</span>
                     ) : (
                         <span className={`text-xl font-black ${doIOwe ? 'text-red-600' : 'text-green-600'}`}>
                             {doIOwe ? '-' : '+'}${settlementAmount.toFixed(2)}
                         </span>
                     )}
                </div>
                {settlementAmount > 0.01 && (
                    <button className={`w-full py-3 rounded-xl font-bold text-white shadow-lg ${doIOwe ? 'bg-red-500 shadow-red-200' : 'bg-green-500 shadow-green-200'}`}>
                        {doIOwe ? `Pay ${other.name}` : `Remind ${other.name}`}
                    </button>
                )}
            </div>
        </div>
      );
  };
  
  const renderSettlements = () => (
    <div className="space-y-6 pb-20 animate-in fade-in">
      <div className="flex items-center gap-3">
          <button onClick={() => setCurrentView('dashboard')} className="p-2 -ml-2 text-gray-500 hover:text-gray-800 rounded-full hover:bg-gray-100">
              <ArrowLeft className="w-6 h-6" />
          </button>
          <h1 className="text-2xl font-bold text-gray-900">Settlement Plan</h1>
      </div>

      {settlements.length === 0 ? (
           <div className="bg-white p-10 rounded-2xl shadow-sm border border-dashed border-gray-200 text-center">
               <div className="w-16 h-16 bg-green-50 rounded-full flex items-center justify-center mx-auto mb-4 text-green-500">
                   <Check className="w-8 h-8" />
               </div>
               <h3 className="text-lg font-bold text-gray-800 mb-1">All Settled Up!</h3>
               <p className="text-gray-400 text-sm">No debts found between members.</p>
           </div>
      ) : (
          <div className="space-y-3">
              {settlements.map((s, i) => {
                  const from = data.people.find(p => p.id === s.from);
                  const to = data.people.find(p => p.id === s.to);
                  return (
                      <div key={i} className="bg-white p-5 rounded-xl shadow-sm border-l-4 border-indigo-500 flex justify-between items-center">
                          <div>
                              <div className="font-medium text-gray-500 text-xs uppercase tracking-wider mb-1">
                                  <span className="font-bold text-gray-900 text-sm">{from?.name}</span> pays
                              </div>
                              <div className="font-bold text-gray-900 text-xl">{to?.name}</div>
                          </div>
                          <div className="text-right">
                              <div className="text-2xl font-black text-indigo-600">${s.amount.toFixed(2)}</div>
                          </div>
                      </div>
                  )
              })}
          </div>
      )}
      
      <div className="bg-indigo-50 p-4 rounded-xl flex gap-3 text-indigo-900 text-sm mt-4">
          <div className="mt-0.5"><Users className="w-5 h-5 text-indigo-600" /></div>
          <div>
              <div className="font-bold mb-1 text-indigo-800">Simplified Debts</div>
              <p className="text-indigo-700/80 text-xs leading-relaxed">
                  This plan minimizes the total number of transactions needed. It uses a debt simplification algorithm and may differ from individual bill splits.
              </p>
          </div>
      </div>
    </div>
  );

  const renderBills = () => {
    const sortedExpenses = [...data.expenses].sort((a, b) => {
      const dateA = new Date(a.date).getTime();
      const dateB = new Date(b.date).getTime();
      return billsSortOrder === 'newest' ? dateB - dateA : dateA - dateB;
    });

    return (
      <div className="space-y-4 pb-20 animate-in fade-in slide-in-from-bottom-4">
        {data.expenses.length > 0 && (
          <div className="flex justify-between items-center mb-2">
            <span className="text-xs font-medium text-gray-500">{data.expenses.length} bills</span>
            <button
              onClick={() => setBillsSortOrder(billsSortOrder === 'newest' ? 'oldest' : 'newest')}
              className="flex items-center gap-1.5 px-3 py-1.5 bg-white rounded-lg border border-gray-200 hover:border-indigo-300 hover:bg-indigo-50 transition-all text-xs font-medium text-gray-700 hover:text-indigo-600 shadow-sm"
            >
              {billsSortOrder === 'newest' ? (
                <>
                  <ArrowDownIcon className="w-3.5 h-3.5" />
                  Newest First
                </>
              ) : (
                <>
                  <ArrowUp className="w-3.5 h-3.5" />
                  Oldest First
                </>
              )}
            </button>
          </div>
        )}

        {data.expenses.length === 0 && (
            <div className="text-center py-20 text-gray-400">
                <Receipt className="w-16 h-16 mx-auto mb-4 opacity-20" />
                <p>No bills yet. Add one!</p>
            </div>
        )}

        {sortedExpenses.map(expense => {
        const payers = expense.payers || (expense.payerId ? [{personId: expense.payerId, amount: expense.amount}] : []);
        
        let payerText = 'Unknown';
        if (payers.length === 1) {
            payerText = data.people.find(p => p.id === payers[0].personId)?.name || 'Unknown';
        } else if (payers.length > 1) {
            payerText = `${payers.length} people`;
        }

        return (
          <div key={expense.id} className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex justify-between items-center group">
            <div>
              <div className="font-bold text-gray-800">{expense.description}</div>
              <div className="text-xs text-gray-500 mt-1">
                Paid by <span className="font-medium text-indigo-600">{payerText}</span>
              </div>
              <div className="text-[10px] text-gray-400 mt-0.5">
                <span className="font-medium text-gray-600">Expense Date:</span> {new Date(expense.date).toLocaleDateString()}
                {' • '}
                <span className="opacity-70">Added: {new Date(expense.createdAt).toLocaleDateString()}</span>
              </div>
            </div>
            <div className="flex items-center gap-4">
              <div className="text-lg font-bold text-gray-900">${expense.amount.toFixed(2)}</div>
              <div className="flex gap-2">
                  <button 
                    onClick={() => {
                        setEditingExpense(expense);
                        setCurrentView('add');
                        setSelectedPersonId(null);
                        setSelectedRelationshipId(null);
                    }}
                    className="p-2 bg-gray-100 rounded-full text-gray-600 hover:bg-indigo-50 hover:text-indigo-600 transition-colors"
                  >
                      <Edit2 className="w-4 h-4" />
                  </button>
                  <button 
                    onClick={() => handleDeleteExpense(expense.id)}
                    className="p-2 bg-red-50 rounded-full text-red-500 hover:bg-red-100 transition-colors"
                  >
                      <Trash2 className="w-4 h-4" />
                  </button>
              </div>
            </div>
          </div>
        );
      })}
      </div>
    );
  };

  return (
    <div className="relative h-full bg-gray-50 flex flex-col max-w-md mx-auto shadow-2xl overflow-hidden">
      
      {/* Header */}
      <header className="px-6 py-5 bg-white border-b border-gray-100 z-10">
        <div className="flex justify-between items-center">
             <div>
                <h1 className="text-xl font-bold bg-clip-text text-transparent bg-gradient-to-r from-indigo-600 to-purple-600">
                SplitSmart AI
                </h1>
                <p className="text-xs text-gray-400">Intelligent Bill Splitter</p>
             </div>
             {currentView === 'dashboard' && (
                 <div className="flex gap-2">
                     {deferredPrompt && (
                       <button 
                         onClick={handleInstallClick}
                         className="bg-indigo-600 px-3 py-1 rounded-full text-xs font-bold text-white shadow-md animate-pulse flex items-center gap-1"
                       >
                         <Download className="w-3 h-3" /> Install
                       </button>
                     )}
                     <div className="bg-indigo-50 px-3 py-1 rounded-full text-xs font-semibold text-indigo-700">
                         {data.people.length} Members
                     </div>
                 </div>
             )}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 overflow-y-auto overflow-x-hidden no-scrollbar bg-gray-50 relative">
        {selectedRelationshipId ? renderBilateralDetail() : (selectedPersonId && renderPersonDetail())}
        
        {!selectedPersonId && !selectedRelationshipId && (
            <>
                {currentView === 'dashboard' && <div className="p-4">{renderDashboard()}</div>}
                {currentView === 'settlements' && <div className="p-4">{renderSettlements()}</div>}
                {currentView === 'bills' && <div className="p-4">{renderBills()}</div>}
                {currentView === 'calculator' && (
                    <div className="h-full flex flex-col">
                        <Calculator 
                            people={data.people}
                            groups={data.groups}
                            onSaveBatch={handleSaveBatchFromCalculator}
                        />
                    </div>
                )}
                {currentView === 'people' && <div className="p-4 h-full">{renderPeople()}</div>}
                {currentView === 'add' && (
                    <ExpenseForm 
                    people={data.people}
                    groups={data.groups}
                    initialData={aiDraftData || editingExpense}
                    onSave={handleAddExpense}
                    onCancel={() => {
                        setCurrentView('bills');
                        setEditingExpense(null);
                        setAiDraftData(null);
                        setSelectedPersonId(null);
                        setSelectedRelationshipId(null);
                    }}
                    onAddPerson={handleAddPerson}
                    />
                )}
            </>
        )}
      </main>

      {/* Navigation - Hide when in detail view for cleaner look */}
      {!selectedPersonId && !selectedRelationshipId && (
          <nav className="bg-white border-t border-gray-100 px-6 py-3 flex justify-between items-center z-20 sticky bottom-0 pb-safe-bottom">
            <button 
            onClick={() => setCurrentView('dashboard')}
            className={`flex flex-col items-center gap-1 ${currentView === 'dashboard' || currentView === 'settlements' ? 'text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}
            >
            <LayoutDashboard className="w-6 h-6" />
            <span className="text-[10px] font-medium">Home</span>
            </button>
            
            <button 
            onClick={() => setCurrentView('bills')}
            className={`flex flex-col items-center gap-1 ${currentView === 'bills' || currentView === 'add' ? 'text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}
            >
            <Receipt className="w-6 h-6" />
            <span className="text-[10px] font-medium">Bills</span>
            </button>

            <div className="relative -top-8">
                <button 
                    onClick={() => {
                        setEditingExpense(null);
                        setAiDraftData(null);
                        setCurrentView('add');
                    }}
                    className={`w-14 h-14 rounded-full shadow-lg flex items-center justify-center hover:scale-105 active:scale-95 transition-all ${currentView === 'add' ? 'bg-gray-800 text-white shadow-gray-400' : 'bg-indigo-600 text-white shadow-indigo-300'}`}
                >
                    <Plus className={`w-8 h-8 transition-transform ${currentView === 'add' ? 'rotate-45' : ''}`} />
                </button>
            </div>

            <button 
            onClick={() => setCurrentView('calculator')}
            className={`flex flex-col items-center gap-1 ${currentView === 'calculator' ? 'text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}
            >
            <CalcIcon className="w-6 h-6" />
            <span className="text-[10px] font-medium">Calc</span>
            </button>

            <button 
                onClick={() => setCurrentView('people')}
                className={`flex flex-col items-center gap-1 ${currentView === 'people' ? 'text-indigo-600' : 'text-gray-400 hover:text-gray-600'}`}
            >
                <Users className="w-6 h-6" />
                <span className="text-[10px] font-medium">People</span>
            </button>
        </nav>
      )}
    </div>
  );
};

export default App;