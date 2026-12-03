import { useEffect, useMemo, useRef, useState } from 'react';
import { getUsers } from '../api'; // Loads the filtered team member list from Laravel.
import ProfileAvatar from '../dahsboard/ProfileAvatar';
import Header from '../components/Header'; // Shares the team page heading and header actions.
import { getTaskDisplayDetails } from '../myTasks/taskDisplayDetails';
import './teamOverview.css';

function getMemberName(member) {
  return [member.firstName, member.lastName].filter(Boolean).join(' ').trim();
}

function normalizeName(name) {
  return String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeServerMember(member) { // Adapts Laravel user fields to the member-card shape.
  const [firstName = '', ...lastNameParts] = String(member.name || '').trim().split(/\s+/); // Splits a full name when separate fields are absent.
  return { // Preserves API data while normalizing fields used by the UI.
    ...member, // Keeps id, position, and other backend fields.
    firstName: member.first_name || member.firstName || firstName, // Supports both snake_case and UI first-name fields.
    lastName: member.last_name || member.lastName || lastNameParts.join(' '), // Supports both snake_case and UI last-name fields.
    profileImage: member.profileImage || member.profile_image || '', // Normalizes the optional profile image field.
  };
}

export default function TeamOverview({
  members = [],
  tasks = [],
  error,
  canAddMember = false,
  onAddMember,
  onSelectMember,
}) {
  const [selectedPosition, setSelectedPosition] = useState('');
  const [positionSearch, setPositionSearch] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [viewMode, setViewMode] = useState('grid');
  const [isFilterOpen, setIsFilterOpen] = useState(false);
  const positionSearchInputRef = useRef(null);
  const [serverMembers, setServerMembers] = useState(null); // Holds the member list returned by the current API query.
  const [filterError, setFilterError] = useState(''); // Shows errors from server-side member filtering.
  const requestId = useRef(0); // Prevents stale member responses from replacing newer results.
  const positions = useMemo(() => {
    const positionCounts = new Map();
    members.forEach((member) => {
      const position = String(member.position || '').trim();
      if (position) {
        positionCounts.set(position, (positionCounts.get(position) || 0) + 1);
      }
    });

    return Array.from(positionCounts, ([position, count]) => ({ position, count }))
      .sort((first, second) => first.position.localeCompare(second.position));
  }, [members]);
  const normalizedPositionSearch = positionSearch.trim().toLowerCase();
  const normalizedMemberSearch = searchTerm.trim().toLowerCase(); // Supports the member-specific empty-state message.
  const matchingPositions = positions.filter(({ position }) => (
    position.toLowerCase().includes(normalizedPositionSearch)
  ));
  const filteredMembers = serverMembers ?? members; // Renders the backend list without filtering it again in the browser.

  async function loadMembers(search, position) { // Requests team members using the active search and position.
    const currentRequestId = requestId.current + 1; // Creates a unique id for this query.
    requestId.current = currentRequestId; // Marks this query as the newest request.
    try { // Captures endpoint failures for the page alert.
      const results = await getUsers({ search, position }); // Loads the matching members from Laravel.
      if (currentRequestId !== requestId.current) return; // Ignores a stale response after another query starts.
      setServerMembers(results.map(normalizeServerMember)); // Uses normalized backend members as the visible list.
      setFilterError(''); // Clears a prior filtering error after success.
    } catch (requestError) { // Keeps existing results and reports the failed request.
      if (currentRequestId === requestId.current) setFilterError(requestError.message || 'Komanda üzvlərini yükləmək mümkün olmadı.'); // Shows the latest request failure.
    }
  }

  useEffect(() => {
    if (isFilterOpen) positionSearchInputRef.current?.focus();
  }, [isFilterOpen]);

  useEffect(() => {
    if (selectedPosition && !positions.some(({ position }) => position === selectedPosition)) {
      setSelectedPosition('');
      setPositionSearch('');
    }
  }, [positions, selectedPosition]);

  function handlePositionSearchChange(event) {
    setPositionSearch(event.target.value);
    setSelectedPosition('');
  }

  function selectPosition(position) {
    setSelectedPosition(position);
    setPositionSearch(position);
    setIsFilterOpen(false);
    loadMembers(searchTerm, position); // Requests members with the selected position.
  }

  function clearFilters() {
    setSelectedPosition('');
    setPositionSearch('');
    setSearchTerm('');
    loadMembers('', ''); // Reloads all members after clearing both filters.
  }

  function handleMemberSearchChange(value) { // Sends each member search input value to the backend.
    setSearchTerm(value);
    loadMembers(value, selectedPosition); // Keeps the selected position active during member search.
  }

  function getEmptyMessage() {
    if (normalizedMemberSearch) return `No members match "${searchTerm.trim()}".`;
    if (selectedPosition) return `No members with the ${selectedPosition} position.`;
    if (normalizedPositionSearch) {
      return `No members match the position "${positionSearch.trim()}".`;
    }
    return 'No team members yet.';
  }

  return (
    <section className="team-overview" aria-labelledby="team-overview-title">
      <Header
        className={'team-overview-header' /* Retains the existing Team overview layout. */}
        title={'Team' /* Supplies the existing page title. */}
        subtitle={'Browse your team members and their work.' /* Preserves the description. */}
        titleId={'team-overview-title' /* Keeps the section's accessible heading reference. */}
        actions={(
          <div className="team-overview-header-actions">
            {canAddMember && (
              <button className="team-overview-add" type="button" onClick={onAddMember}>
                <span aria-hidden="true">+</span>
                Add Member
              </button>
            )}
          </div>
        )}
      />
      {(filterError || error) && <p className="team-profile-error" role="alert">{filterError || error}</p>} {/* Displays API filtering errors before general page errors. */}

      <div className="team-overview-toolbar">
        <div className="team-overview-toolbar-actions">
          <div className="team-overview-filter-wrap">
            <button
              className={`team-overview-filter-button${isFilterOpen ? ' active' : ''}`}
              type="button"
              aria-expanded={isFilterOpen}
              aria-controls="team-position-filter"
              onClick={() => setIsFilterOpen((isOpen) => !isOpen)}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 6h16M7 12h10m-7 6h4" />
                <circle cx="8" cy="6" r="1.5" />
                <circle cx="15" cy="12" r="1.5" />
                <circle cx="11" cy="18" r="1.5" />
              </svg>
              Filter
              {selectedPosition && <span className="team-overview-filter-count">1</span>}
            </button>
            {isFilterOpen && (
              <div
                className="team-overview-filter-panel"
                id="team-position-filter"
                role="dialog"
                aria-label="Filter by position"
              >
                <label className="team-overview-position-search">
                  <svg viewBox="0 0 24 24" aria-hidden="true">
                    <circle cx="10.8" cy="10.8" r="6.3" />
                    <path d="m15.5 15.5 4.2 4.2" />
                  </svg>
                  <input
                    ref={positionSearchInputRef}
                    type="search"
                    aria-label="Type position name"
                    placeholder="Type position name..."
                    value={positionSearch}
                    onChange={handlePositionSearchChange}
                  />
                </label>
                <div className="team-overview-position-options">
                  {matchingPositions.map(({ position, count }) => (
                    <button
                      className={`team-overview-position-option${selectedPosition === position ? ' selected' : ''}`}
                      key={position}
                      type="button"
                      aria-label={`${position}, ${count} ${count === 1 ? 'member' : 'members'}`}
                      aria-pressed={selectedPosition === position}
                      onClick={() => selectPosition(position)}
                    >
                      <span>{position}</span>
                      <span className="team-overview-position-count">{count}</span>
                    </button>
                  ))}
                  {matchingPositions.length === 0 && (
                    <p className="team-overview-no-positions" role="status">
                      No positions found.
                    </p>
                  )}
                </div>
                <button
                  className="team-overview-clear-filter"
                  type="button"
                  onClick={clearFilters}
                >
                  Clear
                </button>
              </div>
            )}
          </div>
          <div className="team-overview-view-toggle" role="group" aria-label="Member view">
            <button
              className={viewMode === 'grid' ? 'active' : ''}
              type="button"
              aria-label="Grid view"
              aria-pressed={viewMode === 'grid'}
              onClick={() => setViewMode('grid')}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <rect x="4" y="4" width="6" height="6" rx="1" />
                <rect x="14" y="4" width="6" height="6" rx="1" />
                <rect x="4" y="14" width="6" height="6" rx="1" />
                <rect x="14" y="14" width="6" height="6" rx="1" />
              </svg>
            </button>
            <button
              className={viewMode === 'list' ? 'active' : ''}
              type="button"
              aria-label="List view"
              aria-pressed={viewMode === 'list'}
              onClick={() => setViewMode('list')}
            >
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9 6h11M9 12h11M9 18h11" />
                <circle cx="4.5" cy="6" r="1" />
                <circle cx="4.5" cy="12" r="1" />
                <circle cx="4.5" cy="18" r="1" />
              </svg>
            </button>
          </div>
        </div>
        <label className="team-overview-search">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <circle cx="10.8" cy="10.8" r="6.3" />
            <path d="m15.5 15.5 4.2 4.2" />
          </svg>
          <input
            type="search"
            aria-label="Search members"
            placeholder="Search member..."
            value={searchTerm}
            onChange={(event) => handleMemberSearchChange(event.target.value) /* Fetches results instead of filtering members in component state. */}
          />
        </label>
      </div>

      {filteredMembers.length > 0 ? (
        <div className={`team-overview-members team-overview-${viewMode}`}>
          {filteredMembers.map((member) => {
            const name = getMemberName(member);
            const normalizedName = normalizeName(name);
            const taskCount = tasks.filter((task) => (
              normalizeName(getTaskDisplayDetails(task).person) === normalizedName
            )).length;

            return (
              <button
                className={`team-overview-member${viewMode === 'grid' ? ' team-overview-card' : ' team-overview-row'}`}
                key={normalizedName}
                type="button"
                aria-label={`${name}, ${member.position || 'Team member'}, ${taskCount} tasks`}
                onClick={() => onSelectMember(name)}
              >
                <span className="team-overview-member-primary">
                  <ProfileAvatar
                    className="team-overview-avatar"
                    imageSrc={member.profileImage}
                    name={name}
                  />
                  <span className="team-overview-member-name" title={name}>{name}</span>
                </span>
                <span className="team-overview-position" title={member.position || 'Team member'}>
                  {member.position || 'Team member'}
                </span>
                <span className="team-overview-member-summary">
                  <span className="team-overview-task-count">
                    {taskCount} {taskCount === 1 ? 'task' : 'tasks'}
                  </span>
                  {viewMode === 'list' && (
                    <svg className="team-overview-chevron" viewBox="0 0 24 24" aria-hidden="true">
                      <path d="m9 18 6-6-6-6" />
                    </svg>
                  )}
                </span>
              </button>
            );
          })}
        </div>
      ) : (
        <p className="team-overview-empty" role="status">
          {getEmptyMessage()}
        </p>
      )}
    </section>
  );
}
