import { useEffect, useState } from 'react';
import './TaskTable.css';
import '../components/pagination.css';
import { formatBakuDateTimeSlash } from '../dateUtils';
import { getTaskDisplayDetails } from './taskDisplayDetails';
import { isTaskOwner, isTeamLeadUser } from './taskPermissions'; // Reuses shared ownership and role checks.

const priorities = ['High', 'Urgent', 'Medium', 'Low'];
const ITEMS_PER_PAGE = 10;

function getPerson(person, fallback) {
  if (!person) return fallback;

  if (typeof person === 'string') {
    return {
      name: person,
      initials: person
        .split(/\s+/)
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase(),
      color: fallback.color,
    };
  }

  const name = person.name || fallback.name;
  return {
    ...fallback,
    ...person,
    name,
    initials:
      person.initials ||
      name
        .split(/\s+/)
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase(),
  };
}

function getTaskStatus(task) {
  const status = String(task.status || '').toLowerCase().replace(/[\s_-]/g, '');
  if (task.completed || status === 'done' || status === 'completed') return 'done';
  if (status === 'todo' || status === 'to-do') return 'todo';
  return 'in-progress';
}

function getCreatorName(task, currentUser) {
  const creator = task.creator ?? task.created_by ?? task.createdBy;
  if (typeof creator === 'string' && !/^\d+$/.test(creator.trim())) return creator.trim();
  if (creator && typeof creator === 'object') {
    const fullName = creator.name?.trim();
    if (fullName) return fullName;
    const nameParts = [creator.first_name, creator.last_name].filter(Boolean);
    if (nameParts.length) return nameParts.join(' ');
  }

  const creatorName = task.creator_name ?? task.created_by_name;
  if (typeof creatorName === 'string' && creatorName.trim()) return creatorName.trim();
  const creatorId = task.creator_id ?? task.created_by_id ?? creator;
  if (currentUser?.id != null && String(creatorId) === String(currentUser.id)) {
    return currentUser.name || [currentUser.first_name, currentUser.last_name].filter(Boolean).join(' ');
  }
  return '';
}

function formatCreatedAt(value) {
  const match = String(value || '').match(/^(\d{4})-(\d{2})-(\d{2})(?:[T\s](\d{2}):(\d{2}))?/);
  if (!match) return { date: '—', time: '' };
  return {
    date: `${match[3]}/${match[2]}/${match[1]}`,
    time: match[4] ? `${match[4]}:${match[5]}` : '',
  };
}

function formatCreatedAtInBaku(value) {
  const match = formatBakuDateTimeSlash(value).match(/^(\d{2}\/\d{2}\/\d{4})(?:\s+(\d{2}:\d{2}))?$/);
  if (!match) return { date: '—', time: '' };
  return { date: match[1], time: match[2] || '' };
}

function TaskTable({
  tasks = [],
  currentUser,
  onDeleteTask,
  onUpdateTaskStatus,
  onOpenTask,
  paginationResetKey,
}) {
  const isTeamLead = isTeamLeadUser(currentUser); // Allows Team Leads to change any status and see delete actions.
  const tableStyle = { width: '100%', tableLayout: 'fixed' };
  const tableCellStyle = {
    minWidth: 0,
    padding: '8px 5px',
    whiteSpace: 'normal',
    overflowWrap: 'anywhere',
  };
  const [currentPage, setCurrentPage] = useState(1);
  const rows = tasks.map((task, index) => {
    const { defaults, priority, date } = getTaskDisplayDetails(task, index);

    return {
      task,
      index,
      defaults,
      priority,
      date,
      status: getTaskStatus(task),
    };
  });
  const totalPages = Math.ceil(rows.length / ITEMS_PER_PAGE);
  const activePage = Math.min(currentPage, Math.max(totalPages, 1));
  const visibleRows = rows.slice((activePage - 1) * ITEMS_PER_PAGE, activePage * ITEMS_PER_PAGE);

  useEffect(() => {
    setCurrentPage(1);
  }, [tasks, paginationResetKey]);

  return (
    <div className="task-table-card mytasks-task-table-card">
      <style>{`
        @media (max-width: 1023px) {
          .mytasks-task-table-card .task-table-scroll {
            overflow-x: auto;
          }

          .mytasks-task-table-card .task-table {
            min-width: 850px;
          }

          .mytasks-task-table-card .task-table th,
          .mytasks-task-table-card .task-table td,
          .mytasks-task-table-card .task-person > span,
          .mytasks-task-table-card .task-title {
            overflow-wrap: break-word !important;
            word-break: normal !important;
          }
        }

        @media (min-width: 1024px) {
          .mytasks-task-table-card .task-table-scroll {
            overflow-x: visible;
          }

          .mytasks-task-table-card .task-table {
            min-width: 100%;
          }
        }
      `}</style>
      <div className="task-table-scroll">
        <table className="task-table" style={tableStyle}>
          <colgroup>
            {isTeamLead ? (
              <>
                <col style={{ width: '4%' }} />
                <col style={{ width: '18%' }} />
                <col style={{ width: '15%' }} />
                <col style={{ width: '16%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '12%' }} />
                <col style={{ width: '8%' }} />
                <col style={{ width: '9%' }} />
                <col style={{ width: '6%' }} />
              </>
            ) : (
              <>
              <col style={{ width: '5%' }} />
              <col style={{ width: '23%' }} />
              <col style={{ width: '20%' }} />
              <col style={{ width: '15%' }} />
              <col style={{ width: '15%' }} />
              <col style={{ width: '10%' }} />
              <col style={{ width: '12%' }} />
              </>
            )}
          </colgroup>
          <thead>
            <tr>
              <th className="task-row-number-heading" style={tableCellStyle}>#</th>
              <th className="task-name-heading" style={tableCellStyle}>Task Name</th>
              {isTeamLead && <th style={tableCellStyle}>People</th>}
              <th className="task-created-by-heading" style={tableCellStyle}>Created People</th>
              <th className="task-created-at-heading" style={tableCellStyle}>Created At</th>
              <th style={tableCellStyle}>Deadline</th>
              <th style={tableCellStyle}>Priority</th>
              <th style={tableCellStyle}>Status</th>
              {isTeamLead && <th className="task-actions-heading" style={tableCellStyle}>Actions</th> /* Hides the actions column from ordinary users. */}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map(({ task, index, defaults, priority, date, status }, pageIndex) => { // Renders the current page without reapplying filters in the browser.
              const person = getPerson(getTaskDisplayDetails(task, index).person, defaults.people);
              const { time } = getTaskDisplayDetails(task, index);
              const rowNumber = ((activePage - 1) * ITEMS_PER_PAGE) + pageIndex + 1;
              const createdAt = formatCreatedAtInBaku(task.created_at);
              const deadline = formatCreatedAt(time ? `${date} ${time}` : date);
              const creatorName = getCreatorName(task, currentUser) || '—';
              const creator = creatorName === '—' ? null : getPerson(creatorName, defaults.people);
              const nextStatus = {
                todo: 'in-progress',
                'in-progress': 'done',
                done: 'todo',
              }[status];
              const canChangeStatus = isTeamLead || isTaskOwner(task, currentUser); // Enables status changes for leads and task owners.

              return (
                <tr key={task._rowKey ?? task.id ?? index}>
                  <td className="task-row-number-cell" style={tableCellStyle}>{rowNumber}</td>
                  <td className="task-name-cell" style={tableCellStyle}>
                    <button
                      className="task-title"
                      type="button"
                      onClick={() => onOpenTask?.(task)}
                      aria-label={`View details for ${task.title}`}
                    >
                      {task.title}
                    </button>
                    {task.project?.name && (
                      <span className="task-project-name">{task.project.name}</span>
                    )}
                  </td>
                  {isTeamLead && <td style={tableCellStyle}>
                    <div className="task-person" style={{ minWidth: 0, gap: '4px', whiteSpace: 'normal' }}>
                      {person.avatar ? (
                        <img src={person.avatar} alt="" className="task-avatar" style={{ flexShrink: 0 }} />
                      ) : (
                        <span
                          className={`task-avatar task-avatar-${person.color}`}
                          style={{ flexShrink: 0 }}
                          aria-hidden="true"
                        >
                          {person.initials}
                        </span>
                      )}
                      <span style={{ maxWidth: '160px', whiteSpace: 'normal', overflowWrap: 'anywhere', lineHeight: 1.2 }}>
                        {person.name}
                      </span>
                    </div>
                  </td>}
                  <td className="task-created-by-cell" style={tableCellStyle}>
                    {creator ? (
                      <div className="task-person" style={{ minWidth: 0, gap: '4px', whiteSpace: 'normal' }}>
                        <span
                          className={`task-avatar task-avatar-${creator.color}`}
                          style={{ flexShrink: 0 }}
                          aria-hidden="true"
                        >
                          {creator.initials}
                        </span>
                        <span style={{ maxWidth: '160px', whiteSpace: 'normal', overflowWrap: 'anywhere', lineHeight: 1.2 }}>
                          {creatorName}
                        </span>
                      </div>
                    ) : '—'}
                  </td>
                  <td className="task-created-at-cell" style={tableCellStyle}>
                    <div className="task-date" style={tableCellStyle}>
                      <span>{createdAt.date}</span>
                      <span>{createdAt.time}</span>
                    </div>
                  </td>
                  <td style={tableCellStyle}>
                    <div className="task-date" style={tableCellStyle}>
                      <span>{deadline.date}</span>
                      <span>{deadline.time}</span>
                    </div>
                  </td>
                  <td style={tableCellStyle}>
                    <span
                      className={`task-badge priority-${priorities.includes(priority) ? priority.toLowerCase() : 'medium'}`}
                      style={{ maxWidth: '100%', minWidth: '85px', padding: '4px 12px', fontSize: '13px', fontWeight: 600, textAlign: 'center', whiteSpace: 'normal', overflowWrap: 'anywhere' }}
                    >
                      {priority}
                    </span>
                  </td>
                  <td style={tableCellStyle}>
                    <button
                      className={`task-badge task-status task-status-button status-${status}`}
                      style={{ maxWidth: '100%', minWidth: '85px', padding: '4px 12px', fontSize: '13px', fontWeight: 600, textAlign: 'center', whiteSpace: 'normal', justifyContent: 'center' }}
                      type="button"
                      aria-label={`Mark ${task.title} as ${
                        nextStatus === 'todo' ? 'To Do' : nextStatus === 'done' ? 'done' : 'in progress'
                      }`}
                      disabled={!canChangeStatus} // Locks status buttons for tasks owned by another user.
                      onClick={() => onUpdateTaskStatus?.(task, nextStatus)}
                    >
                      {status === 'done' ? 'Done' : status === 'todo' ? 'To Do' : 'In progress'}
                    </button>
                  </td>
                  {isTeamLead && ( // Renders an actions cell only for Team Leads.
                    <td style={tableCellStyle}>
                      {/* Keeps the delete control inside the lead-only actions column. */}
                      <button
                        className="task-delete-button"
                        type="button"
                        aria-label={`Delete ${task.title}`}
                        onClick={() => onDeleteTask?.(task)}
                        style={{ padding: '5px 4px', whiteSpace: 'normal' }}
                      >
                        <svg
                          viewBox="0 0 24 24"
                          aria-hidden="true"
                          style={{
                            width: '16px',
                            height: '16px',
                            fill: 'none',
                            stroke: 'currentColor',
                            strokeWidth: 1.8,
                            strokeLinecap: 'round',
                            strokeLinejoin: 'round',
                          }}
                        >
                          <path d="M4 7h16M9 7V4h6v3m-9 0 1 14h10l1-14M10 11v6m4-6v6" />
                        </svg>
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td className="task-table-empty" colSpan={isTeamLead ? 9 : 7}>
                  {tasks.length === 0 ? 'No tasks to display.' : 'Seçilən filtrlərə uyğun task tapılmadı.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {totalPages > 0 && (
        <nav className="pagination" aria-label="tasks pagination" style={{ justifyContent: 'flex-end' }}>
          <div className="pagination-controls">
            <button
              type="button"
              aria-label="Previous page"
              disabled={activePage === 1}
              onClick={() => setCurrentPage(activePage - 1)}
            >
              &lt;
            </button>
            <div className="pagination-pages">
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
                <button
                  type="button"
                  key={page}
                  aria-label={`Page ${page}`}
                  aria-current={activePage === page ? 'page' : undefined}
                  className={activePage === page ? 'active' : ''}
                  onClick={() => setCurrentPage(page)}
                >
                  {page}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-label="Next page"
              disabled={activePage === totalPages}
              onClick={() => setCurrentPage(activePage + 1)}
            >
              &gt;
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}

export default TaskTable;
