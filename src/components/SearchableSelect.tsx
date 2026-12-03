import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Search, X } from 'lucide-react';
import { extractChosung, isChosungOnlyQuery, matchesTextOrChosung } from '../lib/hangul';

export interface SelectOption {
  value: string;
  label: string;
  subLabel?: string;
  searchExtra?: string;
  count?: number;
  icon?: string;
  rightIcon?: string;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  placeholder: string;
  emptyLabel: string;
  allLabel?: string;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  value,
  onChange,
  options,
  placeholder,
  emptyLabel,
  allLabel,
}) => {
  const [open, setOpen] = useState(false);
  const [inputText, setInputText] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value) ?? null,
    [options, value]
  );

  // Precompute lowercase & chosung once per options array
  const indexed = useMemo(
    () =>
      options.map((opt) => {
        const combined = `${opt.label} ${opt.subLabel ?? ''} ${opt.value} ${opt.searchExtra ?? ''}`.toLowerCase();
        return {
          opt,
          lower: combined,
          chosung: extractChosung(combined),
        };
      }),
    [options]
  );

  const filtered = useMemo(() => {
    const q = inputText.trim().toLowerCase();
    if (!q) return indexed.slice(0, 120).map((x) => x.opt);
    const isCho = isChosungOnlyQuery(q);
    const matched: SelectOption[] = [];
    for (let i = 0; i < indexed.length; i++) {
      const row = indexed[i];
      if (matchesTextOrChosung(row.lower, row.chosung, q, isCho)) {
        matched.push(row.opt);
        if (matched.length >= 120) break;
      }
    }
    return matched;
  }, [indexed, inputText]);

  useEffect(() => {
    setHighlightIdx(0);
  }, [inputText, open]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
        setInputText('');
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const selectItem = (nextVal: string) => {
    onChange(nextVal);
    setOpen(false);
    setInputText('');
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'Enter')) {
      setOpen(true);
      return;
    }
    if (!open) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((i) => Math.min(i + 1, Math.max(filtered.length - 1, 0)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((i) => Math.max(i - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[highlightIdx]) {
        selectItem(filtered[highlightIdx].value);
      }
    } else if (e.key === 'Escape') {
      setOpen(false);
      setInputText('');
      inputRef.current?.blur();
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <div
        onClick={() => {
          setOpen(true);
          inputRef.current?.focus();
        }}
        className={`flex h-8 w-full cursor-text items-center gap-1.5 rounded-md border bg-white px-2 text-xs transition-colors dark:bg-neutral-900 ${
          open
            ? 'border-neutral-500 ring-1 ring-neutral-400/30 dark:border-neutral-500'
            : 'border-neutral-200 hover:border-neutral-300 dark:border-neutral-800 dark:hover:border-neutral-700'
        }`}
      >
        {!open && selectedOption?.icon ? (
          <img src={selectedOption.icon} alt="" className="h-3.5 w-3.5 shrink-0 object-contain" />
        ) : (
          <Search className="h-3 w-3 shrink-0 text-neutral-400" />
        )}

        <input
          ref={inputRef}
          type="text"
          value={open ? inputText : selectedOption ? selectedOption.label : ''}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setInputText(e.target.value);
            if (!open) setOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder={selectedOption ? selectedOption.label : placeholder}
          className="min-w-0 flex-1 bg-transparent text-xs text-neutral-800 placeholder:text-neutral-400 focus:outline-none dark:text-neutral-200 dark:placeholder:text-neutral-500"
        />

        {value ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              selectItem('');
            }}
            className="rounded p-0.5 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 dark:hover:bg-neutral-800 dark:hover:text-neutral-200"
            aria-label="Clear selection"
          >
            <X className="h-3 w-3" />
          </button>
        ) : (
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-neutral-400 transition-transform ${
              open ? 'rotate-180' : ''
            }`}
          />
        )}
      </div>

      {open && (
        <div className="absolute left-0 right-0 top-[calc(100%+4px)] z-50 max-h-64 overflow-y-auto rounded-lg border border-neutral-200 bg-white py-1 shadow-lg dark:border-neutral-700 dark:bg-neutral-900">
          {allLabel && !inputText.trim() && (
            <button
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                selectItem('');
              }}
              className={`flex w-full items-center justify-between px-2.5 py-1.5 text-left text-xs transition-colors ${
                value === ''
                  ? 'bg-neutral-100 font-semibold text-neutral-900 dark:bg-neutral-800 dark:text-neutral-100'
                  : 'text-neutral-600 hover:bg-neutral-50 dark:text-neutral-400 dark:hover:bg-neutral-800/60'
              }`}
            >
              <span>{allLabel}</span>
            </button>
          )}

          {filtered.length === 0 ? (
            <div className="px-3 py-3 text-center text-[11px] text-neutral-400">
              {emptyLabel}
            </div>
          ) : (
            filtered.map((opt, idx) => {
              const isSelected = opt.value === value;
              const isHighlighted = idx === highlightIdx;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onMouseEnter={() => setHighlightIdx(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectItem(opt.value);
                  }}
                  className={`flex w-full items-center justify-between gap-2 px-2.5 py-1.5 text-left text-xs transition-colors ${
                    isSelected
                      ? 'bg-neutral-100 font-semibold text-neutral-950 dark:bg-neutral-800 dark:text-neutral-50'
                      : isHighlighted
                        ? 'bg-neutral-50 text-neutral-900 dark:bg-neutral-800/60 dark:text-neutral-100'
                        : 'text-neutral-700 dark:text-neutral-300'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-1.5">
                    {opt.icon && (
                      <img src={opt.icon} alt="" className="h-4 w-4 shrink-0 object-contain" />
                    )}
                    <span className="truncate">{opt.label}</span>
                    {opt.rightIcon && (
                      <img src={opt.rightIcon} alt="" className="h-4 w-4 shrink-0 object-contain" />
                    )}
                    {opt.subLabel && (
                      <span className="shrink-0 rounded bg-neutral-100 px-1 py-0.5 font-mono text-[10px] text-neutral-500 dark:bg-neutral-800 dark:text-neutral-400">
                        {opt.subLabel}
                      </span>
                    )}
                  </div>
                  {opt.count !== undefined && (
                    <span className="shrink-0 font-mono text-[10px] text-neutral-400">
                      {opt.count}
                    </span>
                  )}
                </button>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};
