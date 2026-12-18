import { describe, expect, it } from 'vitest';
import {
  type GithubRelease,
  isNewerVersion,
  isTrustedDownloadUrl,
  pickInstaller,
} from './appUpdate';

const sha = 'a'.repeat(64);

function release(overrides: Partial<GithubRelease> = {}): GithubRelease {
  return {
    tag_name: 'v0.4.3',
    draft: false,
    prerelease: false,
    assets: [
      {
        name: 'NonuquSVN-Setup-0.4.3.exe',
        browser_download_url:
          'https://github.com/ollipowr/NonuquSVN/releases/download/v0.4.3/NonuquSVN-Setup-0.4.3.exe',
        digest: `sha256:${sha}`,
      },
    ],
    ...overrides,
  };
}

describe('isNewerVersion', () => {
  it.each([
    ['0.4.3', '0.4.2', true],
    ['0.10.0', '0.9.9', true],
    ['0.4.2', '0.4.2', false],
    ['0.4.1', '0.4.2', false],
    ['v0.5', '0.4.9', true],
  ])('%s vs %s -> %s', (latest, current, expected) => {
    expect(isNewerVersion(latest, current)).toBe(expected);
  });
});

describe('isTrustedDownloadUrl', () => {
  it('accepts GitHub and its asset host over https', () => {
    expect(isTrustedDownloadUrl('https://github.com/a/b')).toBe(true);
    expect(
      isTrustedDownloadUrl('https://objects.githubusercontent.com/x'),
    ).toBe(true);
  });

  it('rejects other hosts and plain http', () => {
    expect(isTrustedDownloadUrl('https://evil.example/x.exe')).toBe(false);
    expect(isTrustedDownloadUrl('http://github.com/x')).toBe(false);
  });
});

describe('pickInstaller', () => {
  it('returns the installer of a newer published release', () => {
    expect(pickInstaller(release(), '0.4.2')).toEqual({
      version: '0.4.3',
      asset: {
        name: 'NonuquSVN-Setup-0.4.3.exe',
        url: 'https://github.com/ollipowr/NonuquSVN/releases/download/v0.4.3/NonuquSVN-Setup-0.4.3.exe',
        sha256: sha,
      },
    });
  });

  it('ignores drafts, prereleases and releases that are not newer', () => {
    expect(pickInstaller(release({ draft: true }), '0.4.2')).toBeNull();
    expect(pickInstaller(release({ prerelease: true }), '0.4.2')).toBeNull();
    expect(pickInstaller(release(), '0.4.3')).toBeNull();
  });

  it('refuses an installer without a sha256 digest', () => {
    const noDigest = release({
      assets: [
        {
          name: 'NonuquSVN-Setup-0.4.3.exe',
          browser_download_url: 'https://github.com/x',
          digest: null,
        },
      ],
    });
    expect(pickInstaller(noDigest, '0.4.2')).toBeNull();
  });

  it('ignores a release without the matching installer name', () => {
    expect(pickInstaller(release({ assets: [] }), '0.4.2')).toBeNull();
  });
});
