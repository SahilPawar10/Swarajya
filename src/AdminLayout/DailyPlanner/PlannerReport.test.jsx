import React from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import '@testing-library/jest-dom';
import dayjs from 'dayjs';
import PlannerReport from './PlannerReport';
import Axios from '../../api/axiosInterCepter';

jest.mock('../../api/axiosInterCepter', () => ({ get: jest.fn() }));
const today = dayjs().format('YYYY-MM-DD');
const completed = {
  id: 'one',
  title: 'SQL joins with notes',
  date: today,
  status: 'done',
  completed: 1,
  target: 1,
  remark: 'Wrote examples',
  carried: false,
};
const pending = {
  id: 'two',
  title: 'Apply to jobs',
  date: today,
  status: 'pending',
  completed: 0,
  target: 5,
  remark: '',
  carried: true,
};
beforeEach(() => {
  jest.resetAllMocks();
  Axios.get.mockImplementation((url, { params }) =>
    Promise.resolve({
      data: {
        start: params.start,
        end: params.end,
        today,
        days: [{ date: today, tasks: [completed, pending], total: 2, done: 1, partial: 0, pending: 1, future: false }],
        summary: { total: 2, done: 1, partial: 0, pending: 1, perfectDays: 0, rate: 50, activeDays: 1 },
        achievements: [completed],
      },
    })
  );
});

test('opens the monthly calendar with counts, accessible day labels, and saved remarks', async () => {
  render(<PlannerReport />);
  expect(
    await screen.findByRole('button', { name: `${dayjs(today).format('D MMMM YYYY')}: 1 of 2 done, 0 partial, 1 pending` })
  ).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByText('50%')).toBeInTheDocument();
  expect(within(screen.getByLabelText('Selected day tasks')).getByText('SQL joins with notes')).toBeInTheDocument();
  expect(within(screen.getByLabelText('Period achievements')).getByText('SQL joins with notes')).toBeInTheDocument();
  expect(screen.getByText('Wrote examples').closest('details')).not.toHaveAttribute('open');
  expect(Axios.get).toHaveBeenCalledWith('/daily-planner/report', {
    params: expect.objectContaining({
      start: dayjs().startOf('month').format('YYYY-MM-DD'),
      end: dayjs().endOf('month').format('YYYY-MM-DD'),
    }),
  });
});

test('weekly mode loads Monday through Sunday including cross-month weeks', async () => {
  render(<PlannerReport />);
  await screen.findByText('50%');
  fireEvent.click(screen.getByRole('button', { name: 'Weekly' }));
  const monday = dayjs().subtract((dayjs().day() + 6) % 7, 'day');
  await waitFor(() =>
    expect(Axios.get).toHaveBeenLastCalledWith('/daily-planner/report', {
      params: expect.objectContaining({
        start: monday.format('YYYY-MM-DD'),
        end: monday.add(6, 'day').format('YYYY-MM-DD'),
      }),
    })
  );
});

test('month navigation requests the previous month and never passes an owner selector', async () => {
  render(<PlannerReport />);
  await screen.findByText('50%');
  fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
  const previous = dayjs().subtract(1, 'month');
  await waitFor(() =>
    expect(Axios.get).toHaveBeenLastCalledWith('/daily-planner/report', {
      params: expect.objectContaining({
        start: previous.startOf('month').format('YYYY-MM-DD'),
        end: previous.endOf('month').format('YYYY-MM-DD'),
      }),
    })
  );
  expect(Axios.get.mock.calls.at(-1)[1].params).not.toHaveProperty('owner');
});

test('failed reports show a retry control', async () => {
  Axios.get.mockRejectedValueOnce(new Error('Offline'));
  render(<PlannerReport />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Unable to load your report');
  fireEvent.click(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByText('50%')).toBeInTheDocument();
});
