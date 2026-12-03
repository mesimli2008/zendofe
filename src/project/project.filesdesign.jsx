import { useEffect, useState } from 'react'; // Adds local state and keyboard handling for the image lightbox.

function parseShareDateTime(value) { // Parses the Files display format and backend timestamps for sorting.
  if (value == null || value === '') return null; // Treats missing dates as unsortable.
  const dateText = String(value).trim(); // Normalizes either formatted or backend date strings.
  const formattedDate = dateText.match(/^(\d{2})\.(\d{2})\.(\d{4})\s+(\d{2}):(\d{2})(?::(\d{2}))?$/); // Captures DD.MM.YYYY HH:mm and HH:mm:ss values.
  if (formattedDate) { // Converts display timestamps without relying on browser locale parsing.
    const [, day, month, year, hour, minute, second = '00'] = formattedDate; // Extracts date, minute, and optional second components.
    const timestamp = Date.UTC(Number(year), Number(month) - 1, Number(day), Number(hour), Number(minute), Number(second)); // Builds a comparable UTC timestamp.
    const parsedDate = new Date(timestamp); // Checks that the requested date is a real calendar date.
    if (parsedDate.getUTCFullYear() === Number(year) && parsedDate.getUTCMonth() === Number(month) - 1 && parsedDate.getUTCDate() === Number(day) && Number(hour) < 24 && Number(minute) < 60 && Number(second) < 60) return timestamp; // Rejects invalid formatted dates and times.
    return null; // Leaves invalid formatted values to the source-order fallback.
  } // Ends formatted date parsing.
  const timestamp = Date.parse(dateText); // Falls back to ISO and other backend date representations.
  return Number.isFinite(timestamp) ? timestamp : null; // Returns only a valid sortable timestamp.
} // Ends share date parsing.

function ProjectFilesDesign({ files }) { // Renders notes and images as one unified share feed.
  const [selectedImage, setSelectedImage] = useState(null); // Tracks the image currently open in the lightbox.
  const visibleFiles = files // Starts with the complete project share feed.
    .map((file, index) => ({ file, index, timestamp: parseShareDateTime(file.dateLabel) ?? parseShareDateTime(file.dateValue), createdTimestamp: parseShareDateTime(file.dateValue) })) // Captures display time, precise creation time, and source order.
    .filter(({ file }) => Boolean(file.text?.trim()) || file.attachments?.length > 0) // Hides cards with neither note text nor images.
    .sort((left, right) => { // Orders the newest valid share before older shares.
      const leftHasDate = Number.isFinite(left.timestamp); // Identifies shares with a sortable timestamp.
      const rightHasDate = Number.isFinite(right.timestamp); // Identifies shares with a sortable timestamp.
      if (leftHasDate && rightHasDate && left.timestamp !== right.timestamp) return right.timestamp - left.timestamp; // Sorts dated shares newest first.
      if (leftHasDate !== rightHasDate) return leftHasDate ? -1 : 1; // Places undated shares after dated shares.
      if (Number.isFinite(left.createdTimestamp) && Number.isFinite(right.createdTimestamp) && left.createdTimestamp !== right.createdTimestamp) return right.createdTimestamp - left.createdTimestamp; // Breaks same-minute ties by the exact creation timestamp.
      if (Number.isFinite(left.createdTimestamp) !== Number.isFinite(right.createdTimestamp)) return Number.isFinite(left.createdTimestamp) ? -1 : 1; // Places parseable creation dates ahead of text-only dates.
      return right.index - left.index; // Shows later-created entries first when dates are equal or unparseable.
    })
    .map(({ file }) => file); // Returns only the ordered share cards.

  useEffect(() => { // Supports closing the lightbox with the Escape key.
    if (!selectedImage) return undefined; // Adds no listener while the lightbox is closed.
    const handleKeyDown = (event) => { // Handles keyboard dismissal.
      if (event.key === 'Escape') setSelectedImage(null); // Closes the current image preview.
    }; // Ends the keyboard handler.
    window.addEventListener('keydown', handleKeyDown); // Listens for Escape while the image is open.
    return () => window.removeEventListener('keydown', handleKeyDown); // Removes the listener after closing.
  }, [selectedImage]); // Rebinds only when the selected image changes.

  return ( // Starts the Files tab layout.
    <section className="project-files" aria-label="Project files"> {/* Labels the complete Files view. */}
      {visibleFiles.length > 0 ? ( /* Shows cards directly when non-empty shares exist. */
          <ol className="project-files-grid project-files-shares"> {/* Uses a compact three-column share grid. */}
            {visibleFiles.map((file) => ( /* Renders one card for each note share or legacy image. */
              <li className="project-file-share-card" key={file.id}> {/* Adds a unified share card. */}
                    {file.attachments.length > 0 && ( /* Places attached images at the top of each share. */
                      <div className="project-file-share-media"> {/* Groups all images belonging to this share. */}
                        {file.attachments.map((attachment) => ( /* Renders each image paired with the share. */
                          <button className="project-file-share-image" type="button" key={`${file.id}-${attachment.id ?? attachment.index}`} aria-label={`Preview ${attachment.name || file.taskTitle}`} onClick={() => setSelectedImage(attachment)}> {/* Opens this share image in the lightbox. */}
                            <img src={attachment.dataUrl} alt={`${file.taskTitle} attachment${attachment.count > 1 ? ` ${attachment.index + 1}` : ''}`} /> {/* Shows the share image before its note. */}
                            <span className="project-file-image-overlay" aria-hidden="true"><svg viewBox="0 0 24 24"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 4 4M10.8 7.5v6.6M7.5 10.8h6.6"/></svg><span>Böyüt</span></span> {/* Reveals the zoom action on hover and focus. */}
                            {/* Ends the clickable image preview. */}
                          </button>
                        ))} {/* Ends the images attached to this share. */}
                      </div>
                    )} {/* Ends the attached-image condition. */}
                    {file.text && ( /* Renders note text immediately below any share images. */
                      <div className="project-file-share-note"> {/* Styles the share note independently of metadata. */}
                        {!file.attachments.length && <span className="project-file-note-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M5 4.5h14A1.5 1.5 0 0 1 20.5 6v12a1.5 1.5 0 0 1-1.5 1.5H8l-4.5 2V6A1.5 1.5 0 0 1 5 4.5Z"/><path d="M8 9h8M8 13h6"/></svg></span>} {/* Adds a note icon only to text-only shares. */}
                        <p>{file.text}</p> {/* Shows the note in a clean, regular-weight style. */}
                      </div>
                    )} {/* Ends the share-text condition. */}
                    <footer className="project-file-share-meta"> {/* Anchors task, author, and time at the card bottom. */}
                      <span className="project-file-share-task">{file.taskTitle}</span> {/* Identifies the task for this share. */}
                      <span>Added by: {file.authorName}</span> {/* Shows the share author or uploader in English. */}
                      {file.dateLabel && <time dateTime={file.dateValue}>{file.dateLabel}</time>} {/* Shows a formatted timestamp only when available. */}
                    </footer> {/* Ends the share metadata. */}
                    {/* Ends the unified share card. */}
              </li>
            ))} {/* Ends share card rendering. */}
          </ol>
      ) : ( /* Shows an empty state when the project has no shares. */
        <p className="project-files-empty">Hələ qeyd və ya şəkil yoxdur.</p>
      )} {/* Ends the overall file condition. */}
      {selectedImage && ( /* Opens the selected image in a modal lightbox. */
        <div className="project-lightbox-backdrop" onClick={() => setSelectedImage(null)}> {/* Closes the lightbox when the backdrop is clicked. */}
          <div className="project-lightbox" role="dialog" aria-modal="true" aria-label="Şəkil önizləməsi" onClick={(event) => event.stopPropagation()}> {/* Keeps clicks inside the modal from closing it. */}
            <div className="project-lightbox-actions"> {/* Groups the download and close controls. */}
              <a className="project-lightbox-download" href={selectedImage.dataUrl} download={selectedImage.name || 'task-image'}>Yüklə</a> {/* Downloads the full-size image. */}
              <button className="project-lightbox-close" type="button" aria-label="Bağla" onClick={() => setSelectedImage(null)}>×</button> {/* Closes the image preview. */}
            </div> {/* Ends the lightbox controls. */}
            <img className="project-lightbox-image" src={selectedImage.dataUrl} alt={selectedImage.name || 'Tapşırıq şəkli'} /> {/* Displays the full-size image. */}
            <p className="project-lightbox-caption">{selectedImage.name || 'Tapşırıq şəkli'}</p> {/* Labels the image in the lightbox. */}
          </div> {/* Ends the lightbox dialog. */}
        </div>
      )} {/* Ends the selected-image condition. */}
    </section>
  ); // Returns the complete Files tab UI.
} // Ends the Files design component.

export default ProjectFilesDesign; // Exports the Files tab presentation.
