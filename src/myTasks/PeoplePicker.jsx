import { useState } from 'react';

function PeoplePicker({
  id,
  value = '',
  onChange,
  people = [],
  label = 'People',
  readOnly = false,
  disabled = false, // Allows task permissions to visually lock the assignee field.
  required = false, // Allows creation forms to require an assignee.
  error = false, // Marks an invalid assignee selection.
  errorMessage = '', // Supplies the assignee validation warning.
}) {
  const [isOpen, setIsOpen] = useState(false);
  const normalizedValue = value.trim().toLowerCase();
  const filteredPeople = people.filter((person) => (
    person.toLowerCase().includes(normalizedValue)
  ));

  return (
    <>
      <label htmlFor={id}>{label}</label>
      <div className="people-picker">
        <input
          id={id}
          type="text"
          role="combobox"
          value={value}
          readOnly={readOnly}
          disabled={disabled} // Applies the native disabled appearance when access is denied.
          required={required} // Marks the assignee input as required when requested.
          aria-invalid={Boolean(error)} // Exposes the assignee validation state.
          aria-describedby={error ? `${id}-error` : undefined} // Associates an error message with the input.
          style={error ? { border: '1.5px solid #ef4444' } : undefined} // Highlights an invalid assignee in red.
          aria-autocomplete="list"
          aria-expanded={isOpen}
          aria-controls={`${id}-options`}
          onFocus={() => {
            if (!readOnly && !disabled) setIsOpen(true); // Opens options only when the picker is editable.
          }}
          onBlur={() => setIsOpen(false)}
          onChange={(event) => {
            onChange(event.target.value);
            setIsOpen(true);
          }}
          autoComplete="off"
        />
        {isOpen && (
          <ul
            className="people-picker-options"
            id={`${id}-options`}
            role="listbox"
            aria-label="Existing people"
          >
            {filteredPeople.map((person) => (
              <li key={person} role="option" aria-selected={value === person}>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => {
                    onChange(person);
                    setIsOpen(false);
                  }}
                >
                  {person}
                </button>
              </li>
            ))}
            {filteredPeople.length === 0 && (
              <li className="people-picker-empty">No matching people</li>
            )}
          </ul>
        )}
      </div>
      {error && ( // Shows an assignee warning directly below its input.
        <p className="new-task-modal-error" id={`${id}-error`} role="alert">
          {errorMessage} {/* Displays the supplied required-field message. */}
        </p>
      )}
    </>
  );
}

export default PeoplePicker;
