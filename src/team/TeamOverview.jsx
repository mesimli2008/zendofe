import { useEffect, useMemo, useRef, useState } from 'react';
import { getUsers } from '../api'; // Loads the filtered team member list from Laravel.
import ProfileAvatar from '../dahsboard/ProfileAvatar';
import Header from '../components/Header'; // Shares the team page heading and header actions.
import '../components/pagination.css';
import { getTaskDisplayDetails } from '../myTasks/taskDisplayDetails';
import { isTaskOwner, isTeamLeadUser } from '../myTasks/taskPermissions';
import './teamOverview.css';

const ITEMS_PER_PAGE = 15;

function getMemberName(member) {
  return String(member?.name || member?.full_name || [
    member?.firstName || member?.first_name,
    member?.lastName || member?.last_name,
  ].filter(Boolean).join(' ')).trim();
}

function normalizeName(name) {
  return String(name || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function normalizeServerMember(member) { // Adapts Laravel user fields to the member-card shape.
  const [firstName = '', ...lastNameParts] = String(member.name || member.full_name || '').trim().split(/\s+/); // Splits a full name when separate fields are absent.
  return { // Preserves API data while normalizing fields used by the UI.
    ...member, // Keeps id, position, and other backend fields.
    firstName: member.first_name || member.firstName || firstName, // Supports both snake_case and UI first-name fields.
    lastName: member.last_name || member.lastName || lastNameParts.join(' '), // Supports both snake_case and UI last-name fields.
    profileImage: member.profileImage || member.profile_image || '', // Normalizes the optional profile image field.
  };
}

function getOwnMember(currentUser, members) {
  const name = getMemberName(currentUser);
  if (!name) return null;
  const normalizedUserName = normalizeName(name);
  const matchingMember = members.find((member) => (
    (member.id != null && currentUser.id != null && String(member.id) === String(currentUser.id))
    || normalizeName(getMemberName(member)) === normalizedUserName
  ));
  const [firstName = '', ...lastNameParts] = name.split(/\s+/);

  return normalizeServerMember({
    ...matchingMember,
    ...currentUser,
    id: currentUser.id ?? matchingMember?.id,
    name,
    firstName: currentUser.first_name || currentUser.firstName || matchingMember?.firstName || firstName,
    lastName: currentUser.last_name || currentUser.lastName || matchingMember?.lastName || lastNameParts.join(' '),
    position: currentUser.position || matchingMember?.position || '',
    email: currentUser.email || matchingMember?.email || '',
    profileImage: currentUser.profileImage || currentUser.profile_image || matchingMember?.profileImage || matchingMember?.profile_image || '',
  });
}

export default function TeamOverview({
  members = [],
  tasks = [],
  currentUser,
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
  const [currentPage, setCurrentPage] = useState(1);
  const requestId = useRef(0); // Prevents stale member responses from replacing newer results.
  const isTeamLead = isTeamLeadUser(currentUser);
  const isPersonalView = Boolean(currentUser) && !isTeamLead;
  const ownMember = useMemo(
    () => (currentUser ? getOwnMember(currentUser, members) : null),
    [currentUser, members]
  );
  const sourceMembers = useMemo(() => {
    if (isPersonalView) return ownMember ? [ownMember] : [];
    if (!isTeamLead || !ownMember) return members;

    const otherMembers = members.filter((member) => (
      !(ownMember.id != null && member.id != null && String(member.id) === String(ownMember.id))
      && normalizeName(getMemberName(member)) !== normalizeName(getMemberName(ownMember))
    ));
    return [ownMember, ...otherMembers];
  }, [isPersonalView, isTeamLead, members, ownMember]);
  const visibleTasks = isPersonalView
    ? tasks.filter((task) => isTaskOwner(task, currentUser))
    : tasks;
  const positions = useMemo(() => {
    const positionCounts = new Map();
    sourceMembers.forEach((member) => {
      const position = String(member.position || '').trim();
      if (position) {
        positionCounts.set(position, (positionCounts.get(position) || 0) + 1);
      }
    });

    return Array.from(positionCounts, ([position, count]) => ({ position, count }))
      .sort((first, second) => first.position.localeCompare(second.position));
  }, [sourceMembers]);
  const normalizedPositionSearch = positionSearch.trim().toLowerCase();
  const normalizedMemberSearch = searchTerm.trim().toLowerCase(); // Supports the member-specific empty-state message.
  const matchingPositions = positions.filter(({ position }) => (
    position.toLowerCase().includes(normalizedPositionSearch)
  ));
  const filteredMembers = useMemo(() => {
    if (isPersonalView) return sourceMembers;
    const results = serverMembers ?? sourceMembers;
    if (!isTeamLead || !ownMember) return results;

    const matchesSearch = !searchTerm || normalizeName(getMemberName(ownMember)).includes(normalizeName(searchTerm));
    const matchesPosition = !selectedPosition || ownMember.position === selectedPosition;
    if (!matchesSearch || !matchesPosition) return results;

    const otherMembers = results.filter((member) => (
      !(ownMember.id != null && member.id != null && String(member.id) === String(ownMember.id))
      && normalizeName(getMemberName(member)) !== normalizeName(getMemberName(ownMember))
    ));
    return [ownMember, ...otherMembers];
  }, [isPersonalView, isTeamLead, ownMember, searchTerm, selectedPosition, serverMembers, sourceMembers]);
  const totalPages = Math.ceil(filteredMembers.length / ITEMS_PER_PAGE);
  const activePage = Math.min(currentPage, Math.max(totalPages, 1));
  const visibleMembers = filteredMembers.slice((activePage - 1) * ITEMS_PER_PAGE, activePage * ITEMS_PER_PAGE);

  useEffect(() => {
    setCurrentPage((page) => Math.min(page, Math.max(Math.ceil(filteredMembers.length / ITEMS_PER_PAGE), 1)));
  }, [filteredMembers.length]);

  async function loadMembers(search, position) { // Requests team members using the active search and position.
    if (isPersonalView) {
      const matchesSearch = !search || normalizeName(getMemberName(ownMember)).includes(normalizeName(search));
      const matchesPosition = !position || ownMember?.position === position;
      setServerMembers(ownMember && matchesSearch && matchesPosition ? [ownMember] : []);
      setFilterError('');
      return;
    }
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
    setCurrentPage(1);
    setSelectedPosition(position);
    setPositionSearch(position);
    setIsFilterOpen(false);
    loadMembers(searchTerm, position); // Requests members with the selected position.
  }

  function clearFilters() {
    setCurrentPage(1);
    setSelectedPosition('');
    setPositionSearch('');
    setSearchTerm('');
    loadMembers('', ''); // Reloads all members after clearing both filters.
  }

  function handleMemberSearchChange(value) { // Sends each member search input value to the backend.
    setCurrentPage(1);
    setSearchTerm(value);
    loadMembers(value, selectedPosition); // Keeps the selected position active during member search.
  }

  function getEmptyMessage() {
    if (isPersonalView) return 'Your profile could not be found.';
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
        title={isPersonalView ? 'My Profile' : 'Team' /* Personalizes the employee view without changing the lead page. */}
        subtitle={isPersonalView ? 'Your profile and task activity.' : 'Browse your team members and their work.' /* Keeps the Team Lead description unchanged. */}
        titleId={'team-overview-title' /* Keeps the section's accessible heading reference. */}
        actions={(
          <div className="team-overview-header-actions">
            {canAddMember && (!currentUser || isTeamLead) && (
              <button className="team-overview-add" type="button" onClick={onAddMember}>
                <span aria-hidden="true">+</span>
                Add Member
              </button>
            )}
          </div>
        )}
      />
      {(filterError || error) && <p className="team-profile-error" role="alert">{filterError || error}</p>} {/* Displays API filtering errors before general page errors. */}

      {!isPersonalView && <div className="team-overview-toolbar">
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
      </div>}

      {filteredMembers.length > 0 ? (
        <div className={`team-overview-members team-overview-${viewMode}`}>
          {visibleMembers.map((member) => {
            const name = getMemberName(member);
            const normalizedName = normalizeName(name);
            const taskCount = isPersonalView
              ? visibleTasks.length
              : visibleTasks.filter((task) => (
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
                {isPersonalView && member.email && (
                  <span className="team-overview-email" title={member.email}>{member.email}</span>
                )}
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
      {!isPersonalView && totalPages > 0 && (
        <nav className="pagination" aria-label="members pagination" style={{ justifyContent: 'flex-end' }}>
          <div className="pagination-controls">
            <button
              type="button"
              aria-label="Previous page"
              disabled={activePage === 1}
              onClick={() => setCurrentPage(activePage - 1)}
            >
              &lt;
            </button>
            <div className="pagination-pages">
              {Array.from({ length: totalPages }, (_, index) => index + 1).map((page) => (
                <button
                  type="button"
                  key={page}
                  aria-label={`Page ${page}`}
                  aria-current={activePage === page ? 'page' : undefined}
                  className={activePage === page ? 'active' : ''}
                  onClick={() => setCurrentPage(page)}
                >
                  {page}
                </button>
              ))}
            </div>
            <button
              type="button"
              aria-label="Next page"
              disabled={activePage === totalPages}
              onClick={() => setCurrentPage(activePage + 1)}
            >
              &gt;
            </button>
          </div>
        </nav>
      )}
    </section>
  );
}
