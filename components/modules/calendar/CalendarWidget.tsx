import React, { useMemo } from 'react';
import { addDays, format, parseISO } from 'date-fns';
import { buildCalendarEvents } from '../../../lib/calendarEvents';
import { toDay, todayStr } from '../../../lib/recurrence';
import { KIND_STYLE, useCalendarSources } from './CalendarApp';

/** Dashboard widget: the next 7 days at a glance. */
export const CalendarWidget: React.FC<{ isEditMode: boolean }> = ({ isEditMode }) => {
  const { sources } = useCalendarSources();
  const today = todayStr();
  const events = useMemo(
    () => buildCalendarEvents(sources, today, toDay(addDays(new Date(), 7))).filter(e => !e.done && e.kind !== 'worklog').slice(0, 5),
    [sources, today]
  );

  return (
    <div className="h-full flex flex-col gap-1.5" onClick={() => !isEditMode && (window.location.hash = '#calendar')}>
      {events.map(ev => (
        <div key={ev.id} className="flex items-center gap-2 p-2 rounded-lg bg-workspace-sidebar/30 border border-workspace-border/20 min-w-0">
          <span className={`w-1.5 h-1.5 rounded-full shrink-0 ${KIND_STYLE[ev.kind].dot}`} />
          <span className="text-[11px] font-bold text-workspace-text truncate flex-1">{ev.title}</span>
          <span className="text-[10px] font-semibold text-workspace-secondary shrink-0">{ev.date === today ? 'Today' : format(parseISO(ev.date), 'EEE d')}</span>
        </div>
      ))}
      {events.length === 0 && <div className="h-full flex items-center justify-center opacity-40 text-[10px] font-black uppercase tracking-widest">Nothing this week</div>}
    </div>
  );
};
