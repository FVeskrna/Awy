import React, { createContext, useCallback, useContext, useMemo, useState, ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';

interface MobileLayoutContextType {
    fabIcon?: LucideIcon;
    fabAction?: () => void;
    setFab: (icon: LucideIcon, action: () => void) => void;
    clearFab: () => void;
}

const MobileLayoutContext = createContext<MobileLayoutContextType | undefined>(undefined);

export const MobileLayoutProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
    const [fabIcon, setFabIcon] = useState<LucideIcon | undefined>(undefined);
    const [fabAction, setFabAction] = useState<(() => void) | undefined>(undefined);

    // These must keep the same identity across renders. Modules call them from effects that list
    // them as dependencies; new functions every render made those effects re-run forever
    // (setFab -> provider re-render -> new setFab -> effect again), re-fetching module data each time.
    const setFab = useCallback((icon: LucideIcon, action: () => void) => {
        setFabIcon(() => icon);
        setFabAction(() => action);
    }, []);

    const clearFab = useCallback(() => {
        setFabIcon(undefined);
        setFabAction(undefined);
    }, []);

    const value = useMemo(() => ({ fabIcon, fabAction, setFab, clearFab }), [fabIcon, fabAction, setFab, clearFab]);

    return (
        <MobileLayoutContext.Provider value={value}>
            {children}
        </MobileLayoutContext.Provider>
    );
};

const noop = () => { };
const desktopFallback: MobileLayoutContextType = { fabIcon: undefined, fabAction: undefined, setFab: noop, clearFab: noop };

export const useMobileLayout = () => {
    const context = useContext(MobileLayoutContext);
    // Graceful fallback for Desktop where this context might not be provided
    // This allows components to be shared without crashing
    return context ?? desktopFallback;
};
