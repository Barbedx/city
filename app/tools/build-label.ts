// Prefer a release tag on the built commit. On untagged commits, show the short hash
// and use `+` to mark uncommitted changes.
import { execFileSync } from 'node:child_process';

export function buildLabel(): string {
  const git = (...args: string[]): string =>
    execFileSync('git', args, { cwd: import.meta.dirname, encoding: 'utf8' }).trim();
  try {
    const tags = git('tag', '--points-at', 'HEAD', '--sort=-v:refname').split('\n');
    const tag = tags.find(name => name.startsWith('v')) || tags[0];
    if (tag) return tag;
    const label = git('rev-parse', '--short=7', 'HEAD');
    return git('status', '--porcelain') ? `${label}+` : label;
  } catch {
    return 'dev'; // built from an archive without git
  }
}
