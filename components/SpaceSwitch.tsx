import React from 'react';
import { Briefcase, Home, Layers, X } from 'lucide-react';
import { useSpace } from '../context/SpaceContext';
import { ActiveSpace, SPACE_LABEL } from '../lib/spaces';

const OPTIONS: { id: ActiveSpace; icon: React.ElementType }[] = [
  { id: 'all', icon: Layers },
  { id: 'work', icon: Briefcase },
  { id: 'personal', icon: Home },
];

/** Segmented All · Work · Personal (phone Today screen, settings). */
export const SpaceSwitch: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { active, setActive } = useSpace();
  return (
    <div role="radiogroup" aria-label="Space" className={`grid grid-cols-3 p-1 rounded-xl bg-[#ECEEF1] ${className}`}>
      {OPTIONS.map(({ id, icon: Icon }) => (
        <button
          key={id}
          role="radio"
          aria-checked={active === id}
          onClick={() => setActive(id)}
          className={`h-10 rounded-lg flex items-center justify-center gap-1.5 text-[15px] font-semibold transition-colors ${
            active === id ? 'bg-white shadow-sm text-workspace-text' : 'text-[#3B4049]'
          }`}
        >
          <Icon size={16} strokeWidth={2.2} />
          {SPACE_LABEL[id]}
        </button>
      ))}
    </div>
  );
};

/** Vertical icon switch for the 72px desktop sidebar. */
export const SpaceSwitchCompact: React.FC = () => {
  const { active, setActive } = useSpace();
  return (
    <div role="radiogroup" aria-label="Space" className="flex flex-col gap-1 p-1 rounded-2xl bg-white border border-workspace-border">
      {OPTIONS.map(({ id, icon: Icon }) => (
        <button
          key={id}
          role="radio"
          aria-checked={active === id}
          aria-label={SPACE_LABEL[id]}
          title={id === 'all' ? 'Show everything' : `${SPACE_LABEL[id]} only`}
          onClick={() => setActive(id)}
          className={`w-10 h-9 rounded-xl flex items-center justify-center transition-colors ${
            active === id ? 'bg-workspace-accent text-white' : 'text-workspace-secondary hover:bg-workspace-selection hover:text-workspace-accent'
          }`}
        >
          <Icon size={17} strokeWidth={2.2} />
        </button>
      ))}
    </div>
  );
};

/** Shown in module headers while a space filter is on; tapping it shows everything again. */
export const SpacePill: React.FC = () => {
  const { active, setActive } = useSpace();
  if (active === 'all') return null;
  const Icon = active === 'work' ? Briefcase : Home;
  return (
    <button
      onClick={() => setActive('all')}
      title="Showing only this space. Click to show everything."
      aria-label={`${SPACE_LABEL[active]} only. Show everything`}
      className="shrink-0 inline-flex items-center gap-1 h-7 pl-2 pr-1.5 rounded-full bg-workspace-selection text-workspace-accent text-[13px] font-semibold normal-case tracking-normal"
    >
      <Icon size={13} strokeWidth={2.4} />
      {SPACE_LABEL[active]}
      <X size={13} strokeWidth={2.4} className="opacity-70" />
    </button>
  );
};
