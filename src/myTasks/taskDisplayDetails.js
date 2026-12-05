function getTaskDisplayDefaults() {
  return {
    people: { name: '', initials: '', color: 'purple' },
    priority: '',
    date: '',
    time: '',
  };
}

export function getTaskDisplayDetails(task = {}) {
  const defaults = getTaskDisplayDefaults();
  const dueDate = String(task.due_date || '');
  const dateTime = dueDate.match(/^(\d{4}-\d{2}-\d{2})(?:[ T](\d{2}:\d{2})(?::\d{2})?)?/);

  return {
    person: task.user?.name || defaults.people.name,
    priority: task.priority || defaults.priority,
    date: dateTime?.[1] || dueDate || defaults.date,
    time: task.time || dateTime?.[2] || defaults.time,
    defaults,
  };
}

export function getTaskCreatorName(task = {}) {
  return task?.creator_name
    || task?.creator?.name
    || (task?.creator?.first_name
      ? `${task.creator.first_name} ${task.creator.last_name || ''}`.trim()
      : '—');
}
