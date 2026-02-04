import React, { useState } from 'react';
import { Sparkles, ArrowRight, Loader2 } from 'lucide-react';
import { Person } from '../types';
import { parseExpenseNaturalLanguage } from '../services/gemini';

interface AISplitterProps {
  people: Person[];
  onResult: (parsedData: any) => void;
}

const AISplitter: React.FC<AISplitterProps> = ({ people, onResult }) => {
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;

    setLoading(true);
    setError(null);

    try {
      const result = await parseExpenseNaturalLanguage(input, people);
      onResult(result);
      setInput('');
    } catch (err) {
      setError("Couldn't understand that. Please try to be more specific.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-gradient-to-br from-indigo-50 to-purple-50 p-4 rounded-xl border border-indigo-100 shadow-sm mb-6">
      <div className="flex items-center gap-2 mb-2 text-indigo-700 font-medium">
        <Sparkles className="w-5 h-5" />
        <span>AI Quick Add</span>
      </div>
      <form onSubmit={handleSubmit} className="relative">
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="e.g., 'Dinner at Mario's for 85 paid by me, split with John and Sarah'"
          className="w-full p-3 pr-12 rounded-lg border-indigo-200 focus:ring-2 focus:ring-indigo-500 focus:border-transparent min-h-[80px] text-sm resize-none"
          disabled={loading}
        />
        <button 
          type="submit"
          disabled={loading || !input.trim()}
          className="absolute bottom-3 right-3 p-2 bg-indigo-600 text-white rounded-full hover:bg-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all shadow-md"
        >
          {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowRight className="w-4 h-4" />}
        </button>
      </form>
      {error && <p className="text-xs text-red-500 mt-2">{error}</p>}
      <p className="text-[10px] text-indigo-400 mt-2 ml-1">
        Powered by Gemini • Type naturally to split bills instantly
      </p>
    </div>
  );
};

export default AISplitter;