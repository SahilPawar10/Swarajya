import React, { useCallback, useEffect, useRef, useState } from 'react';
import dayjs from 'dayjs';
import { Alert, Button, CircularProgress, IconButton, TextField } from '@mui/material';
import ChevronLeftRoundedIcon from '@mui/icons-material/ChevronLeftRounded';
import ChevronRightRoundedIcon from '@mui/icons-material/ChevronRightRounded';
import RefreshRoundedIcon from '@mui/icons-material/RefreshRounded';
import Axios from '../../api/axiosInterCepter';
import './plannerReport.css';

const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata';
const statusLabels = { done: 'Done', partial: 'Partially done', pending: 'Awaiting review', not_done: 'Not done' };
const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const toneOf = (day) => {
  if (day.future) return 'future';
  if (!day.total) return 'empty';
  if (day.done === day.total) return 'complete';
  if (day.done) return 'progress';
  if (day.partial) return 'partial';
  return 'unfinished';
};

export default function PlannerReport() {
  const [mode, setMode] = useState('month');
  const [anchor, setAnchor] = useState(() => dayjs().format('YYYY-MM-DD'));
  const base = dayjs(anchor);
  const monday = base.subtract((base.day() + 6) % 7, 'day');
  const start = (mode === 'month' ? base.startOf('month') : monday).format('YYYY-MM-DD');
  const end = (mode === 'month' ? base.endOf('month') : monday.add(6, 'day')).format('YYYY-MM-DD');
  const [data, setData] = useState(null);
  const [selectedDate, setSelectedDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const load = useCallback(async () => {
    const request = ++sequence.current;
    setLoading(true);
    setError('');
    try {
      const response = await Axios.get('/daily-planner/report', { params: { start, end, timezone } });
      if (request !== sequence.current) return;
      const report = response.data;
      setData(report);
      setSelectedDate((previous) => {
        if (previous >= start && previous <= end) return previous;
        if (report.today >= start && report.today <= end) return report.today;
        return [...report.days].reverse().find((day) => !day.future && day.total)?.date || start;
      });
    } catch (err) {
      if (request === sequence.current)
        setError(err.response?.data?.message || 'Unable to load your report. Please try again.');
    } finally {
      if (request === sequence.current) setLoading(false);
    }
  }, [start, end]);
  useEffect(() => {
    load();
    return () => {
      sequence.current += 1;
    };
  }, [load]);
  const navigate = (direction) =>
    setAnchor(base.add(direction * (mode === 'month' ? 1 : 7), mode === 'month' ? 'month' : 'day').format('YYYY-MM-DD'));
  const current = data?.start === start && data?.end === end ? data : null;
  const selected = current?.days.find((day) => day.date === selectedDate);
  const offset = mode === 'month' ? (dayjs(start).day() + 6) % 7 : 0;
  const summary = current?.summary;

  return (
    <section className="planner-report" aria-label="Task progress report">
      <header className="pr-header">
        <div>
          <span className="pr-eyebrow">Your efforts, over time</span>
          <h2>Progress report</h2>
          <p>See what you finished and where to pick up next.</p>
        </div>
        <div className="pr-mode" role="group" aria-label="Report period">
          {['week', 'month'].map((value) => (
            <button type="button" key={value} aria-pressed={mode === value} onClick={() => setMode(value)}>
              {value === 'week' ? 'Weekly' : 'Monthly'}
            </button>
          ))}
        </div>
      </header>
      <div className="pr-toolbar">
        <div className="pr-period-nav">
          <IconButton aria-label={`Previous ${mode}`} onClick={() => navigate(-1)}>
            <ChevronLeftRoundedIcon />
          </IconButton>
          <h3>
            {mode === 'month'
              ? base.format('MMMM YYYY')
              : `${dayjs(start).format('D MMM')} – ${dayjs(end).format('D MMM YYYY')}`}
          </h3>
          <IconButton aria-label={`Next ${mode}`} onClick={() => navigate(1)}>
            <ChevronRightRoundedIcon />
          </IconButton>
        </div>
        <div className="pr-period-tools">
          <TextField
            size="small"
            type={mode === 'month' ? 'month' : 'date'}
            label={mode === 'month' ? 'Choose month' : 'Week containing'}
            value={mode === 'month' ? anchor.slice(0, 7) : anchor}
            inputProps={{
              min: mode === 'month' ? '2000-01' : '2000-01-01',
              max: mode === 'month' ? '2099-12' : '2099-12-31',
            }}
            InputLabelProps={{ shrink: true }}
            onChange={(event) => {
              const value = event.target.value;
              if (value) setAnchor(mode === 'month' ? `${value}-01` : value);
            }}
          />
          <Button onClick={() => setAnchor(dayjs().format('YYYY-MM-DD'))}>This {mode}</Button>
          <IconButton aria-label="Refresh report" onClick={load} disabled={loading}>
            <RefreshRoundedIcon />
          </IconButton>
        </div>
      </div>
      {error && (
        <Alert severity="error" action={<Button onClick={load}>Retry</Button>}>
          {error}
        </Alert>
      )}
      {loading || (!current && !error) ? (
        <div className="pr-loading" role="status">
          <CircularProgress size={26} />
          <p>Gathering your progress…</p>
        </div>
      ) : (
        !error &&
        current && (
          <>
            <div className="pr-stats">
              {[
                { label: 'Tasks in period', value: summary.total, hint: 'Each task counted once', tone: 'neutral' },
                {
                  label: 'Tasks completed',
                  value: summary.done,
                  hint: `${summary.perfectDays} fully completed days`,
                  tone: 'green',
                },
                {
                  label: 'Still pending',
                  value: summary.pending,
                  hint: `${summary.partial} more partially done`,
                  tone: 'amber',
                },
                {
                  label: 'Completion rate',
                  value: `${summary.rate}%`,
                  hint: `${summary.activeDays} days with planned work`,
                  tone: 'blue',
                },
              ].map((stat) => (
                <article className={`pr-stat pr-stat-${stat.tone}`} key={stat.label}>
                  <span>{stat.label}</span>
                  <strong>{stat.value}</strong>
                  <small>{stat.hint}</small>
                </article>
              ))}
            </div>
            <div className="pr-calendar-panel">
              <div className="pr-calendar-heading">
                <h3>{mode === 'month' ? 'Your month at a glance' : 'Your week at a glance'}</h3>
                <span>Choose a day to explore</span>
              </div>
              <div className="pr-legend">
                {[
                  { tone: 'complete', label: 'All done' },
                  { tone: 'progress', label: 'Some done' },
                  { tone: 'partial', label: 'Partial progress' },
                  { tone: 'unfinished', label: 'None done' },
                  { tone: 'empty', label: 'No tasks' },
                  { tone: 'future', label: 'Future' },
                ].map((item) => (
                  <span key={item.tone}>
                    <i className={`pr-tone-${item.tone}`} />
                    {item.label}
                  </span>
                ))}
              </div>
              <div
                className="pr-calendar"
                role="group"
                aria-label={`${mode === 'month' ? base.format('MMMM YYYY') : 'Weekly'} completion calendar`}
              >
                {weekdays.map((day) => (
                  <span className="pr-weekday" key={day}>
                    {day}
                  </span>
                ))}
                {Array.from({ length: offset }, (_, index) => (
                  <span className="pr-spacer" aria-hidden="true" key={`blank-${index}`} />
                ))}
                {current.days.map((day) => (
                  <button
                    type="button"
                    key={day.date}
                    className={`pr-day pr-tone-${toneOf(day)} ${day.date === current.today ? 'pr-today' : ''}`}
                    aria-label={`${dayjs(day.date).format('D MMMM YYYY')}: ${
                      day.future
                        ? `${day.total} planned tasks, future day`
                        : `${day.done} of ${day.total} done, ${day.partial} partial, ${day.pending} pending`
                    }`}
                    aria-pressed={selectedDate === day.date}
                    onClick={() => setSelectedDate(day.date)}
                  >
                    <span className="pr-day-number">
                      {dayjs(day.date).date()}
                      {day.date === current.today && <small>Today</small>}
                    </span>
                    <strong>
                      {day.future
                        ? day.total
                          ? `${day.total} planned`
                          : '—'
                        : day.total
                        ? `${day.done}/${day.total}`
                        : '—'}
                    </strong>
                    <span className="pr-day-caption">
                      {day.future
                        ? 'Upcoming'
                        : !day.total
                        ? 'No tasks'
                        : day.done === day.total
                        ? 'All done'
                        : day.partial
                        ? `${day.partial} partial`
                        : `${day.pending} pending`}
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div className="pr-detail-columns">
              <section className="pr-day-detail" aria-label="Selected day tasks">
                <div className="pr-section-heading">
                  <h3>{dayjs(selectedDate).format('dddd, D MMM')}</h3>
                  <span>{selected?.total || 0} tasks</span>
                </div>
                {!!selected?.total && (
                  <p className="pr-day-summary">
                    {selected.done} done · {selected.partial} partial · {selected.pending} pending
                  </p>
                )}
                {selected?.tasks.length ? (
                  selected.tasks.map((task) => (
                    <article className="pr-task-row" key={task.id}>
                      <div>
                        <h4>{task.title}</h4>
                        <span className={`pr-task-status pr-status-${task.status}`}>{statusLabels[task.status]}</span>
                        {task.carried && <span className="pr-carried">Carried forward</span>}
                        {task.target > 1 && (
                          <small>
                            {task.completed} / {task.target} completed
                          </small>
                        )}
                        {task.remark && (
                          <details>
                            <summary>Review remark</summary>
                            <p>{task.remark}</p>
                          </details>
                        )}
                      </div>
                    </article>
                  ))
                ) : (
                  <p className="pr-empty">No tasks planned for this day.</p>
                )}
              </section>
              <section className="pr-achievements" aria-label="Period achievements">
                <div className="pr-section-heading">
                  <h3>What you achieved</h3>
                  <span>{current.achievements.length} finished</span>
                </div>
                <div className="pr-achievement-list">
                  {current.achievements.length ? (
                    current.achievements.map((task) => (
                      <article className="pr-achievement" key={task.id}>
                        <span aria-hidden="true">✓</span>
                        <div>
                          <h4>{task.title}</h4>
                          <small>Completed in the {dayjs(task.date).format('D MMM')} plan</small>
                        </div>
                      </article>
                    ))
                  ) : (
                    <p className="pr-empty">Completed tasks will appear here. Every finished step counts.</p>
                  )}
                </div>
              </section>
            </div>
            <p className="pr-count-note">
              Daily colors show saved results for that planned day. Period totals use each task’s latest result within the
              selected period, through today. Pending includes not done and awaiting review; partial work is shown
              separately. Future plans are excluded from totals.
            </p>
          </>
        )
      )}
    </section>
  );
}
