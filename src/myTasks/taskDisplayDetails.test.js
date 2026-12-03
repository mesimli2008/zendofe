import { getTaskDisplayDetails } from './taskDisplayDetails';

test('reads nested assignee and separates the Laravel due date and time', () => {
  expect(getTaskDisplayDetails({
    user: { name: 'Ada Lovelace' },
    priority: 'High',
    due_date: '2026-12-01 19:56:00',
  })).toEqual({
    person: 'Ada Lovelace',
    priority: 'High',
    date: '2026-12-01',
    time: '19:56',
    defaults: {
      people: { name: '', initials: '', color: 'purple' },
      priority: '',
      date: '',
      time: '',
    },
  });
});
