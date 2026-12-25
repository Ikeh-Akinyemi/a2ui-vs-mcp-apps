// The chat box that every page shares.
export const reply = document.getElementById('reply')!;
export const screen = document.getElementById('screen')!;

export function onPrompt(send: (prompt: string) => Promise<void>) {
  const form = document.querySelector('form')!;
  const button = form.querySelector('button')!;
  form.onsubmit = async event => {
    event.preventDefault();
    reply.textContent = '';
    button.disabled = true;
    await send(form.prompt.value).finally(() => (button.disabled = false));
  };
  button.disabled = false;
}

// Sends a request and yields the server's events as they arrive.
export async function* post(url: string, body: object): AsyncGenerator<any> {
  const response = await fetch(url, {
    method: 'POST',
    headers: {'content-type': 'application/json'},
    body: JSON.stringify(body),
  });
  let buffer = '';
  for await (const chunk of response.body!.pipeThrough(new TextDecoderStream())) {
    buffer += chunk;
    const events = buffer.split('\n\n');
    buffer = events.pop()!;
    for (const event of events) yield JSON.parse(event.slice('data: '.length));
  }
}
