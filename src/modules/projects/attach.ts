import {
  branchGroupKey,
  guessKindFromUrl,
  normalizePath,
  repoBaseUrl,
} from '@nonu/modules/branches/branches';
import type { SvnRepoInfo } from '@nonu/svn';
import { isInRepo } from './checkoutPlan.js';
import {
  type NonuquProject,
  newProjectId,
  newWorkspaceId,
  type ProjectStore,
  type RepositoryWorkspace,
} from './projects.js';

const MARKERS = ['trunk', 'branches', 'tags'];
const segments = (url: string) =>
  url.replace(/\\/g, '/').replace(/\/+$/, '').split('/');
const decode = (value: string) => {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
};

/** Repository name: the segment before trunk/branches/tags, or the last segment. */
export function repoName(url: string): string {
  const parts = segments(url);
  const marker = parts.findIndex((part) =>
    MARKERS.includes(part.toLowerCase()),
  );
  const base = marker >= 0 ? parts.slice(0, marker) : parts;
  return decode(base[base.length - 1] || url);
}

const leafName = (url: string) => {
  const parts = segments(url);
  return decode(parts[parts.length - 1] || url);
};

/** Files an opened working copy under the project of its repository. */
export function attachWorkspace(
  store: ProjectStore,
  path: string,
  info: Pick<SvnRepoInfo, 'url' | 'workingCopyUrl'>,
  now = Date.now(),
): ProjectStore {
  const url = info.workingCopyUrl ?? info.url;
  if (!url) return store;
  const key = branchGroupKey(url);
  const known = store.workspaces.find(
    (workspace) =>
      workspace.localPath &&
      normalizePath(workspace.localPath) === normalizePath(path),
  );
  const project =
    store.projects.find((candidate) => candidate.id === known?.projectId) ??
    // Containment, not the group key: a flat repo (`<repo>/2506`) yields a different key per branch.
    store.projects.find(
      (candidate) =>
        candidate.repositoryUrl &&
        (branchGroupKey(candidate.repositoryUrl) === key ||
          isInRepo(url, candidate.repositoryUrl)),
    ) ??
    store.projects.find((candidate) =>
      store.workspaces.some(
        (workspace) =>
          workspace.projectId === candidate.id &&
          branchGroupKey(workspace.svnUrl) === key,
      ),
    );
  const base: NonuquProject = project ?? {
    id: newProjectId(),
    name: repoName(url),
    repositoryUrl: repoBaseUrl(url),
    workspaceIds: [],
    createdAt: now,
    updatedAt: now,
  };
  const workspace: RepositoryWorkspace = known
    ? {
        ...known,
        projectId: base.id,
        lastOpenedAt: Math.max(known.lastOpenedAt ?? 0, now),
      }
    : {
        id: newWorkspaceId(),
        projectId: base.id,
        name: leafName(url),
        svnUrl: url,
        localPath: path,
        kind: guessKindFromUrl(url) ?? 'other',
        lastOpenedAt: now,
      };
  const nextProject: NonuquProject = {
    ...base,
    repositoryUrl: base.repositoryUrl ?? repoBaseUrl(url),
    workspaceIds: base.workspaceIds.includes(workspace.id)
      ? base.workspaceIds
      : [...base.workspaceIds, workspace.id],
    updatedAt: now,
  };
  return {
    ...store,
    projects: project
      ? store.projects.map((candidate) =>
          candidate.id === base.id ? nextProject : candidate,
        )
      : [...store.projects, nextProject],
    workspaces: known
      ? store.workspaces.map((candidate) =>
          candidate.id === known.id ? workspace : candidate,
        )
      : [...store.workspaces, workspace],
    activeProjectId: base.id,
  };
}

/** Files an opened working copy on its own, without choosing a project. */
export function looseWorkspace(
  store: ProjectStore,
  path: string,
  info: Pick<SvnRepoInfo, 'url' | 'workingCopyUrl'>,
  now = Date.now(),
): ProjectStore {
  const url = info.workingCopyUrl ?? info.url;
  if (!url) return store;
  return {
    ...store,
    workspaces: [
      ...store.workspaces,
      {
        id: newWorkspaceId(),
        name: leafName(url),
        svnUrl: url,
        localPath: path,
        kind: guessKindFromUrl(url) ?? 'other',
        lastOpenedAt: now,
      },
    ],
  };
}

/** Moves a working copy into an existing project, or into a new one named after its repository. */
export function assignWorkspace(
  store: ProjectStore,
  workspaceId: string,
  projectId?: string,
  now = Date.now(),
): ProjectStore {
  const copy = store.workspaces.find((w) => w.id === workspaceId);
  if (!copy) return store;
  const target = projectId
    ? store.projects.find((p) => p.id === projectId)
    : undefined;
  if (projectId && !target) return store;
  const project: NonuquProject = target ?? {
    id: newProjectId(),
    name: repoName(copy.svnUrl),
    repositoryUrl: repoBaseUrl(copy.svnUrl),
    workspaceIds: [],
    createdAt: now,
    updatedAt: now,
  };
  const next = {
    ...project,
    workspaceIds: [...project.workspaceIds, workspaceId],
    activeWorkspaceId: workspaceId,
    updatedAt: now,
  };
  return {
    ...store,
    activeProjectId: project.id,
    projects: target
      ? store.projects.map((p) => (p.id === project.id ? next : p))
      : [...store.projects, next],
    workspaces: store.workspaces.map((w) =>
      w.id === workspaceId ? { ...w, projectId: project.id } : w,
    ),
  };
}
