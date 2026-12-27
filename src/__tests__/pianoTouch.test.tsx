// The on-screen keyboard: which key a finger is on, and several at once.
import React from 'react';
import { render, act } from '@testing-library/react-native';

jest.mock('../feedback/haptics', () => ({ tap: jest.fn() }));

/* eslint-disable import/first */
import Piano, { keyAt, onWhite } from '../ui/Piano';
import { StageScaleContext } from '../nav/StageScale';
import { SimulatorPiano } from '../lesson1/hal';
/* eslint-enable import/first */

jest.mock('react-native-ble-plx', () => ({ BleManager: jest.fn() }));

// One octave C4..B4: seven white keys across 700.
const at = (x: number, y: number) => keyAt(x, y, 60, 71, 700, 100);

describe('keyAt', () => {
  it('finds each white key along the bottom', () => {
    expect([50, 150, 250, 350, 450, 550, 650].map((x) => at(x, 90))).toEqual([60, 62, 64, 65, 67, 69, 71]);
  });
  it('gives the black key where it covers two white ones, and the white below it', () => {
    expect(at(100, 20)).toBe(61);
    expect([60, 62]).toContain(at(100, 90));
  });
  it('has no black key between E and F', () => {
    expect([64, 65]).toContain(at(300, 20));
  });
  it('is null off the keyboard, or before it has been measured', () => {
    expect(at(-1, 50)).toBeNull();
    expect(at(50, 101)).toBeNull();
    expect(keyAt(10, 10, 60, 71, 0, 100)).toBeNull();
  });
});

describe('Piano, several fingers', () => {
  function setup(scale = 1) {
    const down = jest.fn(); const up = jest.fn();
    const r = render(
      <StageScaleContext.Provider value={scale}>
        <Piano low={60} high={71} height={142} led={false} onPressIn={down} onPressOut={up} />
      </StageScaleContext.Provider>,
    );
    return { r, down, up };
  }
  /** A finger; page positions are the keyboard position times the stage scale. */
  const finger = (id: number, x: number, scale = 1) => ({
    identifier: id, locationX: x, locationY: 110, pageX: x * scale, pageY: 110 * scale,
  });
  const send = (r: ReturnType<typeof render>, name: string, ...changedTouches: object[]) =>
    act(() => { r.getByTestId('piano-keys').props[name]({ nativeEvent: { changedTouches } }); });

  const layout = (r: ReturnType<typeof render>) => act(() => {
    r.UNSAFE_root.findAll((n: { type: unknown; props: { onLayout?: unknown } }) => typeof n.type === 'string' && !!n.props.onLayout)[0]
      .props.onLayout({ nativeEvent: { layout: { width: 710 } } });
  });

  it('plays a chord, and lifts each note with its own finger', () => {
    const { r, down, up } = setup(); layout(r);
    send(r, 'onResponderStart', finger(1, 50));
    send(r, 'onResponderStart', finger(2, 250));
    send(r, 'onResponderStart', finger(3, 450));
    expect(down.mock.calls.flat()).toEqual([60, 64, 67]);
    send(r, 'onResponderEnd', finger(2, 250));
    expect(up.mock.calls.flat()).toEqual([64]);
    act(() => { r.getByTestId('piano-keys').props.onResponderRelease(); });
    expect(up.mock.calls.flat().sort()).toEqual([60, 64, 67]);
  });

  it('finds the later fingers when the whole app is drawn scaled up', () => {
    const { r, down } = setup(2); layout(r);
    send(r, 'onResponderStart', finger(1, 50, 2));
    // Android gives a wrong locationX for every finger but the first.
    send(r, 'onResponderStart', { ...finger(2, 450, 2), locationX: 9999 });
    expect(down.mock.calls.flat()).toEqual([60, 67]);
  });

  it('counts two fingers on one key as one press', () => {
    const { r, down, up } = setup(); layout(r);
    send(r, 'onResponderStart', finger(1, 40));
    send(r, 'onResponderStart', finger(2, 60));
    send(r, 'onResponderEnd', finger(1, 40));
    expect(down).toHaveBeenCalledTimes(1);
    expect(up).not.toHaveBeenCalled();
  });

  it('lets go of held notes when the screen closes', () => {
    const { r, up } = setup(); layout(r);
    send(r, 'onResponderStart', finger(1, 50));
    r.unmount();
    expect(up).toHaveBeenCalledWith(60);
  });
});

describe('Piano, note names', () => {
  it('names a glowing key, and can keep the name back for a quiz', () => {
    const lit = { 60: '#58CC02' };
    const shown = render(<Piano low={60} high={71} lit={lit} octaveLabels />);
    expect(shown.getByText('C')).toBeTruthy();
    const quiz = render(<Piano low={60} high={71} lit={lit} hideNoteNames />);
    expect(quiz.queryByText(/^C/)).toBeNull();
  });
});

describe('SimulatorPiano', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('counts quick repeat taps on one key', () => {
    const sim = new SimulatorPiano(); const on = jest.fn();
    sim.onNoteOn(on);
    for (let i = 0; i < 3; i++) { sim.keyDown(60); jest.advanceTimersByTime(120); sim.keyUp(60); jest.advanceTimersByTime(80); }
    expect(on).toHaveBeenCalledTimes(3);
  });
  it('ignores a second "down" while the finger is still there', () => {
    const sim = new SimulatorPiano(); const on = jest.fn();
    sim.onNoteOn(on);
    sim.keyDown(60); sim.keyDown(60);
    expect(on).toHaveBeenCalledTimes(1);
  });
});

describe('lights on the white keys', () => {
  it('leaves a full-strength colour alone, and turns a dim one into a pale tint', () => {
    expect(onWhite('rgb(66,153,2)')).toBe('rgb(66,153,2)');
    expect(onWhite('#58CC02')).toBe('#58CC02');
    expect(onWhite('rgb(12,28,0)')).toBe('rgb(216,232,204)');
    expect(onWhite('rgb(0,0,0)')).toBe('rgb(255,255,255)');
  });
});
