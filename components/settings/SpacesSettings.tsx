import React, { useEffect, useState } from 'react';
import { Briefcase, Home, Layers } from 'lucide-react';
import { useSpace } from '../../context/SpaceContext';
import { getAllModules } from '../../services/moduleRegistry';
import { noteService } from '../../services/noteService';
import { taskService } from '../../services/taskService';
import { fridgeService } from '../../services/fridgeService';
import { Assignment, SpaceKind } from '../../lib/spaces';
import { SpaceSwitch } from '../SpaceSwitch';

const CHOICES: { id: Assignment; label: string; icon: React.ElementType }[] = [
  { id: 'work', label: 'Work', icon: Briefcase },
  { id: 'both', label: 'Both', icon: Layers },
  { id: 'personal', label: 'Personal', icon: Home },
];

const AssignmentControl: React.FC<{ label: string; value: Assignment; onChange: (a: Assignment) => void }> = ({ label, value, onChange }) => (
  <div role="radiogroup" aria-label={`${label}: space`} className="grid grid-cols-3 p-0.5 rounded-lg bg-workspace-sidebar border border-workspace-border shrink-0 w-[228px]">
    {CHOICES.map(c => (
      <button
        key={c.id}
        role="radio"
        aria-checked={value === c.id}
        onClick={() => onChange(c.id)}
        className={`h-8 rounded-md text-xs font-semibold flex items-center justify-center gap-1 transition-colors ${
          value === c.id ? 'bg-white shadow-sm text-workspace-text' : 'text-workspace-secondary hover:text-workspace-text'
        }`}
      >
        <c.icon size={12} strokeWidth={2.4} />
        {c.label}
      </button>
    ))}
  </div>
);

const Section: React.FC<{ title: string; hint: string; kind: SpaceKind; items: { key: string; label: string }[]; empty: string }> = ({ title, hint, kind, items, empty }) => {
  const { assignmentOf, assign } = useSpace();
  return (
    <section className="mb-8">
      <h4 className="text-sm font-bold text-workspace-text">{title}</h4>
      <p className="text-xs text-workspace-secondary mt-0.5 mb-3">{hint}</p>
      {items.length === 0 ? (
        <p className="text-sm text-workspace-secondary italic">{empty}</p>
      ) : (
        <div className="border border-workspace-border rounded-xl divide-y divide-workspace-border/60 bg-white">
          {items.map(item => (
            <div key={item.key} className="flex items-center justify-between gap-3 px-4 py-2.5 flex-wrap">
              <span className="text-sm font-semibold text-workspace-text truncate min-w-0">{item.label}</span>
              <AssignmentControl label={item.label} value={assignmentOf(kind, item.key)} onChange={a => assign(kind, item.key, a)} />
            </div>
          ))}
        </div>
      )}
    </section>
  );
};

export const SpacesSettings: React.FC = () => {
  const [folders, setFolders] = useState<{ key: string; label: string }[]>([]);
  const [categories, setCategories] = useState<string[]>([]);
  const [tags, setTags] = useState<string[]>([]);

  useEffect(() => {
    noteService.getFolders().then(f => setFolders(f.map(x => ({ key: x.id, label: x.name }))));
    setCategories(taskService.getCategories());
    fridgeService.getAll().then(s => setTags([...new Set(s.map(x => x.tag).filter(Boolean))].sort()));
  }, []);

  const modules = getAllModules().map(m => ({ key: m.id, label: m.name }));

  return (
    <div className="max-w-2xl mx-auto animate-in slide-in-from-right-4 duration-300">
      <h3 className="text-xl font-black text-workspace-text mb-2">Spaces</h3>
      <p className="text-sm text-workspace-secondary mb-5 leading-relaxed">
        Switch between Work and Personal from the sidebar (or Today on your phone). Choose here what belongs where;
        anything marked Both shows in either space. Which space you're in is remembered per device.
      </p>
      <SpaceSwitch className="mb-8 max-w-sm" />

      <Section title="Modules" hint="Whole modules to hide from navigation, the dashboard and search in the other space." kind="modules" items={modules} empty="" />
      <Section title="Notes folders" hint="Notes follow their folder." kind="noteFolders" items={folders} empty="No folders yet." />
      <Section title="Task categories" hint="Tasks without a category show in both spaces." kind="taskCategories" items={categories.map(c => ({ key: c, label: c }))} empty="No task categories yet." />
      <Section title="Snippet tags" hint="Snippets follow their tag." kind="snippetTags" items={tags.map(t => ({ key: t, label: t }))} empty="No snippet tags yet." />
    </div>
  );
};
