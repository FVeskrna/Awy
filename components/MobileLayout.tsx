import React, { useEffect, useState } from 'react';
import { Sun, CheckSquare, FileText, LayoutGrid, Plus, Check } from 'lucide-react';
import { ViewState } from '../types';
import { CaptureSheet, CaptureType, captureTypeForView, viewForCaptureType } from './mobile/CaptureSheet';

interface MobileLayoutProps {
    activeView: ViewState;
    onNavigate: (view: ViewState) => void;
    children: React.ReactNode;
}

const TABS = [
    { id: 'dashboard', label: 'Today', icon: Sun },
    { id: 'tasks', label: 'Tasks', icon: CheckSquare },
    { id: 'capture', label: 'Capture', icon: Plus },
    { id: 'notes', label: 'Notes', icon: FileText },
    { id: 'apps', label: 'All apps', icon: LayoutGrid },
] as const;

/** Which tab lights up: modules without their own tab live under All apps. */
const tabForView = (view: ViewState) => {
    if (view === 'dashboard' || view === 'tasks' || view === 'notes' || view === 'apps') return view;
    if (view === 'profile') return null;
    return 'apps';
};

export const MobileLayout: React.FC<MobileLayoutProps> = ({ activeView, onNavigate, children }) => {
    const [captureOpen, setCaptureOpen] = useState(false);
    const [toast, setToast] = useState<string | null>(null);
    // Bumped after a capture lands in the module on screen, so it remounts and shows the new item.
    const [contentKey, setContentKey] = useState(0);
    const activeTab = tabForView(activeView);

    useEffect(() => {
        if (!toast) return;
        const t = setTimeout(() => setToast(null), 2200);
        return () => clearTimeout(t);
    }, [toast]);

    const handleSaved = (type: CaptureType, message: string) => {
        setToast(message);
        // Today summarises several modules, so it refreshes after any capture.
        if (viewForCaptureType[type] === activeView || activeView === 'dashboard') setContentKey(k => k + 1);
    };

    const openCapture = () => {
        if (navigator.vibrate) navigator.vibrate(10);
        setCaptureOpen(true);
    };

    return (
        <div className="fixed inset-0 flex flex-col h-dvh w-full bg-[#F7F8FA] text-workspace-text font-sans overflow-hidden">
            <main
                className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden overscroll-contain no-scrollbar"
                style={{ paddingBottom: 'calc(64px + env(safe-area-inset-bottom, 0px))' }}
            >
                <React.Fragment key={contentKey}>{children}</React.Fragment>
            </main>

            {toast && (
                <div
                    role="status"
                    className="fixed left-1/2 -translate-x-1/2 z-[60] flex items-center gap-2 h-11 px-4 rounded-full bg-workspace-text text-white text-[15px] font-semibold shadow-lg animate-in fade-in slide-in-from-bottom-2 duration-200"
                    style={{ bottom: 'calc(76px + env(safe-area-inset-bottom, 0px))' }}
                >
                    <Check size={16} strokeWidth={3} />
                    {toast}
                </div>
            )}

            <CaptureSheet
                open={captureOpen}
                onOpenChange={setCaptureOpen}
                initialType={captureTypeForView(activeView)}
                onSaved={handleSaved}
            />

            <nav
                aria-label="Main"
                className="fixed bottom-0 left-0 right-0 z-50 bg-white/95 backdrop-blur border-t border-[#E3E5E8]"
                style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
            >
                <div className="h-16 px-2 grid grid-cols-5 items-center">
                    {TABS.map(tab => {
                        const Icon = tab.icon;
                        if (tab.id === 'capture') {
                            return (
                                <button
                                    key={tab.id}
                                    onClick={openCapture}
                                    aria-label="Capture"
                                    className="justify-self-center w-[52px] h-11 rounded-[14px] bg-workspace-accent text-white flex items-center justify-center shadow-md shadow-workspace-accent/25 transition-transform active:scale-95"
                                >
                                    <Icon size={24} strokeWidth={2.6} />
                                </button>
                            );
                        }
                        const active = activeTab === tab.id;
                        return (
                            <button
                                key={tab.id}
                                onClick={() => onNavigate(tab.id as ViewState)}
                                aria-current={active ? 'page' : undefined}
                                className={`h-full flex flex-col items-center justify-center gap-0.5 text-[11px] font-semibold transition-colors active:opacity-60 ${
                                    active ? 'text-workspace-accent' : 'text-[#5C6169]'
                                }`}
                            >
                                <Icon size={24} strokeWidth={active ? 2.3 : 2} />
                                {tab.label}
                            </button>
                        );
                    })}
                </div>
            </nav>
        </div>
    );
};
