import React, { ReactNode } from 'react';
import { ChevronLeft, LucideIcon } from 'lucide-react';
import { useDevice } from '../hooks/useDevice';

interface ModuleHeaderProps {
    title: string;
    subtitle: ReactNode;
    icon: LucideIcon;
    actionButton?: ReactNode;
    children?: ReactNode; // For middle content or secondary actions
    className?: string;
}

export const ModuleHeader: React.FC<ModuleHeaderProps> = ({
    title,
    subtitle,
    icon: Icon,
    actionButton,
    children,
    className = ''
}) => {
    const { isMobile } = useDevice();

    if (isMobile) {
        // Phone layout: an "up" link back to Today, a large title, the primary action top-right,
        // and secondary controls (search, filters, pagers) on their own scrollable row so nothing
        // is pushed off-screen.
        return (
            <header className={`shrink-0 bg-white border-b border-workspace-border/30 z-10 pt-safe ${className}`}>
                <div className="flex items-center justify-between gap-2 px-2 min-h-[48px]">
                    <a
                        href="#dashboard"
                        className="flex items-center gap-0.5 h-11 pl-1 pr-3 text-[17px] text-workspace-accent active:opacity-60"
                    >
                        <ChevronLeft size={24} strokeWidth={2.25} />
                        Today
                    </a>
                    {actionButton && <div className="flex items-center gap-2 pr-2 min-w-0">{actionButton}</div>}
                </div>
                <div className="px-4 pb-3">
                    <h1 className="text-[28px] leading-tight font-extrabold tracking-tight text-workspace-text break-words">{title}</h1>
                    <div className="text-[13px] font-medium text-workspace-secondary mt-0.5 flex items-center gap-1.5 flex-wrap">
                        {subtitle}
                    </div>
                </div>
                {children && (
                    <div className="px-4 pb-3 flex items-center gap-2 overflow-x-auto no-scrollbar [&>*]:shrink-0 [&>*]:!mr-0">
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
