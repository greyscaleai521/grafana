import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { dateTimeParse } from '@grafana/data';

import { CalendarTimePicker } from './CalendarTimePicker';

const from = dateTimeParse('2021-06-17 14:32:08', { timeZone: 'utc' });
const to = dateTimeParse('2021-06-19 23:59:00', { timeZone: 'utc' });

function renderPicker(
  overrides: Partial<{
    hourOnly: boolean;
    onFromValueChange: (value: string) => void;
    onToValueChange: (value: string) => void;
    onTimeChange: (bound: 'from' | 'to', next: { hour: number; minute: number; second: number }) => void;
  }> = {}
) {
  return render(
    <CalendarTimePicker
      from={from}
      to={to}
      fromValue="2021-06-17 14:32:08"
      toValue="2021-06-19 23:59:00"
      onFromValueChange={overrides.onFromValueChange ?? jest.fn()}
      onToValueChange={overrides.onToValueChange ?? jest.fn()}
      onTimeChange={overrides.onTimeChange ?? jest.fn()}
      hourOnly={overrides.hourOnly}
    />
  );
}

describe('CalendarTimePicker', () => {
  it('shows editable date fields and masked time inputs', () => {
    renderPicker();

    expect(screen.getByRole('textbox', { name: 'From' })).toHaveValue('2021-06-17');
    expect(screen.getByRole('textbox', { name: 'From' })).not.toHaveAttribute('readonly');
    expect(screen.getByRole('textbox', { name: 'To' })).toHaveValue('2021-06-19');
    expect(screen.getByRole('textbox', { name: 'From time' })).toHaveValue('14:32:08');
    expect(screen.getByRole('textbox', { name: 'To time' })).toHaveValue('23:59:00');
    expect(screen.queryByRole('combobox')).not.toBeInTheDocument();
    expect(screen.queryByText('AM')).not.toBeInTheDocument();
    expect(screen.queryByText('PM')).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'HiRes is off. Minutes and seconds are disabled.' })
    ).not.toBeInTheDocument();
  });

  it('notifies when a from or to date is typed', async () => {
    const onFromValueChange = jest.fn();
    const onToValueChange = jest.fn();
    const user = userEvent.setup();
    renderPicker({ onFromValueChange, onToValueChange });

    await user.type(screen.getByRole('textbox', { name: 'From' }), '1');
    expect(onFromValueChange).toHaveBeenCalled();
    await user.type(screen.getByRole('textbox', { name: 'To' }), '2');
    expect(onToValueChange).toHaveBeenCalled();
  });

  it('types continuously across hour, minute, and second', async () => {
    const onTimeChange = jest.fn();
    const user = userEvent.setup();
    renderPicker({ onTimeChange });

    const time = screen.getByRole('textbox', { name: 'From time' });
    await user.click(time);
    await user.keyboard('{Home}153045');

    expect(onTimeChange).toHaveBeenLastCalledWith('from', { hour: 15, minute: 30, second: 45 });
  });

  it('deletes digits continuously with backspace', async () => {
    const onTimeChange = jest.fn();
    const user = userEvent.setup();
    renderPicker({ onTimeChange });

    const time = screen.getByRole('textbox', { name: 'From time' });
    await user.click(time);
    await user.keyboard('{End}{Backspace}{Backspace}');

    expect(onTimeChange).toHaveBeenLastCalledWith('from', { hour: 14, minute: 32, second: 0 });
  });

  it('notifies when a to minute is edited without changing from', async () => {
    const onTimeChange = jest.fn();
    const user = userEvent.setup();
    renderPicker({ onTimeChange });

    const time = screen.getByRole('textbox', { name: 'To time' });
    await user.click(time);
    await user.keyboard('{Home}{ArrowRight}{ArrowRight}10');

    expect(onTimeChange).toHaveBeenLastCalledWith('to', { hour: 23, minute: 10, second: 0 });
  });

  it('locks minute and second editing when hourOnly', async () => {
    const onTimeChange = jest.fn();
    const user = userEvent.setup();
    renderPicker({ hourOnly: true, onTimeChange });

    const time = screen.getByRole('textbox', { name: 'From time' });
    expect(time).toBeEnabled();
    expect(time).toHaveAttribute('title', 'HiRes is off. Minutes and seconds are disabled.');
    expect(screen.getAllByRole('button', { name: 'HiRes is off. Minutes and seconds are disabled.' })).toHaveLength(2);

    await user.click(time);
    await user.keyboard('{Home}16{ArrowRight}{ArrowRight}11');

    expect(onTimeChange).toHaveBeenLastCalledWith('from', { hour: 16, minute: 32, second: 8 });
  });
});
