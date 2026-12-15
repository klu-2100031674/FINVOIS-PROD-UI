// Master Data search: debounce, stale-response protection, tab switching,
// "Apply filters" and pagination (DPR Data improvements).
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../../components/layouts', () => ({
  AdminLayout: ({ children }) => <div>{children}</div>,
}));
vi.mock('../../api/apiClient', () => ({ default: { get: vi.fn() } }));
vi.mock('../../api/adminExecutiveReportsAPI', () => ({
  default: {
    listMasterData: vi.fn(),
    downloadMasterDataExcel: vi.fn(),
    getReportHelpMasterDetail: vi.fn(),
    exportSchemeRecords: vi.fn(),
  },
}));

import adminExecutiveReportsAPI from '../../api/adminExecutiveReportsAPI';
import AdminMasterDataPage from './AdminMasterDataPage';

const DEBOUNCE_MS = 350;
const listMock = adminExecutiveReportsAPI.listMasterData;

function page(rows, pagination = { current_page: 1, total_pages: 1, total_count: rows.length }) {
  return { data: { data: { rows, pagination } } };
}

function dprRow(id, name, date = '14 Dec 2026, 09:30 am') {
  return { _id: id, name, date, template_id: 'CC1', business_name: `${name} Biz`, phone: '9', loan_amount: '1', sector: 'S' };
}

/** Let pending promise callbacks (and resulting renders) run. */
async function flush() {
  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });
}

async function advance(ms) {
  await act(async () => {
    vi.advanceTimersByTime(ms);
  });
  await flush();
}

function lastCallParams() {
  return listMock.mock.calls[listMock.mock.calls.length - 1][0];
}

function deferred() {
  let resolve;
  const promise = new Promise((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

beforeEach(() => {
  vi.useFakeTimers();
  listMock.mockReset();
  listMock.mockResolvedValue(page([]));
});

afterEach(() => {
  vi.useRealTimers();
});

async function mountPage() {
  render(<AdminMasterDataPage />);
  await flush();
  expect(listMock).toHaveBeenCalledTimes(1); // initial DPR Data load
  return screen.getByRole('textbox', { name: 'Search' });
}

describe('AdminMasterDataPage search', () => {
  it('debounces typing into a single request with the final text', async () => {
    const input = await mountPage();

    for (const text of ['r', 'ra', 'rav', 'ravi']) {
      fireEvent.change(input, { target: { value: text } });
      await advance(100); // faster than the debounce
    }
    expect(listMock).toHaveBeenCalledTimes(1); // nothing sent while typing

    await advance(DEBOUNCE_MS);
    expect(listMock).toHaveBeenCalledTimes(2);
    expect(lastCallParams()).toMatchObject({ tab: 'reports', search: 'ravi', page: 1 });

    await advance(DEBOUNCE_MS * 3);
    expect(listMock).toHaveBeenCalledTimes(2); // no trailing duplicate
  });

  it('ignores a stale response that arrives after a newer one', async () => {
    const input = await mountPage();
    const slow = deferred();
    const fast = deferred();
    listMock.mockImplementationOnce(() => slow.promise).mockImplementationOnce(() => fast.promise);

    fireEvent.change(input, { target: { value: 'ab' } });
    await advance(DEBOUNCE_MS); // request "ab" (slow)
    fireEvent.change(input, { target: { value: 'abc' } });
    await advance(DEBOUNCE_MS); // request "abc" (fast)
    expect(listMock.mock.calls.map((c) => c[0].search)).toEqual([undefined, 'ab', 'abc']);

    fast.resolve(page([dprRow('new', 'Latest Result')]));
    await flush();
    slow.resolve(page([dprRow('old', 'Stale Result')]));
    await flush();

    expect(screen.getByText('Latest Result')).toBeTruthy();
    expect(screen.queryByText('Stale Result')).toBeNull();
  });

  it('ignores a stale error that arrives after a newer success', async () => {
    const input = await mountPage();
    const slow = deferred();
    listMock
      .mockImplementationOnce(() => slow.promise.then(() => Promise.reject(new Error('old failed'))))
      .mockResolvedValueOnce(page([dprRow('ok', 'Fresh Row')]));

    fireEvent.change(input, { target: { value: 'x' } });
    await advance(DEBOUNCE_MS);
    fireEvent.change(input, { target: { value: 'xy' } });
    await advance(DEBOUNCE_MS);
    slow.resolve();
    await flush();

    expect(screen.getByText('Fresh Row')).toBeTruthy();
    expect(screen.queryByText('Loading…')).toBeNull();
  });

  it('switching tabs sends exactly one request with reset filters', async () => {
    const input = await mountPage();
    fireEvent.change(input, { target: { value: 'ravi' } });
    await advance(DEBOUNCE_MS);
    const fromDate = document.querySelectorAll('input[type="date"]')[0];
    fireEvent.change(fromDate, { target: { value: '2026-12-01' } });
    await flush();
    const before = listMock.mock.calls.length;
    expect(lastCallParams()).toMatchObject({ search: 'ravi', start_date: '2026-12-01' });

    fireEvent.click(screen.getByRole('button', { name: 'SBI Templates' }));
    await flush();
    await advance(DEBOUNCE_MS * 2);

    expect(listMock.mock.calls.length).toBe(before + 1);
    const params = lastCallParams();
    expect(params.tab).toBe('executive');
    expect(params.search).toBeUndefined();
    expect(params.start_date).toBeUndefined();
    expect(params.end_date).toBeUndefined();
    expect(screen.getByRole('textbox', { name: 'Search' }).value).toBe('');
  });

  it('a pending search typed before a tab switch is not sent afterwards', async () => {
    const input = await mountPage();
    fireEvent.change(input, { target: { value: 'half-typed' } });
    await advance(100);
    fireEvent.click(screen.getByRole('button', { name: 'Franchise' }));
    await flush();
    await advance(DEBOUNCE_MS * 2);

    const searches = listMock.mock.calls.map((c) => c[0].search);
    expect(searches).not.toContain('half-typed');
    expect(lastCallParams().tab).toBe('franchise');
  });

  it('"Apply filters" sends the typed text immediately, once', async () => {
    const input = await mountPage();
    fireEvent.change(input, { target: { value: 'kumar' } });
    fireEvent.click(screen.getByRole('button', { name: 'Apply filters' }));
    await flush();
    expect(listMock).toHaveBeenCalledTimes(2);
    expect(lastCallParams()).toMatchObject({ search: 'kumar' });

    await advance(DEBOUNCE_MS * 2);
    expect(listMock).toHaveBeenCalledTimes(2);
  });

  it('keeps pagination working with the active search', async () => {
    listMock.mockResolvedValue(page([dprRow('a', 'Row A')], { current_page: 1, total_pages: 3, total_count: 120 }));
    const input = await mountPage();
    fireEvent.change(input, { target: { value: 'row' } });
    await advance(DEBOUNCE_MS);

    listMock.mockResolvedValueOnce(page([dprRow('b', 'Row B')], { current_page: 2, total_pages: 3, total_count: 120 }));
    fireEvent.click(screen.getByRole('button', { name: 'Next' }));
    await flush();

    expect(lastCallParams()).toMatchObject({ tab: 'reports', search: 'row', page: 2 });
    expect(screen.getByText('Row B')).toBeTruthy();
    expect(screen.getByText('Page 2 / 3')).toBeTruthy();
  });

  it('shows the server-formatted IST date unchanged and limits search length', async () => {
    listMock.mockResolvedValue(page([dprRow('d', 'Dated Row', '14 Dec 2026, 12:15 am')]));
    const input = await mountPage();
    expect(screen.getByText('14 Dec 2026, 12:15 am')).toBeTruthy();
    expect(input.getAttribute('maxLength') || input.getAttribute('maxlength')).toBe('100');
  });
});
