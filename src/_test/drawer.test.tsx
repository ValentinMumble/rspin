// @vitest-environment jsdom
import {act} from 'react';
import {createRoot} from 'react-dom/client';
import {afterEach, beforeEach, expect, it, vi} from 'vitest';
import {Dialog} from '../components/Dialog';
import {isClosing} from '../useDrawer';

const HEIGHT = 600;
const onClose = vi.fn<() => void>();
let phone = true;
let unmount: () => Promise<void>;
let dialog: HTMLElement;

beforeEach(async () => {
  vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true);
  vi.stubGlobal('matchMedia', (query: string) => ({matches: phone && query.includes('width')}));
  vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(HEIGHT);
  Element.prototype.animate = () => {
    const animation = {onfinish: null as (() => void) | null};
    queueMicrotask(() => animation.onfinish?.());
    return animation as unknown as Animation;
  };
  phone = true;
  onClose.mockClear();
  const page = document.createElement('div');
  const root = createRoot(page);
  await act(async () =>
    root.render(
      <Dialog title="Add" onClose={onClose}>
        <p>Albums</p>
      </Dialog>,
    ),
  );
  dialog = page.querySelector<HTMLElement>('.drawer')!;
  unmount = async () => act(async () => root.unmount());
});

afterEach(async () => {
  await unmount();
  vi.restoreAllMocks();
});

/** A finger on the drawer: down by so many px, slowly, then up. */
async function swipe(target: Element, down: number, across = 0) {
  const send = (type: string, x: number, y: number, at: number) => {
    const event = new Event(type, {bubbles: true, cancelable: true});
    Object.defineProperty(event, 'timeStamp', {value: at});
    target.dispatchEvent(Object.assign(event, {touches: type === 'touchend' ? [] : [{clientX: x, clientY: y}]}));
  };
  send('touchstart', 0, 0, 0);
  for (let step = 1; step <= 4; step += 1) send('touchmove', (across * step) / 4, (down * step) / 4, step * 500);
  const pulled = dialog.style.transform;
  await act(async () => send('touchend', 0, 0, 2200));
  return pulled;
}

it('closes past a third of its height or on a quick flick, not on a tap that slipped', () => {
  expect([isClosing(250, 0, 700), isClosing(150, 0, 700)]).toEqual([true, false]);
  expect([isClosing(60, 0.9, 700), isClosing(60, 0.2, 700), isClosing(8, 2, 700)]).toEqual([true, false, false]);
});

it('follows the finger down on phones and closes, or goes back up', async () => {
  const content = dialog.querySelector('p')!;
  expect(await swipe(content, 100)).toBe('translateY(100px)');
  expect(onClose).not.toHaveBeenCalled();
  expect(dialog.style.transform).toBe('');
  await swipe(content, 300);
  expect(onClose).toHaveBeenCalledOnce();
});

it('leaves a sideways swipe and scrolled content alone, but not its bar', async () => {
  expect(await swipe(dialog.querySelector('p')!, 100, 300)).toBe('');
  dialog.scrollTop = 50;
  expect(await swipe(dialog.querySelector('p')!, 300)).toBe('');
  expect(onClose).not.toHaveBeenCalled();
  await swipe(dialog.querySelector('h2')!, 300);
  expect(onClose).toHaveBeenCalledOnce();
});

it('does not move on a wide screen', async () => {
  phone = false;
  expect(await swipe(dialog.querySelector('p')!, 300)).toBe('');
  await act(async () => dialog.querySelector('button')!.click());
  expect(onClose).toHaveBeenCalledOnce();
});
