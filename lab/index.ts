const commands: Record<string, () => Promise<{run(args: string[]): Promise<void>}>> = {
  size: () => import('./size.ts'),
  mistakes: () => import('./mistakes.ts'),
  stale: () => import('./stale.ts'),
  sandbox: () => import('./sandbox.ts'),
  measure: () => import('./measure.ts'),
};

const [name, ...args] = process.argv.slice(2);
if (!(name in commands)) {
  console.log(`Usage: pnpm lab <${Object.keys(commands).join('|')}>`);
  process.exit(1);
}
await (await commands[name]()).run(args);
