// @vitest-environment jsdom
import { shallowMount } from '@vue/test-utils';
import { expect, it } from 'vitest';
import { IChatMessageState } from '@/models';
import Message from './Message.vue';

it('reports only the adjacent user text and the selected answer, not chat history or attachments', () => {
  const message = { role: 'assistant', content: 'answer', state: IChatMessageState.FINISHED } as const;
  const wrapper = shallowMount(Message, {
    props: {
      application: {},
      message,
      messages: [
        { role: 'user', content: 'unrelated' },
        {
          role: 'user',
          content: [
            { type: 'text', text: 'question' },
            { type: 'file_url', file_url: 'private' }
          ]
        },
        message
      ]
    },
    global: {
      mocks: { $t: (key: string) => key, $store: { state: {}, getters: {} } },
      directives: { motion: () => undefined }
    }
  });
  expect(wrapper.findComponent({ name: 'ReportButton' }).props('snapshot')).toEqual({
    prompt: 'question',
    answer: 'answer'
  });
});
