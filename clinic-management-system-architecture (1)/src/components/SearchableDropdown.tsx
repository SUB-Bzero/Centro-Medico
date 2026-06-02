import { useState, useRef, useEffect } from "react";
import { Search, ChevronDown, Check, X } from "lucide-react";

interface SearchableDropdownProps {
  options: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
  placeholder: string;
  label: string;
}

export default function SearchableDropdown({ options, selected, onChange, placeholder, label }: SearchableDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const filteredOptions = options.filter(option =>
    option.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const toggleOption = (option: string) => {
    const newSelected = selected.includes(option)
      ? selected.filter(item => item !== option)
      : [...selected, option];
    onChange(newSelected);
  };

  const removeOption = (option: string, e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(selected.filter(item => item !== option));
  };

  return (
    <div className="space-y-1.5 w-full relative" ref={dropdownRef}>
      <label className="text-[10px] font-black text-slate-400 uppercase tracking-widest ml-1">{label}</label>
      <div 
        onClick={() => setIsOpen(!isOpen)}
        className="min-h-[42px] px-3 py-2 border border-slate-200 rounded-xl bg-white focus-within:ring-2 focus-within:ring-brand/15 flex flex-wrap gap-1.5 items-center cursor-pointer transition-all hover:border-slate-300 shadow-sm"
      >
        {selected.length === 0 ? (
          <span className="text-slate-400 text-sm font-medium">{placeholder}</span>
        ) : (
          selected.map(item => (
            <span 
              key={item} 
              className="bg-brand/5 text-brand text-[10px] font-bold px-2 py-0.5 rounded-lg border border-brand/10 flex items-center gap-1 group animate-in fade-in zoom-in-95"
            >
              {item}
              <button 
                onClick={(e) => removeOption(item, e)}
                className="hover:text-red-500 transition-colors"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))
        )}
        <div className="ml-auto flex items-center gap-2 pl-2 border-l border-slate-100">
          <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${isOpen ? 'rotate-180' : ''}`} />
        </div>
      </div>

      {isOpen && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-white border border-slate-100 rounded-2xl shadow-2xl z-[100] overflow-hidden animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="p-3 border-b border-slate-50 bg-slate-50/50 flex items-center gap-2">
            <Search className="h-4 w-4 text-slate-400 shrink-0" />
            <input
              autoFocus
              type="text"
              placeholder="Search items..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-transparent text-sm font-bold outline-none placeholder:text-slate-300"
            />
          </div>
          <div className="max-h-60 overflow-y-auto no-scrollbar py-2">
            {filteredOptions.length === 0 ? (
              <div className="px-4 py-8 text-center text-slate-400 text-xs font-bold uppercase tracking-widest italic opacity-50">
                No matches found
              </div>
            ) : (
              filteredOptions.map(option => (
                <div
                  key={option}
                  onClick={() => toggleOption(option)}
                  className={`px-4 py-2.5 text-sm font-bold flex items-center justify-between cursor-pointer transition-colors ${
                    selected.includes(option) 
                      ? 'bg-brand/5 text-brand' 
                      : 'text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {option}
                  {selected.includes(option) && <Check className="h-4 w-4" />}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
