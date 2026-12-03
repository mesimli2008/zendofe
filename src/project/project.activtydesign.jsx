function ProjectActivityDesign({
  activities,
  loading,
  error,
  getStatusLabel,
  formatActivityDateTime,
}) {
  return (
    <section className="project-activity" aria-label="Task status activity">
      {error ? (
        <p className="project-activity-empty" role="alert">{error}</p>
      ) : loading ? (
        <p className="project-activity-empty" role="status">Loading activity...</p>
      ) : activities.length > 0 ? (
        <ol>
          {activities.map((activity) => ( /* Renders each change as a timeline entry. */
            <li className="project-activity-item" key={activity.id}> {/* Separates timeline rows. */}
              <span className="project-activity-indicator" aria-hidden="true" /> {/* Marks each update with a colored dot. */}
              <div className="project-activity-copy"> {/* Groups the actor, task, status, and timestamp. */}
                <p className="project-activity-heading"> {/* Highlights who changed which task. */}
                  {activity.actorName && <><strong>{activity.actorName}</strong>{' · '}</>} {/* Emphasizes the employee when available. */}
                  <strong>{activity.taskTitle}</strong> {/* Keeps the task name visually prominent. */}
                </p>
                {activity.description ? (
                  <p className="project-activity-description">{activity.description}</p> /* Shows backend-provided activity details. */
                ) : null}
                {(activity.fromStatus || activity.toStatus) && ( /* Adds badges for a status transition. */
                  <p className="project-activity-transition"> {/* Keeps transition labels compact. */}
                    {'Status changed from '}
                    <span className="project-activity-badge project-activity-badge-from">{getStatusLabel(activity.fromStatus)}</span> {/* Shows the previous status. */}
                    {' to '}
                    <span className="project-activity-badge project-activity-badge-to">{getStatusLabel(activity.toStatus)}</span> {/* Highlights the new status. */}
                  </p>
                )}
                <time dateTime={activity.changedAt}>{formatActivityDateTime(activity.changedAt)}</time> {/* Keeps the original timestamp accessible. */}
              </div>
            </li>
          ))}
        </ol>
      ) : (
        <p className="project-activity-empty">No task status updates yet.</p>
      )}
    </section>
  );
}

export default ProjectActivityDesign;
