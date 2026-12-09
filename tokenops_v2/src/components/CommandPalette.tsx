import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Building2, Download, Search, X } from 'lucide-react';
import { NavSection, ScenarioPreset } from '../types/tokenops';

interface CommandItem {
  id: string;
  group: 'Workspace Modules' | 'Switch Company Scenario' | 'Quick Actions';
  label: string;
  meta: string;
  onSelect: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  navItems: { id: NavSection; label: string; groupLabel: string }[];
  scenarios: ScenarioPreset[];
  activeScenarioId: string;
  onNavigate: (section: NavSection) => void;
  onSelectScenario: (id: string) => void;
  onDownloadMarkdown: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  navItems,
  scenarios,
  activeScenarioId,
  onNavigate,
  onSelectScenario,
  onDownloadMarkdown,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  const allItems = useMemo<CommandItem[]>(() => {
    const moduleItems: CommandItem[] = navItems.map((item) => ({
      id: `nav-${item.id}`,
      group: 'Workspace Modules',
      label: item.label,
      meta: item.groupLabel,
      onSelect: () => {
        onNavigate(item.id);
        onClose();
      },
    }));

    const scenarioItems: CommandItem[] = scenarios.map((sc) => ({
      id: `sc-${sc.id}`,
      group: 'Switch Company Scenario',
      label: sc.companyName,
      meta: sc.id === activeScenarioId ? `${sc.segment} · Active` : sc.segment,
      onSelect: () => {
        onSelectScenario(sc.id);
        onClose();
      },
    }));

    const quickItems: CommandItem[] = [
      {
        id: 'act-export-md',
        group: 'Quick Actions',
        label: 'Export Architecture & Product Spec (.md)',
        meta: 'Download TOKENOPS_ATLAS_PRODUCT_ROADMAP.md',
        onSelect: () => {
          onDownloadMarkdown();
          onClose();
        },
      },
    ];

    return [...moduleItems, ...scenarioItems, ...quickItems];
  }, [
    navItems,
    scenarios,
    activeScenarioId,
    onNavigate,
    onSelectScenario,
    onDownloadMarkdown,
    onClose,
  ]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.meta.toLowerCase().includes(q) ||
        item.group.toLowerCase().includes(q)
    );
  }, [allItems, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filteredItems.length > 0 ? (prev + 1) % filteredItems.length : 0
        );
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filteredItems.length > 0
            ? (prev - 1 + filteredItems.length) % filteredItems.length
            : 0
        );
      } else if (e.key === 'Enter' && filteredItems[activeIndex]) {
        e.preventDefault();
        filteredItems[activeIndex].onSelect();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, filteredItems, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Quick command palette"
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 backdrop-blur-[2px] px-4 pt-20"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-lg border border-slate-200 bg-white shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-slate-400" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to module, switch company workspace, or run action..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto py-2">
          {filteredItems.length === 0 ? (
            <div className="px-4 py-8 text-center text-xs text-slate-500">
              No matching modules or actions found for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            filteredItems.map((item, idx) => {
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={item.onSelect}
                  className={`flex w-full items-center justify-between gap-4 px-4 py-2.5 text-left text-xs transition-colors ${
                    isSelected
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    {item.group === 'Switch Company Scenario' ? (
                      <Building2 className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    ) : item.group === 'Quick Actions' ? (
                      <Download className="h-3.5 w-3.5 shrink-0 text-teal-700" />
                    ) : (
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                    )}
                    <span className="font-medium truncate">{item.label}</span>
                  </div>
                  <span className="shrink-0 text-[11px] text-slate-500">
                    {item.meta}
                  </span>
                </button>
              );
            })
          )}
        </div>

        <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50 px-4 py-2 text-[11px] text-slate-500">
          <span>Use Up/Down arrows and Enter to navigate</span>
          <span className="font-mono">Esc to close</span>
        </div>
      </div>
    </div>
  );
};
