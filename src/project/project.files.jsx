import ProjectFilesDesign from './project.filesdesign'; // Renders every share in one unified list.
import { formatBakuDateTime } from '../dateUtils'; // Formats share timestamps as DD.MM.YYYY HH:mm.

function getShareAttachments(value) { // Normalizes image strings and supported backend attachment objects.
  if (typeof value === 'string') { // Reads JSON-encoded attachment lists and direct image URLs.
    try { // Attempts to parse serialized attachment metadata.
      const parsedAttachments = JSON.parse(value); // Reads serialized strings, arrays, or image objects.
      if (parsedAttachments !== value) return getShareAttachments(parsedAttachments); // Normalizes decoded attachment data recursively.
    } catch { // Treats non-JSON strings as direct image sources.
      return [{ dataUrl: value }]; // Keeps raw data URLs and image URLs renderable.
    } // Ends attachment JSON parsing.
    return [{ dataUrl: value }]; // Keeps a JSON string that decodes to itself as an image source.
  } // Ends direct attachment string handling.

  const attachments = Array.isArray(value) ? value : value ? [value] : []; // Supports arrays and singular attachment values.
  return attachments.flatMap((attachment) => { // Converts every supported attachment shape to one image source.
    if (typeof attachment === 'string') return [{ dataUrl: attachment }]; // Uses string attachments directly as image sources.
    if (!attachment || typeof attachment !== 'object') return []; // Skips unsupported attachment values.
    const dataUrl = attachment.dataUrl ?? attachment.data_url ?? attachment.url ?? attachment.data ?? attachment.src ?? attachment.base64; // Accepts current and legacy source properties.
    return typeof dataUrl === 'string' && dataUrl ? [{ ...attachment, dataUrl }] : []; // Keeps metadata while requiring a usable image source.
  }); // Ends attachment normalization.
} // Ends share attachment normalization.

function hasShareAttachments(note) { // Detects image-only shares before normalizing their text.
  return getShareAttachments(note.attachments ?? note.attachment).length > 0; // Includes arrays, JSON strings, and singular image fields.
} // Ends image-only share detection.

function normalizeNotes(value) { // Normalizes stored note formats without losing author or attachment metadata.
  if (Array.isArray(value)) { // Handles structured note collections.
    return value.flatMap((note) => normalizeNotes(note)); // Parses every note entry in the stored array.
  } // Ends array handling.

  if (typeof value === 'string') { // Handles JSON and legacy plain-text note fields.
    if (!value.trim()) return []; // Skips blank note values.
    try { // Attempts to parse JSON-encoded notes.
      const parsedNotes = JSON.parse(value); // Reads serialized note data from the API.
      if (parsedNotes !== value) return normalizeNotes(parsedNotes); // Normalizes parsed arrays, objects, and strings.
    } catch { // Keeps malformed legacy text safe to render.
      // Leaves legacy plain-text notes unstructured so they can be excluded.
    } // Ends JSON parsing.
    return [{ text: value }]; // Marks plain-string notes as lacking the timestamped share format.
  } // Ends string handling.

  if (value && typeof value === 'object') { // Handles structured note and share objects.
    const text = value.text ?? value.note ?? value.content; // Accepts supported backend note-text fields.
    if ((typeof text !== 'string' || !text.trim()) && !hasShareAttachments(value)) return []; // Keeps image-only shares but skips empty records.
    return [{ ...value, text: typeof text === 'string' ? text : '' }]; // Preserves metadata and attached images on the share.
  } // Ends object handling.

  return []; // Ignores unsupported note values.
} // Ends note normalization.

function getTaskNotes(task) { // Collects timestamped notes and image shares from task.notes.
  return normalizeNotes(task.notes).filter((note) => note.created_at || hasShareAttachments(note)); // Reads task.notes and retains image shares without timestamps.
} // Ends task note collection.

function getContributorName(candidates, fallback) { // Resolves a share author from saved metadata.
  const contributor = candidates.find(Boolean); // Selects the first available author value.
  if (typeof contributor === 'string') return contributor; // Returns a saved display name.
  if (contributor && typeof contributor === 'object') { // Supports nested backend user objects.
    return contributor.name || contributor.full_name || fallback || 'Team Lead'; // Uses a stable readable fallback.
  } // Ends nested contributor handling.
  return fallback || 'Team Lead'; // Falls back to the task owner when legacy author metadata is missing.
} // Ends contributor name resolution.

function getUniqueAttachments(attachments, seenImageUrls) { // Removes repeated images from embedded and legacy fields by source URL.
  return attachments.map((attachment, index) => ({ attachment, index })).filter(({ attachment }) => { // Retains original indexes for unique image sources.
    const imageUrl = attachment.dataUrl; // Uses the normalized URL or data URL as the duplicate key.
    if (!imageUrl || seenImageUrls.has(imageUrl)) return false; // Drops missing or previously displayed image sources.
    seenImageUrls.add(imageUrl); // Marks this image source as displayed.
    return true; // Keeps the first image with this source.
  }); // Ends duplicate filtering.
} // Ends unique image filtering.

function ProjectFiles({ tasks = [] }) { // Builds a unified share feed from project tasks.
  const files = tasks.flatMap((task, taskIndex) => { // Creates share cards without splitting notes and images into sections.
    const taskId = task._rowKey ?? task.id ?? `task-${taskIndex}`; // Keeps each share tied to its source task.
    const taskTitle = task.title || 'Untitled task'; // Labels each share with its task name.
    const taskOwnerName = task.user?.name || 'Team Lead'; // Supplies the required legacy author fallback.
    const notes = getTaskNotes(task); // Collects all timestamped share text.
    const taskAttachments = getShareAttachments(task.attachments ?? task.attachment); // Reads legacy task-level images for pairing and deduplication.
    const seenImageUrls = new Set(); // Deduplicates image sources within this task without hiding another task's attachment.
    const noteShares = notes.map((note, noteIndex) => { // Builds one card for every timestamped note.
      const noteAttachments = getUniqueAttachments(getShareAttachments(note.attachments ?? note.attachment), seenImageUrls); // Reads each embedded image source once.
      const attachments = noteAttachments.map(({ attachment }, attachmentIndex) => ({ // Adds positions for multiple images in one share.
        ...attachment, // Preserves the original image metadata.
        index: attachmentIndex, // Distinguishes images within the share.
        count: noteAttachments.length, // Provides accessible multi-image labels.
      })); // Ends embedded image normalization.
      return { // Creates one combined note-and-image share item.
        id: `${taskId}-share-${note.id ?? noteIndex}`, // Gives the share card a stable key.
        taskTitle, // Keeps the related task title on the share.
        text: note.text, // Displays the note immediately below its images.
        authorName: getContributorName([note.author], taskOwnerName), // Uses the note author or task owner.
        dateValue: note.created_at, // Preserves the source timestamp for the time element.
        dateLabel: formatBakuDateTime(note.created_at), // Displays the share date as DD.MM.YYYY HH:mm.
        attachments, // Keeps share images paired with their note.
      }; // Ends the combined share item.
    }); // Ends note share mapping.
    const standaloneAttachments = getUniqueAttachments(taskAttachments, seenImageUrls) // Retains legacy images not already shown in a share.
      .map(({ attachment, index: attachmentIndex }) => ({ // Wraps each unpaired legacy image as a share card.
        id: `${taskId}-attachment-${attachment.id ?? attachmentIndex}`, // Gives the legacy image card a stable key.
        taskTitle, // Keeps the related task title on the image card.
        text: '', // Leaves image-only legacy shares without an invented note.
        authorName: getContributorName([attachment.uploaded_by, attachment.author, attachment.uploaded_by_name], taskOwnerName), // Uses uploader metadata or the task owner.
        dateValue: attachment.created_at ?? attachment.uploaded_at ?? attachment.createdAt, // Preserves the original image timestamp.
        dateLabel: formatBakuDateTime(attachment.created_at ?? attachment.uploaded_at ?? attachment.createdAt), // Leaves missing image dates empty.
        attachments: [{ ...attachment, index: attachmentIndex, count: taskAttachments.length }], // Keeps the image in the unified card format.
      })); // Ends legacy image wrapping.
    return [...noteShares, ...standaloneAttachments]; // Retains every share and every old unpaired image.
  }); // Ends task-to-share mapping.

  return <ProjectFilesDesign files={files} />; // Renders the unified share list.
} // Ends the Files tab data component.

export default ProjectFiles; // Exports the Files tab component.
