import './TaskTable.css';
import { getTaskDisplayDetails } from './taskDisplayDetails';
import { isTaskOwner, isTeamLeadUser } from './taskPermissions'; // Reuses shared ownership and role checks.

const priorities = ['High', 'Urgent', 'Medium', 'Low'];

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

function TaskTable({
  tasks = [],
  currentUser,
  onDeleteTask,
  onUpdateTaskStatus,
  onOpenTask,
}) {
  const isTeamLead = isTeamLeadUser(currentUser); // Allows Team Leads to change any status and see delete actions.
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

  return (
    <div className="task-table-card">
      <div className="task-table-scroll">
        <table className="task-table">
          <thead>
            <tr>
              <th className="task-name-heading">Task Name</th>
              <th>People</th>
              <th>Priority</th>
              <th>Date and Time</th>
              <th>Status</th>
              {isTeamLead && <th>Actions</th> /* Hides the actions column from ordinary users. */}
            </tr>
          </thead>
          <tbody>
            {rows.map(({ task, index, defaults, priority, date, status }) => { // Renders backend rows without reapplying filters in the browser.
              const person = getPerson(getTaskDisplayDetails(task, index).person, defaults.people);
              const { time } = getTaskDisplayDetails(task, index);
              const nextStatus = {
                todo: 'in-progress',
                'in-progress': 'done',
                done: 'todo',
              }[status];
              const canChangeStatus = isTeamLead || isTaskOwner(task, currentUser); // Enables status changes for leads and task owners.

              return (
                <tr key={task._rowKey ?? task.id ?? index}>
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
            {rows.length === 0 && ( // Shows an empty state when the backend returned no matching tasks.
              <tr>
                <td className="task-table-empty" colSpan={isTeamLead ? 6 : 5 /* Matches the visible header count. */}>
                  {tasks.length === 0 ? 'No tasks to display.' : 'Seçilən filtrlərə uyğun task tapılmadı.'}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export default TaskTable;
