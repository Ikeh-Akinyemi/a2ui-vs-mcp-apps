import {App} from '@modelcontextprotocol/ext-apps';

// Runs a check and reports what it returned, or the error it threw.
async function attempt(check: () => unknown) {
  try {
    return String(await check());
  } catch (error) {
    return (error as Error).name;
  }
}

const app = new App({name: 'sandbox-check', version: '1.0.0'});
await app.connect();

const results = {
  Host: `${app.getHostVersion()?.name} ${app.getHostVersion()?.version}`,
  Origin: self.origin,
  localStorage: await attempt(() => {
    localStorage.setItem('check', 'works');
    return localStorage.getItem('check');
  }),
  'Undeclared network request': await attempt(async () => {
    await fetch('https://api.github.com/zen');
    return 'allowed';
  }),
};

document.getElementById('results')!.innerHTML = Object.entries(results)
  .map(([name, value]) => `<dt>${name}</dt><dd>${value}</dd>`)
  .join('');
await app.callServerTool({name: 'report_sandbox', arguments: results});
