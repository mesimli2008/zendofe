import ProjectActivityDesign from './project.activtydesign';
import { formatBakuDateTime } from '../dateUtils';

function getStatusLabel(status) {
  const labels = {
    todo: 'To Do',
    'to-do': 'To Do',
    'in-progress': 'In Progress',
    done: 'Done',
    complete: 'Done',
    completed: 'Done',
  };
  const normalizedStatus = String(status ?? '').trim().toLowerCase().replace(/[\s_]+/g, '-');
  return labels[normalizedStatus] || status || 'Unknown';
}

function formatActivityDateTime(value) {
  return formatBakuDateTime(value); // Uses the shared date-first Bakı formatter without shifting naive backend timestamps.
}

function ProjectActivity({ activities = [], loading = false, error = '' }) {
  return (
    <ProjectActivityDesign
      activities={activities}
      loading={loading}
      error={error}
      getStatusLabel={getStatusLabel}
      formatActivityDateTime={formatActivityDateTime}
    />
  );
}

export default ProjectActivity;
