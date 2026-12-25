import '@a2ui/lit';
import {renderMarkdown} from '@a2ui/markdown-it';
import {injectBasicCatalogStyles, MessageProcessor, setMarkdownRenderer} from '@a2ui/web_core/v1_0';
import {html, render} from 'lit';
import {onPrompt, post, reply, screen} from './chat.ts';

type Catalogs = ConstructorParameters<typeof MessageProcessor>[0];

// A page that renders the agent's screens with the components in these catalogs.
export function a2uiPage(catalogs: Catalogs) {
  injectBasicCatalogStyles();
  setMarkdownRenderer(renderMarkdown);

  const processor = new MessageProcessor(catalogs, undefined, {
    unifiedOutbound: true,
    // Booking events and live checks go back to the agent.
    outboundListener: message => void send({message}),
  });

  async function send(body: {prompt: string} | {message: unknown}) {
    const metadata = {a2uiRendererCapabilities: processor.getRendererCapabilities({versions: ['1.0']})};
    for await (const part of post('/api/agent', {...body, metadata})) {
      if (part.type === 'text') reply.textContent += part.text;
      if (part.type === 'a2ui') processor.processMessages(part.a2ui);
      const surfaces = [...processor.getSurfaces().values()];
      render(surfaces.map(surface => html`<a2ui-surface .surface=${surface}></a2ui-surface>`), screen);
    }
  }

  onPrompt(prompt => send({prompt}));
  return processor;
}
