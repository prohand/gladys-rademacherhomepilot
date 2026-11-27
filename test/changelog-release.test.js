import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { rollChangelog } from '../.github/scripts/changelog-release.mjs';

const changelog = `# Changelog

## [Unreleased]

### Added

- Something.

## [1.0.0] - 2026-01-01

- First release.

[Unreleased]: https://github.com/prohand/gladys-rademacherhomepilot/compare/v1.0.0...HEAD
[1.0.0]: https://github.com/prohand/gladys-rademacherhomepilot/releases/tag/v1.0.0
`;

test('the Unreleased section moves under the released version', () => {
  const rolled = rollChangelog(changelog, '1.1.0', '2026-02-02');
  assert.match(
    rolled,
    /## \[Unreleased\]\n\n## \[1\.1\.0\] - 2026-02-02\n\n### Added\n\n- Something\./,
  );
  assert.match(
    rolled,
    /\[Unreleased\]: https:\/\/github\.com\/prohand\/gladys-rademacherhomepilot\/compare\/v1\.1\.0\.\.\.HEAD/,
  );
  assert.match(rolled, /\[1\.1\.0\]: .*compare\/v1\.0\.0\.\.\.v1\.1\.0/);
});

test('an empty Unreleased section still names the version', () => {
  const rolled = rollChangelog(rollChangelog(changelog, '1.1.0', '2026-02-02'), '1.1.1', 'x');
  assert.match(rolled, /## \[1\.1\.1\] - x\n\n- Maintenance release, no functional change\./);
});

test('rolling twice the same version changes nothing', () => {
  const once = rollChangelog(changelog, '1.1.0', '2026-02-02');
  assert.equal(rollChangelog(once, '1.1.0', '2026-02-02'), once);
});

test('the repository changelog has an Unreleased section and its links', async () => {
  const text = await readFile(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
  assert.match(text, /^## \[Unreleased\]$/m);
  assert.match(
    text,
    /^\[Unreleased\]: https:\/\/github\.com\/prohand\/gladys-rademacherhomepilot\//m,
  );
});
