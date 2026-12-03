export function getTaskAttachments(task) {
  let attachments = Array.isArray(task.attachments)
    ? task.attachments
    : task.attachment
      ? [task.attachment]
      : [];

  if (typeof task.attachments === 'string') {
    try {
      const parsedAttachments = JSON.parse(task.attachments);
      attachments = Array.isArray(parsedAttachments) ? parsedAttachments : [];
    } catch {
      attachments = [];
    }
  }

  return attachments
    .filter((attachment) => attachment && typeof attachment === 'object')
    .map((attachment) => ({
      ...attachment,
      dataUrl: attachment.dataUrl ?? attachment.data_url ?? attachment.url ?? '',
    }))
    .filter((attachment) => attachment.dataUrl);
}
