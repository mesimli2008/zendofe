import { isTaskOwner, isTeamLeadUser } from './taskPermissions'; // Tests shared role and ownership policies.

test('recognizes Team Lead roles case-insensitively and ignores task ownership', () => { // Verifies only the normalized role grants delete permission.
  expect(isTeamLeadUser({ role: 'team_lead' })).toBe(true); // Recognizes the API's canonical Team Lead role.
  expect(isTeamLeadUser({ role: 'employee', position: 'Team Lead' })).toBe(false); // Gives an explicit API role precedence over legacy position data.
  expect(isTeamLeadUser({ role: 'team_lead', is_team_lead: false })).toBe(false); // Denies Team Lead access when the explicit flag is false.
  expect(isTeamLeadUser({ is_team_lead: true })).toBe(true); // Recognizes the explicit API Team Lead flag.
  expect(isTeamLeadUser({ position: ' Team Lead ' })).toBe(true); // Trims spaces around the role.
  expect(isTeamLeadUser({ position: 'TEAM LEAD' })).toBe(true); // Ignores role casing.
  expect(isTeamLeadUser({ id: 7, position: 'Employee' })).toBe(false); // Denies ordinary users even when they own tasks.
  expect(isTeamLeadUser(null)).toBe(false); // Denies deletion when no active user exists.
});

test('matches task ownership by numeric id or normalized assignee name', () => { // Verifies both supported task-owner identities.
  expect(isTaskOwner({ user_id: '7' }, { id: 7 })).toBe(true); // Matches ids with different JSON types.
  expect(isTaskOwner({ user: { id: '7' } }, { id: 7 })).toBe(true); // Matches nested string ids to numeric current-user ids.
  expect(isTaskOwner({ assignee: ' Ada Lovelace ' }, { name: 'ada lovelace' })).toBe(true); // Matches normalized legacy assignee names.
  expect(isTaskOwner({ user_id: null }, { id: null })).toBe(false); // Does not treat missing ids as an ownership match.
  expect(isTaskOwner({ user_id: 8, user: { name: 'Grace Hopper' } }, { id: 7, name: 'Ada Lovelace' })).toBe(false); // Rejects unrelated assignees.
});
