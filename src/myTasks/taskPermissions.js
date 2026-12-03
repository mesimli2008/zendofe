export function isTeamLeadUser(currentUser) { // Shares the project-wide Team Lead permission check.
  const isTeamLead = currentUser?.position?.toLowerCase().trim() === 'team lead'; // Normalizes role casing and surrounding spaces.
  return isTeamLead; // Returns the role check used by every delete control.
}

export function isTaskOwner(task, currentUser) { // Allows ownership checks to use either task ids or names.
  const taskUserId = task?.user_id ?? task?.user?.id; // Reads the assigned id from either supported task response shape.
  const currentUserId = currentUser?.id; // Reads the signed-in user's id.
  const hasMatchingIds = taskUserId != null && currentUserId != null // Avoids treating missing ids as matching.
    && String(taskUserId).trim() !== '' && String(currentUserId).trim() !== '' // Rejects empty id values.
    && Number.isFinite(Number(taskUserId)) && Number.isFinite(Number(currentUserId)) // Requires numeric ids before comparing.
    && Number(taskUserId) === Number(currentUserId); // Matches numeric and string-form ids consistently.
  const taskAssignee = task?.user?.name || task?.assignee; // Uses the assigned user's name or the legacy assignee value.
  const taskAssigneeName = typeof taskAssignee === 'string' ? taskAssignee : taskAssignee?.name; // Supports string and nested assignee shapes.
  const currentUserName = currentUser?.name; // Reads the active user's display name.
  const hasMatchingNames = typeof taskAssigneeName === 'string' && typeof currentUserName === 'string' // Requires both names.
    && taskAssigneeName.trim().toLowerCase() === currentUserName.trim().toLowerCase(); // Matches names without case or whitespace differences.
  return hasMatchingIds || hasMatchingNames; // Grants ownership when either reliable identity matches.
}
