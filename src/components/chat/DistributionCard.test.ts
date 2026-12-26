// @vitest-environment jsdom
import { flushPromises, mount } from '@vue/test-utils';
import { beforeEach, describe, it, expect, vi } from 'vitest';
import DistributionCard from './DistributionCard.vue';
import DistributionResult from './DistributionResult.vue';
const post = vi.hoisted(() => vi.fn());
vi.mock('@/operators/common', () => ({ httpClient: { post } }));
const global = {
  mocks: { $t: (s: string) => s },
  stubs: { ElButton: { props: ['disabled'], template: '<button :disabled="disabled"><slot/></button>' } }
};
const target = (channel: string, browser = false) => ({
  channel,
  title: 'A',
  caption: 'B',
  accounts: [{ id: channel, label: 'Studio', browser, method: browser ? 'browser' : 'token', limit: 4 }]
});
const payload = (video = false) => ({
  action_confirmation_id: 'a',
  title: 'Studio',
  kind: 'social.distribute',
  detail: {
    targets: [target('facebook'), target('douyin', true)],
    expires: Date.now() + 60000,
    media: video ? ['clip.mp4'] : ['a.jpg', 'b.jpg'],
    video
  }
});
beforeEach(() => {
  post.mockReset().mockImplementation(async (_url, { url }) => ({
    data: {
      file_id: url,
      file_url: 'https://cdn.acedata.cloud/' + url,
      receipt_expires_at: Date.now() / 1000 + 200,
      mime: url.endsWith('mp4') ? 'video/mp4' : 'image/jpeg'
    }
  }));
});
describe('Studio distribution', () => {
  it('previews in order, requires browser identity, and submits edited rows only once', async () => {
    const card = mount(DistributionCard, { global, props: { payload: payload(), resolved: false } });
    await flushPromises();
    const submit = card.findAll('button')[1];
    expect(submit.attributes('disabled')).toBeDefined();
    for (const image of card.findAll('img')) await image.trigger('load');
    expect(submit.attributes('disabled')).toBeDefined();
    await card.get('.browser input').setValue('My creator');
    await card.findAll('textarea')[0].setValue('Edited caption');
    await submit.trigger('click');
    await submit.trigger('click');
    const events = card.emitted('submit')!;
    expect(events).toHaveLength(1);
    expect(events[0][0]).toMatchObject({
      confirmed: true,
      values: {
        media: [{ source: 'a.jpg' }, { source: 'b.jpg' }],
        targets: [
          { channel: 'facebook', caption: 'Edited caption' },
          { channel: 'douyin', identity: 'My creator' }
        ]
      }
    });
  });
  it('allows Reels and respects unchecked destinations', async () => {
    const card = mount(DistributionCard, { global, props: { payload: payload(true), resolved: false } });
    await flushPromises();
    await card.get('video').trigger('loadedmetadata');
    await card.get('fieldset select').setValue('reel');
    await card.findAll('input[type=checkbox]')[1].setValue(false);
    await card.findAll('button')[1].trigger('click');
    expect(card.emitted('submit')![0][0]).toMatchObject({
      values: { targets: [{ format: 'reel', channel: 'facebook' }] }
    });
  });
  it('never confirms missing media and allows cancellation', async () => {
    post.mockRejectedValueOnce(new Error());
    const card = mount(DistributionCard, { global, props: { payload: payload(), resolved: false } });
    await flushPromises();
    expect(card.find('[role=alert]').exists()).toBe(true);
    await card.findAll('button')[0].trigger('click');
    expect(card.emitted('submit')![0][0]).toEqual({ confirmed: false, action_confirmation_id: 'a' });
  });
  it('does not stage history or offer another submit', async () => {
    const card = mount(DistributionCard, {
      global,
      props: { payload: payload(), resolved: true, previousOutput: '{"confirmed":false}' }
    });
    await flushPromises();
    expect(post).not.toHaveBeenCalled();
    expect(card.find('button').exists()).toBe(false);
  });
  it.each(['pending', 'published', 'unknown', 'failed'])('only explicit failures expose retry (%s)', (status) => {
    const wrapper = mount(DistributionResult, {
      global,
      props: {
        item: {
          type: 'tool_use',
          input: { channel: 'x' },
          output: JSON.stringify({ status, url: 'https://x.com/demo/status/5' })
        }
      }
    });
    expect(wrapper.find('button').exists()).toBe(status === 'failed');
    expect(wrapper.find('a').exists()).toBe(status === 'published');
  });
});

it('explains a browser upgrade without disabling a usable API account', async () => {
  const preview = payload();
  Object.assign(preview.detail.targets[0], { browserIssue: 'extension_too_old' });
  Object.assign(preview.detail.targets[1], { accounts: [], browserIssue: 'device_offline' });
  const card = mount(DistributionCard, { global, props: { payload: preview, resolved: false } });
  await flushPromises();
  expect(card.text()).toContain('connection.message.browserIncompatibility.extension_too_old');
  expect(card.text()).toContain('common.button.downloadBrowserExtension');
  expect(card.text()).toContain('connection.message.browserIncompatibility.device_offline');
  for (const image of card.findAll('img')) await image.trigger('load');
  await card.findAll('button')[1].trigger('click');
  expect(card.emitted('submit')![0][0]).toMatchObject({ values: { targets: [{ channel: 'facebook' }] } });
});
