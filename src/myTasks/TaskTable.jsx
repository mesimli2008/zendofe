import { useEffect, useState } from 'react';
import './TaskTable.css';
import { getTaskDisplayDetails } from './taskDisplayDetails';
import { isTaskOwner, isTeamLeadUser } from './taskPermissions'; // Reuses shared ownership and role checks.
import Pagination from '../components/Pagination';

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

function TaskTable({
  tasks = [],
  currentUser,
  onDeleteTask,
  onUpdateTaskStatus,
  onOpenTask,
  paginationResetKey,
}) {
  const isTeamLead = isTeamLeadUser(currentUser); // Allows Team Leads to change any status and see delete actions.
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
    <div className="task-table-card">
      <div className="task-table-scroll">
        <table className="task-table">
          <thead>
            <tr>
              <th className="task-row-number-heading">#</th>
              <th className="task-name-heading">Task Name</th>
              <th>People</th>
              <th>Priority</th>
              <th className="task-created-by-heading">Created By</th>
              <th className="task-created-at-heading">Created At</th>
              <th>Deadline</th>
              <th>Status</th>
              {isTeamLead && <th>Actions</th> /* Hides the actions column from ordinary users. */}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map(({ task, index, defaults, priority, date, status }, pageIndex) => { // Renders the current page without reapplying filters in the browser.
              const person = getPerson(getTaskDisplayDetails(task, index).person, defaults.people);
              const { time } = getTaskDisplayDetails(task, index);
              const rowNumber = ((activePage - 1) * ITEMS_PER_PAGE) + pageIndex + 1;
              const createdAt = formatCreatedAt(task.created_at);
              const nextStatus = {
                todo: 'in-progress',
                'in-progress': 'done',
                done: 'todo',
              }[status];
              const canChangeStatus = isTeamLead || isTaskOwner(task, currentUser); // Enables status changes for leads and task owners.

              return (
                <tr key={task._rowKey ?? task.id ?? index}>
                  <td className="task-row-number-cell">{rowNumber}</td>
                  <td className="task-name-cell">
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
                  <td>
                    <div className="task-person">
                      {person.avatar ? (
                        <img src={person.avatar} alt="" className="task-avatar" />
                      ) : (
                        <span
                          className={`task-avatar task-avatar-${person.color}`}
                          aria-hidden="true"
                        >
                          {person.initials}
                        </span>
                      )}
                      <span>{person.name}</span>
                    </div>
                  </td>
                  <td>
                    <span className={`task-badge priority-${priorities.includes(priority) ? priority.toLowerCase() : 'medium'}`}>
                      {priority}
                    </span>
                  </td>
                  <td className="task-created-by-cell">{getCreatorName(task, currentUser)}</td>
                  <td className="task-created-at-cell">
                    <div className="task-date">
                      <span>{createdAt.date}</span>
                      <span>{createdAt.time}</span>
                    </div>
                  </td>
                  <td>
                    <div className="task-date">
                      <span>{date}</span>
                      <span>{time}</span>
                    </div>
                  </td>
                  <td>
                    <button
                      className={`task-badge task-status task-status-button status-${status}`}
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
                    <td>
                      {/* Keeps the delete control inside the lead-only actions column. */}
                      <button
                        className="task-delete-button"
                        type="button"
                        aria-label={`Delete ${task.title}`}
                        onClick={() => onDeleteTask?.(task)}
                      >
                        Sil
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
            {rows.length === 0 && (
              <tr>
                <td className="task-table-empty" colSpan={isTeamLead ? 9 : 8}>
                  {tasks.length === 0 ? 'No tasks to display.' : 'Seçilən filtrlərə uyğun task tapılmadı.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      <Pagination
        totalItems={rows.length}
        itemsPerPage={ITEMS_PER_PAGE}
        currentPage={activePage}
        onPageChange={setCurrentPage}
        itemLabel="tasks"
      />
    </div>
  );
}

export default TaskTable;
