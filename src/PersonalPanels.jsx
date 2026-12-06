import { useEffect, useMemo, useRef, useState } from 'react';
import { getTodayDateInputValue } from './dateUtils';
import './personalPanels.css';

function getTaskDate(value) {
  if (!value) return '';
  const datePart = String(value).match(/^\d{4}-\d{2}-\d{2}/);
  if (datePart) return datePart[0];
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-');
}

function getTaskNotes(notes) {
  if (Array.isArray(notes)) {
    return notes.flatMap((note, index) => {
      const text = typeof note === 'string'
        ? note
        : note?.text ?? note?.content ?? note?.description;
      return typeof text === 'string' && text.trim()
        ? [{ ...((note && typeof note === 'object') ? note : {}), id: note?.id ?? index, text }]
        : [];
    });
  }
  if (typeof notes !== 'string' || !notes.trim()) return [];
  try {
    const parsedNotes = JSON.parse(notes);
    if (Array.isArray(parsedNotes)) return getTaskNotes(parsedNotes);
    if (parsedNotes && typeof parsedNotes === 'object') return getTaskNotes([parsedNotes]);
    if (typeof parsedNotes === 'string' && parsedNotes !== notes) return getTaskNotes(parsedNotes);
  } catch {
    // Plain text is one legacy note.
  }
  return [{ id: 'legacy-note', text: notes }];
}

function PersonalPanels({
  tasks = [],
  currentUserId,
  onMarkNotificationsRead,
  onOpenTask,
}) {
  const panelsRef = useRef(null);
  const [openPanel, setOpenPanel] = useState(null);
  const [notificationError, setNotificationError] = useState('');
  const personalTasks = useMemo(() => tasks.filter((task) => (
    currentUserId != null && String(task.user_id) === String(currentUserId)
  )), [currentUserId, tasks]);
  const reminders = useMemo(() => {
    const today = getTodayDateInputValue();
    return personalTasks.flatMap((task, index) => {
      const status = String(task.status || '').toLowerCase().replace(/[\s_-]/g, '');
      if (task.completed || status === 'done' || status === 'completed') return [];
      const dueDate = getTaskDate(task.due_date);
      if (!dueDate || dueDate > today) return [];
      return [{
        id: task.id ?? task._rowKey ?? `task-${index}`,
        taskNumber: index + 1,
        task,
        title: task.title || 'Untitled task',
        label: dueDate < today ? 'Gecikmiş' : 'Bu gün',
        isUnread: task.is_notification_read === false
          || task.is_notification_read === 0
          || task.is_notification_read === '0',
      }];
    });
  }, [personalTasks]);
  const recentNotes = useMemo(() => personalTasks.flatMap((task, taskIndex) => (
    getTaskNotes(task.notes).map((note, noteIndex) => ({
      id: `${task.id ?? task._rowKey ?? taskIndex}-${note.id ?? noteIndex}`,
      task,
      taskTitle: task.title || 'Untitled task',
      text: note.text,
      date: note.createdAt ?? note.created_at ?? note.updatedAt ?? note.updated_at
        ?? task.updated_at ?? task.created_at ?? '',
      order: taskIndex * 1000 + noteIndex,
    }))
  )), [personalTasks]).sort((first, second) => {
    const firstTime = new Date(first.date).getTime();
    const secondTime = new Date(second.date).getTime();
    const safeFirstTime = Number.isNaN(firstTime) ? Number.NEGATIVE_INFINITY : firstTime;
    const safeSecondTime = Number.isNaN(secondTime) ? Number.NEGATIVE_INFINITY : secondTime;
    return safeSecondTime - safeFirstTime || second.order - first.order;
  });

  useEffect(() => {
    if (!openPanel) return undefined;
    function closeOnOutsideClick(event) {
      if (!panelsRef.current?.contains(event.target)) setOpenPanel(null);
    }
    document.addEventListener('mousedown', closeOnOutsideClick);
    return () => document.removeEventListener('mousedown', closeOnOutsideClick);
  }, [openPanel]);

  function togglePanel(panel) {
    const isOpening = openPanel !== panel;
    setOpenPanel(isOpening ? panel : null);
    if (panel !== 'reminders' || !isOpening) return;

    setNotificationError('');
    Promise.resolve(onMarkNotificationsRead?.(reminders.map((reminder) => reminder.id)))
      .then((wasMarkedRead) => {
        if (wasMarkedRead === false) {
          setNotificationError('Bildirişləri oxunmuş kimi işarələmək mümkün olmadı.');
        }
      })
      .catch(() => setNotificationError('Bildirişləri oxunmuş kimi işarələmək mümkün olmadı.'));
  }

  return (
    <div className="personal-header-panels" ref={panelsRef}>
      <button
        className="personal-panel-icon"
        type="button"
        aria-label="Notifications"
        aria-expanded={openPanel === 'reminders'}
        onClick={() => togglePanel('reminders')}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
          <path d="M10 21h4" />
        </svg>
        {reminders.some((reminder) => reminder.isUnread) && (
          <span className="personal-panel-dot" aria-label="Unread reminders" />
        )}
      </button>
      <button
        className="personal-panel-icon"
        type="button"
        aria-label="Messages"
        aria-expanded={openPanel === 'notes'}
        onClick={() => togglePanel('notes')}
      >
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5 8 8 0 0 1-3.2-.7L4 20l1.5-4A7.5 7.5 0 1 1 20 11.5Z" />
          <path d="M8.5 11.5h.01M12.5 11.5h.01M16.5 11.5h.01" />
        </svg>
      </button>
      {openPanel === 'reminders' && (
        <section className="personal-panel-popover" role="dialog" aria-label="Şəxsi xatırlatmalar">
          <h2>Şəxsi xatırlatmalar</h2>
          {notificationError && <p className="personal-panel-error" role="alert">{notificationError}</p>}
          {reminders.length > 0 ? (
            <ul>
              {reminders.map((reminder) => (
              <li
                key={reminder.id}
                role={reminder.label === 'Gecikmiş' && onOpenTask ? 'button' : undefined}
                tabIndex={reminder.label === 'Gecikmiş' && onOpenTask ? 0 : undefined}
                style={reminder.label === 'Gecikmiş' && onOpenTask ? { cursor: 'pointer' } : undefined}
                onClick={reminder.label === 'Gecikmiş' && onOpenTask ? () => {
                  setOpenPanel(null);
                  onOpenTask(reminder.task);
                } : undefined}
                onKeyDown={reminder.label === 'Gecikmiş' && onOpenTask ? (event) => {
                  if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    setOpenPanel(null);
                    onOpenTask(reminder.task);
                  }
                } : undefined}
              >
                <span>
                  {reminder.label === 'Gecikmiş' && <strong>#{reminder.taskNumber} </strong>}
                  {reminder.title}
                </span>
                  <span className={`personal-panel-reminder-label${reminder.label === 'Gecikmiş' ? ' overdue' : ''}`}>
                    {reminder.label}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="personal-panel-empty">Təcili və ya gecikmiş tapşırığınız yoxdur</p>
          )}
        </section>
      )}
      {openPanel === 'notes' && (
        <section className="personal-panel-popover" role="dialog" aria-label="Son qeydlər">
          <h2>Son qeydlər</h2>
          {recentNotes.length > 0 ? (
            <ul>
              {recentNotes.map((note) => (
                <li key={note.id}>
                  <button
                    className="personal-panel-note"
                    type="button"
                    onClick={() => {
                      setOpenPanel(null);
                      onOpenTask?.(note.task);
                    }}
                  >
                    <span>{note.text}</span>
                    <strong>{note.taskTitle}</strong>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="personal-panel-empty">Hələ qeyd yoxdur</p>
          )}
        </section>
      )}
    </div>
  );
}

export default PersonalPanels;
