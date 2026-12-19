import React, { ReactNode } from 'react';
import { LucideIcon } from 'lucide-react';
import { useDevice } from '../hooks/useDevice';

interface ModuleHeaderProps {
    title: string;
    subtitle: ReactNode;
    icon: LucideIcon;
    actionButton?: ReactNode;
    children?: ReactNode; // For middle content or secondary actions
    className?: string;
    /** Phone only: replaces the title row, e.g. with a search field while searching. */
    mobileTitleRow?: ReactNode;
}

export const ModuleHeader: React.FC<ModuleHeaderProps> = ({
    title,
    subtitle,
    icon: Icon,
    actionButton,
    children,
    className = '',
    mobileTitleRow,
}) => {
    const { isMobile } = useDevice();

    if (isMobile) {
        // Phone layout: navigation lives in the bottom tab bar, so the header spends its space on
        // the module itself: one compact row (title + the module's actions) and, below it, the
        // module's controls (filters, categories, pagers). Modules scroll their own body, so this
        // header stays pinned at the top.
        return (
            <header className={`shrink-0 bg-white border-b border-workspace-border/30 z-10 pt-safe ${className}`}>
                {mobileTitleRow ?? (
                    <div className="flex items-center justify-between gap-3 pl-4 pr-3 min-h-[52px]">
                        <h1 className="text-[22px] leading-tight font-extrabold tracking-tight text-workspace-text truncate">{title}</h1>
                        {actionButton && <div className="flex items-center gap-1 shrink-0">{actionButton}</div>}
                    </div>
                )}
                {children && (
                    <div className="px-4 pb-2.5 flex items-center gap-2 overflow-x-auto no-scrollbar [&>*]:shrink-0 [&>*]:!mr-0">
                        {children}
                    </div>
                )}
            </header>
        );
    }

    return (
        <header className={`h-[80px] shrink-0 border-b border-workspace-border/30 px-8 flex items-center justify-between z-10 bg-white ${className}`}>
            <div className="flex items-center gap-4">
                <div className="w-10 h-10 bg-workspace-selection rounded-xl flex items-center justify-center text-workspace-accent border border-workspace-border/40">
                    <Icon size={20} />
                </div>
                <div>
                    <h1 className="text-xl font-black tracking-tight uppercase leading-none">{title}</h1>
                    <div className="text-[9px] font-bold text-workspace-secondary uppercase tracking-[0.2em] mt-1 flex items-center gap-1.5">
                        {subtitle}
                    </div>
                </div>
            </div>

            <div className="flex items-center gap-4">
                {children}
                {actionButton}
            </div>
        </header>
    );
};
