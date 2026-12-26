/** Android's back button and the on-screen one lead to the same page, across tabs. */
import { router, Stack } from 'expo-router';
import { TabList, TabSlot, TabTrigger, Tabs } from 'expo-router/ui';
import { act, renderRouter, screen } from 'expo-router/testing-library';
import { BackHandler, Text } from 'react-native';

import { useBack, useRecordTrail } from '@/services/navTrail';

const Plain = () => <Text>page</Text>;
function Child({ parent }: { parent: '/' | '/more' }) {
  useBack(parent);
  return <Text>page</Text>;
}
const routes = {
  _layout: function Root() {
    useRecordTrail();
    return <Stack />;
  },
  '(tabs)/_layout': () => (
    <Tabs>
      <TabSlot />
      <TabList>
        <TabTrigger name="home" href="/" />
        <TabTrigger name="account" href="/account" />
      </TabList>
    </Tabs>
  ),
  '(tabs)/(home)/_layout': () => <Stack />,
  '(tabs)/(home)/index': Plain,
  '(tabs)/(home)/more': () => <Child parent="/" />,
  '(tabs)/(home)/stats': () => <Child parent="/" />,
  '(tabs)/(home)/sunan': () => <Child parent="/more" />,
  '(tabs)/account/index': Plain,
  'guide': () => <Child parent="/" />,
};
const go = (href: string) => act(async () => router.navigate(href as '/'));
const path = () => (screen as unknown as { getPathname: () => string }).getPathname();

/** The listeners the app registered, newest first, as Android calls them. */
let listeners: Parameters<typeof BackHandler.addEventListener>[1][] = [];
beforeEach(() => {
  listeners = [];
  jest.spyOn(BackHandler, 'addEventListener').mockImplementation((_e, fn) => {
    listeners.unshift(fn);
    return { remove: () => void (listeners = listeners.filter((x) => x !== fn)) };
  });
});
const press = () => act(async () => void listeners.some((fn) => fn({} as never)));

// First: a direct link needs the trail still empty.
it('returns from a page above the tabs, and to the parent on a direct link', async () => {
  await renderRouter(routes, { initialUrl: '/sunan' });
  await press();
  expect(path()).toBe('/more');
  await go('/account');
  await go('/guide');
  await press();
  expect(path()).toBe('/account');
});

it('returns from «المزيد» sections to «المزيد», one page at a time', async () => {
  await renderRouter(routes, { initialUrl: '/' });
  await go('/account');
  await go('/stats');
  await go('/sunan');
  await press();
  expect(path()).toBe('/stats');
  await press();
  expect(path()).toBe('/account');
});
