import React, { useEffect, useMemo, useRef, useState } from 'react';
import { commandService, Command } from '../../services/commandService';
import { useSearchIndex } from '../../services/searchService';
import { KIND_LABEL, SearchHit, groupHits, searchDocs } from '../../lib/search';
import { HitDetail, Highlight, KIND_ICON, openHit } from '../search/searchUi';

interface CommandPaletteProps {
    onClose?: () => void;
}

type Item =
    | { type: 'command'; key: string; command: Command }
    | { type: 'hit'; key: string; hit: SearchHit };

const MAX_COMMANDS_WHILE_SEARCHING = 5;
const MAX_HITS = 40;
const MARK = 'bg-[#2471ED]/40 text-white rounded-sm px-px';

const CATEGORY_STYLE: Record<string, string> = {
    Action: 'border-blue-500/30 text-blue-400',
    Navigation: 'border-purple-500/30 text-purple-400',
    Focus: 'border-orange-500/30 text-orange-400',
};

/**
 * ⌘K / Ctrl+K: commands plus search across everything in AWY (tasks, notes, snippets, gift ideas,
 * whiteboards, receipts, habits, work log). "t: budget" limits results to one type.
 */
export const CommandPalette: React.FC<CommandPaletteProps> = ({ onClose }) => {
    const [isOpen, setIsOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [commands, setCommands] = useState<Command[]>([]);
    const [selectedIndex, setSelectedIndex] = useState(0);
    const inputRef = useRef<HTMLInputElement>(null);
    const listRef = useRef<HTMLDivElement>(null);
    const { docs, loading } = useSearchIndex(isOpen);

    useEffect(() => {
        const unsubscribe = commandService.subscribe(setCommands);
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setIsOpen(prev => !prev);
            }
            if (e.key === 'Escape') {
                setIsOpen(false);
                if (onClose) onClose();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            unsubscribe();
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [onClose]);

    useEffect(() => {
        if (isOpen) {
            setQuery('');
            setSelectedIndex(0);
            setTimeout(() => inputRef.current?.focus(), 50);
        }
    }, [isOpen]);

    const trimmed = query.trim();

    const { items, sections } = useMemo(() => {
        const lower = trimmed.toLowerCase();
        const matchingCommands = commands.filter(cmd =>
            cmd.label.toLowerCase().includes(lower) || cmd.category.toLowerCase().includes(lower)
        );
        const hits = trimmed ? searchDocs(docs, trimmed, MAX_HITS) : [];
        const shownCommands = trimmed ? matchingCommands.slice(0, MAX_COMMANDS_WHILE_SEARCHING) : matchingCommands;

        const items: Item[] = [];
        const sections: { title: string; start: number; count: number }[] = [];
        if (shownCommands.length) {
            sections.push({ title: trimmed ? 'Commands' : 'Commands · type to search everything', start: items.length, count: shownCommands.length });
            shownCommands.forEach(command => items.push({ type: 'command', key: `cmd:${command.id}`, command }));
        }
        for (const group of groupHits(hits)) {
            sections.push({ title: KIND_LABEL[group.kind], start: items.length, count: group.hits.length });
            group.hits.forEach(hit => items.push({ type: 'hit', key: hit.doc.id, hit }));
        }
        return { items, sections };
    }, [trimmed, commands, docs]);

    useEffect(() => setSelectedIndex(0), [trimmed]);

    // Keep the selected row in view while moving with the arrow keys.
    useEffect(() => {
        listRef.current?.querySelector(`[data-index="${selectedIndex}"]`)?.scrollIntoView({ block: 'nearest' });
    }, [selectedIndex]);

    const close = () => {
        setIsOpen(false);
        if (onClose) onClose();
    };

    const execute = (item: Item) => {
        if (item.type === 'command') item.command.action();
        else openHit(item.hit);
        close();
    };

    const handleInputKeyDown = (e: React.KeyboardEvent) => {
        if (items.length === 0) return;
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setSelectedIndex(prev => (prev + 1) % items.length);
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setSelectedIndex(prev => (prev - 1 + items.length) % items.length);
        } else if (e.key === 'Enter') {
            e.preventDefault();
            if (items[selectedIndex]) execute(items[selectedIndex]);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] bg-black/20 backdrop-blur-sm" onClick={close}>
            <div
                role="dialog"
                aria-label="Search and commands"
                className="w-full max-w-2xl bg-[#1A1A1A] border border-white/10 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[70vh] animate-in fade-in zoom-in-95 duration-200"
                onClick={e => e.stopPropagation()}
            >
                <div className="flex items-center px-4 py-3 border-b border-white/10">
                    <svg className="w-5 h-5 text-white/40 mr-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
                    </svg>
                    <input
                        ref={inputRef}
                        type="text"
                        role="combobox"
                        aria-expanded="true"
                        aria-controls="command-palette-list"
                        aria-activedescendant={items[selectedIndex] ? `cp-item-${selectedIndex}` : undefined}
                        aria-label="Search everything or run a command"
                        className="flex-1 bg-transparent text-white placeholder-white/40 focus:outline-none text-lg"
                        placeholder="Search everything or run a command…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        onKeyDown={handleInputKeyDown}
                    />
                    {loading && <span className="text-xs text-white/40 mr-3">Loading…</span>}
                    <div className="text-xs text-white/30 font-mono border border-white/10 px-1.5 py-0.5 rounded">ESC</div>
                </div>

                <div id="command-palette-list" role="listbox" ref={listRef} className="overflow-y-auto py-2">
                    {items.length === 0 ? (
                        <div className="px-4 py-6 text-white/40 text-center text-sm">
                            {trimmed && loading ? 'Searching…' : trimmed ? `Nothing matches “${trimmed}”` : 'No commands'}
                        </div>
                    ) : (
                        sections.map(section => (
                            <div key={section.title} className="mb-1">
                                <div className="px-4 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-white/35">{section.title}</div>
                                {items.slice(section.start, section.start + section.count).map((item, offset) => {
                                    const index = section.start + offset;
                                    const selected = index === selectedIndex;
                                    const rowClass = `w-full flex items-center gap-3 px-4 py-2.5 text-left transition-colors ${selected ? 'bg-white/10' : 'hover:bg-white/5'}`;
                                    if (item.type === 'command') {
                                        const cmd = item.command;
                                        return (
                                            <button key={item.key} id={`cp-item-${index}`} data-index={index} role="option" aria-selected={selected}
                                                onClick={() => execute(item)} onMouseEnter={() => setSelectedIndex(index)} className={`${rowClass} justify-between`}>
                                                <span className="flex items-center gap-3">
                                                    <span className={`text-xs px-2 py-0.5 rounded-full border ${CATEGORY_STYLE[cmd.category] ?? 'border-gray-500/30 text-gray-400'}`}>{cmd.category}</span>
                                                    <span className="text-white/90">{cmd.label}</span>
                                                </span>
                                                {cmd.shortcut && <span className="text-xs text-white/30 font-mono">{cmd.shortcut}</span>}
                                            </button>
                                        );
                                    }
                                    const { hit } = item;
                                    const Icon = KIND_ICON[hit.doc.kind];
                                    return (
                                        <button key={item.key} id={`cp-item-${index}`} data-index={index} role="option" aria-selected={selected}
                                            onClick={() => execute(item)} onMouseEnter={() => setSelectedIndex(index)} className={rowClass}>
                                            <Icon size={16} className="text-white/40 shrink-0" aria-hidden="true" />
                                            <span className="min-w-0 flex-1">
                                                <span className={`block truncate ${hit.doc.done ? 'text-white/50 line-through' : 'text-white/90'}`}>
                                                    <Highlight text={hit.doc.title} ranges={hit.titleRanges} markClassName={MARK} />
                                                </span>
                                                {(hit.excerpt || hit.doc.subtitle) && (
                                                    <span className="block truncate text-xs text-white/45 mt-0.5">
                                                        <HitDetail hit={hit} markClassName={MARK} />
                                                    </span>
                                                )}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        ))
                    )}
                </div>

                <div className="px-4 py-2 bg-white/5 border-t border-white/5 text-[11px] text-white/35 flex justify-between gap-4">
                    <span>↑↓ to move · ↵ to open</span>
                    <span className="truncate">Filter: <span className="font-mono">t:</span> tasks · <span className="font-mono">n:</span> notes · <span className="font-mono">s:</span> snippets · <span className="font-mono">g:</span> gifts · <span className="font-mono">w:</span> work log</span>
                </div>
            </div>
        </div>
    );
};
