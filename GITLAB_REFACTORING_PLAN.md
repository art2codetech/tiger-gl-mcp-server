# 🔄 GitLab MCP Server Refactoring Plan

## Executive Summary

This plan outlines the conversion of the Tiger GitHub MCP Server to support self-hosted GitLab instances while maintaining all core functionality. The refactoring involves replacing the GitHub API client, adapting API endpoints, and adjusting data structures to match GitLab's terminology and patterns.

---

## 🔑 Key API Differences: GitHub vs GitLab

### 1. **Client Libraries**
- **GitHub**: `@octokit/rest` (Octokit)
- **GitLab**: `@gitbeaker/rest` (Gitbeaker) - Comprehensive typed SDK supporting self-hosted instances

### 2. **Authentication**
- **GitHub**: Personal Access Token via `GITHUB_TOKEN` env var
- **GitLab**: Personal Access Token via `GITLAB_TOKEN` + `GITLAB_URL` for self-hosted instances

### 3. **Terminology Mapping**
| GitHub | GitLab |
|--------|---------|
| Organization | Group |
| Pull Request | Merge Request |
| Review Comments | Discussions/Notes |
| Repository | Project |
| Username | Username |

### 4. **API Structure Differences**
- **GitLab** uses numeric project IDs or URL-encoded paths (`namespace%2Fproject`)
- **GitHub** uses owner/repo format
- **GitLab** groups have a hierarchical namespace structure
- **GitHub** orgs are flat

### 5. **Search Capabilities**
- **GitHub**: Built-in search across all resources
- **GitLab**:
  - Basic search available in all editions
  - Advanced search (code blobs, commits) requires GitLab Premium or Advanced Search enabled
  - Some searches may require client-side filtering

### 6. **Comments/Discussions**
- **GitHub**: Pull request review comments API
- **GitLab**: Two APIs:
  - **Notes API**: General comments on merge requests
  - **Discussions API**: Threaded discussions including inline diff comments

---

## 📊 Complete Feature Mapping Table

| Current GitHub Tool | GitLab Equivalent | API Endpoint | Complexity |
|---------------------|-------------------|--------------|------------|
| `find_repos` | `find_projects` | `GET /groups/:id/projects?search=term` | Low |
| `get_users` | `get_members` | `GET /groups/:id/members/all` | Low |
| `search_repo_code` | `search_project_code` | `GET /projects/:id/search?scope=blobs` | Medium |
| `get_recent_prs_involving_user` | `get_recent_mrs_involving_user` | `GET /merge_requests?author_username=X` | Medium |
| `get_pull_request` | `get_merge_request` | `GET /projects/:id/merge_requests/:iid` | Medium |
| `get_recent_commits` | `get_recent_commits` | `GET /projects/:id/repository/commits` | Medium-High |

**Complexity Legend:**
- **Low**: Direct API mapping available
- **Medium**: API available but requires parameter/response transformation
- **Medium-High**: May require multiple API calls or client-side filtering

---

## 🔧 Detailed Refactoring Plan

### **Phase 1: Infrastructure & Dependencies**

#### 1.1 Update `package.json`
```json
{
  "name": "@tigerdata/tiger-gl-mcp-server",
  "dependencies": {
    "@gitbeaker/rest": "^40.0.0",  // Replace @octokit/rest
    // Remove: @octokit/plugin-throttling
    // Keep existing dependencies
  }
}
```

**Files to modify:**
- `/home/user/tiger-gl-mcp-server/package.json`

#### 1.2 Update Environment Variables
**File**: `.env.sample`

**Changes:**
```bash
# Before (GitHub)
GITHUB_TOKEN=ghp_xxx
GITHUB_ORG=timescale
GITHUB_REQUEST_RETRIES=2
MAX_SECONDARY_RETRY_TIMEOUT_IN_SECONDS=5

# After (GitLab)
GITLAB_TOKEN=glpat-xxx                    # Personal access token
GITLAB_URL=https://gitlab.example.com     # Self-hosted instance URL
GITLAB_GROUP=mygroup                      # Group name or ID
GITLAB_REQUEST_TIMEOUT=30000              # Request timeout in ms (optional)
```

**Required Token Scopes:**
- `api` - Full API access (read/write)
- OR more granular: `read_api`, `read_user`, `read_repository`

---

### **Phase 2: Core Infrastructure Changes**

#### 2.1 Update `src/types.ts`
**Changes needed:**
1. Rename interfaces to use GitLab terminology
2. Add GitLab-specific fields

```typescript
// Rename: PullRequest → MergeRequest
export interface MergeRequest {
  iid: number,              // Changed from 'number' (GitLab uses 'iid' not 'number')
  title: string,
  author: string,
  state: string,            // 'opened' | 'closed' | 'merged' | 'locked'
  draft: boolean,           // GitLab calls this 'work_in_progress'
  createdAt: string,
  updatedAt: string,
  closedAt: string | null,
  mergedAt: string | null,
  project: string,          // Changed from 'repository'
  description: string | null,
  user: User | null,
  webUrl: string,           // Changed from 'url'
  commits: Array<Commit> | null,
  targetBranch: string,     // New field
  sourceBranch: string      // New field
}

// Rename: PullRequestComment → MergeRequestNote
export interface MergeRequestNote {
  id: number,
  body: string,
  noteableId: number,       // Changed terminology
  noteableType: string,     // 'MergeRequest'
  author: User,             // GitLab always includes author object
  createdAt: string,
  updatedAt: string,
  system: boolean,          // New: system-generated vs user comment
  noteableIid: number,      // New field
  resolvable: boolean       // New: can this note be resolved?
}

// New: GitLab Discussion type
export interface Discussion {
  id: string,
  individualNote: boolean,
  notes: Array<MergeRequestNote>
}

// Update ServerContext
export interface ServerContext {
  gitbeaker: InstanceType<typeof Gitlab>,  // Changed from octokit
  group: string,                            // Changed from org
  groupId: number,                          // New: GitLab needs numeric ID
  baseUrl: string,                          // New: for self-hosted support
  userStore: Store<User>
}
```

**Files to modify:**
- `src/types.ts:1-150` (entire file structure)

#### 2.2 Update `src/serverInfo.ts`
**Major changes:**
1. Replace Octokit initialization with Gitbeaker
2. Fetch and cache group ID (GitLab requires numeric IDs for many operations)
3. Update rate limiting strategy (Gitbeaker has built-in rate limiting)

```typescript
import { Gitlab } from '@gitbeaker/rest';

export async function createServerContext(): Promise<ServerContext> {
  const token = process.env.GITLAB_TOKEN;
  const baseUrl = process.env.GITLAB_URL || 'https://gitlab.com';
  const group = process.env.GITLAB_GROUP;
  const timeout = parseInt(process.env.GITLAB_REQUEST_TIMEOUT || '30000');

  if (!token) throw new Error('GITLAB_TOKEN environment variable is required');
  if (!group) throw new Error('GITLAB_GROUP environment variable is required');

  // Initialize Gitbeaker client
  const gitbeaker = new Gitlab({
    host: baseUrl,
    token: token,
    requestTimeout: timeout
  });

  // Fetch group information to get numeric ID
  const groupInfo = await gitbeaker.Groups.show(group);
  const groupId = groupInfo.id;

  // Initialize user store
  const userStore = new Store<User>(async () => {
    const members = await gitbeaker.GroupMembers.all(groupId);
    return members.map(member => ({
      id: member.id,
      username: member.username,
      email: member.email || null,
      fullName: member.name || null
    }));
  });

  return {
    gitbeaker,
    group,
    groupId,
    baseUrl,
    userStore
  };
}
```

**Files to modify:**
- `src/serverInfo.ts:1-80`

---

### **Phase 3: API Tools Refactoring**

#### 3.1 `find_repos` → `find_projects`
**File**: `src/apis/findRepos.ts` → `src/apis/findProjects.ts`

**API Change:**
```typescript
// GitHub: octokit.search.repos({ q: `${searchTerm} org:${org}` })
// GitLab: gitbeaker.Groups.projects(groupId, { search: searchTerm })

export const findProjects = createApiFactory({
  name: 'find_projects',
  description: 'Search for projects by name in the configured GitLab group',

  inputSchema: z.object({
    searchTerm: z.string().describe('Search term for matching projects')
  }),

  outputSchema: z.object({
    results: z.array(z.object({
      name: z.string(),
      description: z.string(),
      url: z.string()
    }))
  }),

  handler: async ({ searchTerm }, context) => {
    const projects = await context.gitbeaker.Groups.projects(
      context.groupId,
      {
        search: searchTerm,
        simple: true,
        include_subgroups: true  // Search in nested groups
      }
    );

    return {
      results: projects.map(p => ({
        name: p.path_with_namespace,  // e.g., "group/subgroup/project"
        description: p.description || '',
        url: p.web_url
      }))
    };
  }
});
```

**Complexity**: Low
**Files to create**: `src/apis/findProjects.ts`
**Files to delete**: `src/apis/findRepos.ts`

---

#### 3.2 `get_users` → `get_members`
**File**: `src/apis/getUsers.ts` → `src/apis/getMembers.ts`

**API Change:**
```typescript
// GitHub: octokit.rest.orgs.listMembers({ org })
// GitLab: gitbeaker.GroupMembers.all(groupId)

export const getMembers = createApiFactory({
  name: 'get_members',
  description: 'Retrieve all members of the configured GitLab group',

  inputSchema: z.object({}),

  outputSchema: z.object({
    results: z.array(UserSchema)
  }),

  handler: async (_, context) => {
    const users = await context.userStore.get();
    return { results: users };
  }
});
```

**Complexity**: Low
**Files to create**: `src/apis/getMembers.ts`
**Files to delete**: `src/apis/getUsers.ts`

---

#### 3.3 `search_repo_code` → `search_project_code`
**File**: `src/apis/searchRepoCode.ts` → `src/apis/searchProjectCode.ts`

**API Change:**
```typescript
// GitHub: octokit.search.code({ q: `${searchTerm} repo:${owner}/${repo}` })
// GitLab: gitbeaker.Search.all('projects', projectId, 'blobs', searchTerm)

export const searchProjectCode = createApiFactory({
  name: 'search_project_code',
  description: 'Search for code within a specific GitLab project',

  inputSchema: z.object({
    project: z.string().describe('Project path (group/project) or ID'),
    searchTerm: z.string().describe('Code to search for')
  }),

  outputSchema: z.object({
    project: z.object({
      name: z.string(),
      description: z.string(),
      url: z.string()
    }),
    results: z.array(z.object({
      path: z.string(),
      url: z.string(),
      snippets: z.array(z.object({
        fragment: z.string(),
        startline: z.number()
      }))
    })),
    total_count: z.number()
  }),

  handler: async ({ project, searchTerm }, context) => {
    // Get project info first
    const projectInfo = await context.gitbeaker.Projects.show(project);

    // Search code blobs
    const results = await context.gitbeaker.Search.all(
      'projects',
      projectInfo.id,
      'blobs',
      searchTerm
    );

    return {
      project: {
        name: projectInfo.path_with_namespace,
        description: projectInfo.description || '',
        url: projectInfo.web_url
      },
      results: results.map(r => ({
        path: r.path,
        url: `${projectInfo.web_url}/-/blob/${r.ref}/${r.path}`,
        snippets: [{
          fragment: r.data,
          startline: r.startline
        }]
      })),
      total_count: results.length
    };
  }
});
```

**Complexity**: Medium
**Notes**:
- GitLab returns `startline` directly (no indices array like GitHub)
- May require Advanced Search to be enabled on self-hosted instance
- Should add error handling if Advanced Search is not available

**Files to create**: `src/apis/searchProjectCode.ts`
**Files to delete**: `src/apis/searchRepoCode.ts`

---

#### 3.4 `get_recent_prs_involving_user` → `get_recent_mrs_involving_user`
**File**: `src/apis/getRecentPRsInvolvingUser.ts` → `src/apis/getRecentMRsInvolvingUser.ts`

**API Change:**
```typescript
// GitHub: octokit.rest.search.issuesAndPullRequests({ q: `involves:${user}...` })
// GitLab: Multiple queries needed:
//   1. gitbeaker.MergeRequests.all({ authorUsername: user })
//   2. gitbeaker.MergeRequests.all({ reviewerUsername: user })
//   3. Merge and deduplicate results

export const getRecentMRsInvolvingUser = createApiFactory({
  name: 'get_recent_mrs_involving_user',
  description: 'Get recent merge requests involving a user',

  inputSchema: z.object({
    username: z.string(),
    since: z.string().optional(),
    includeAllCommits: z.boolean().optional()
  }),

  outputSchema: z.object({
    results: z.array(MergeRequestSchema)
  }),

  handler: async ({ username, since, includeAllCommits }, context) => {
    const sinceDate = since || getDateDaysAgo(7);

    // GitLab requires separate queries for authored and assigned
    const [authoredMRs, assignedMRs] = await Promise.all([
      context.gitbeaker.MergeRequests.all({
        scope: 'all',
        authorUsername: username,
        updatedAfter: sinceDate,
        // Filter to group projects only (if possible)
      }),
      context.gitbeaker.MergeRequests.all({
        scope: 'all',
        assigneeUsername: username,
        updatedAfter: sinceDate
      })
    ]);

    // Merge and deduplicate by iid
    const allMRs = [...authoredMRs, ...assignedMRs];
    const uniqueMRs = Array.from(
      new Map(allMRs.map(mr => [mr.iid, mr])).values()
    );

    // Optionally fetch commits for each MR
    const results = await Promise.all(
      uniqueMRs.map(async (mr) => {
        let commits = null;
        if (includeAllCommits) {
          commits = await context.gitbeaker.MergeRequests.commits(
            mr.project_id,
            mr.iid
          );
        }

        return transformMergeRequest(mr, commits);
      })
    );

    return { results };
  }
});
```

**Complexity**: Medium
**Challenges**:
- GitLab doesn't have a single "involves" query like GitHub
- Need to query authored + assigned + reviewer separately and merge
- GitLab doesn't have a built-in way to filter by group in MergeRequests.all()
- May need client-side filtering to include only group projects

**Files to create**: `src/apis/getRecentMRsInvolvingUser.ts`
**Files to delete**: `src/apis/getRecentPRsInvolvingUser.ts`

---

#### 3.5 `get_pull_request` → `get_merge_request`
**File**: `src/apis/getPullRequest.ts` → `src/apis/getMergeRequest.ts`

**API Change:**
```typescript
// GitHub: octokit.rest.pulls.get({ owner, repo, pull_number })
//         octokit.rest.pulls.listReviewComments({ owner, repo, pull_number })
// GitLab: gitbeaker.MergeRequests.show(projectId, iid)
//         gitbeaker.MergeRequestDiscussions.all(projectId, iid)

export const getMergeRequest = createApiFactory({
  name: 'get_merge_request',
  description: 'Fetch detailed information about a merge request',

  inputSchema: z.object({
    url: z.string().nullable(),
    mergeRequestIid: z.number().nullable(),
    project: z.string().nullable(),
    includeCommits: z.boolean().default(true),
    includeComments: z.boolean().default(true)
  }),

  outputSchema: z.object({
    result: MergeRequestWithCommentsSchema
  }),

  handler: async (input, context) => {
    // Parse URL or use provided project + iid
    const { projectPath, iid } = input.url
      ? parseMergeRequestURL(input.url)
      : { projectPath: input.project, iid: input.mergeRequestIid };

    if (!projectPath || !iid) {
      throw new Error('Must provide either url or (project + mergeRequestIid)');
    }

    // Fetch MR details
    const mr = await context.gitbeaker.MergeRequests.show(projectPath, iid);

    // Fetch commits if requested
    let commits = null;
    if (input.includeCommits) {
      commits = await context.gitbeaker.MergeRequests.commits(
        mr.project_id,
        iid
      );
    }

    // Fetch discussions (comments) if requested
    let discussions = null;
    let involvedUsers = null;
    if (input.includeComments) {
      discussions = await context.gitbeaker.MergeRequestDiscussions.all(
        mr.project_id,
        iid
      );

      // Extract unique user IDs from discussions
      const userIds = new Set(
        discussions.flatMap(d => d.notes.map(n => n.author.id))
      );
      involvedUsers = await Promise.all(
        Array.from(userIds).map(id =>
          context.userStore.find(u => u.id === id)
        )
      );
    }

    return {
      result: transformMergeRequestWithComments(mr, commits, discussions, involvedUsers)
    };
  }
});
```

**Complexity**: Medium
**Notes**:
- GitLab uses `Discussions` API which is more structured than GitHub's comments
- Each discussion can have multiple notes (threaded)
- Need to parse GitLab MR URLs (format: `https://gitlab.com/group/project/-/merge_requests/123`)

**Files to create**: `src/apis/getMergeRequest.ts`
**Files to delete**: `src/apis/getPullRequest.ts`

---

#### 3.6 `get_recent_commits` → `get_recent_commits`
**File**: `src/apis/getRecentCommits.ts` (modify in place)

**API Change:**
```typescript
// GitHub: octokit.rest.search.commits({ q: `author:${user} ...` })
// GitLab: Must fetch all projects, then query commits per project
//         No cross-project commit search in GitLab API

export const getRecentCommits = createApiFactory({
  name: 'get_recent_commits',
  description: 'Get recent commits by a user across all group projects',

  inputSchema: z.object({
    username: z.string(),
    since: z.string().optional()
  }),

  outputSchema: z.object({
    results: z.array(CommitSchema)
  }),

  handler: async ({ username, since }, context) => {
    const sinceDate = since || getDateDaysAgo(7);

    // Step 1: Get all projects in group
    const projects = await context.gitbeaker.Groups.projects(
      context.groupId,
      {
        simple: true,
        include_subgroups: true,
        per_page: 100
      }
    );

    // Step 2: Fetch commits from each project (in parallel)
    const allCommits = await Promise.all(
      projects.map(async (project) => {
        try {
          const commits = await context.gitbeaker.Commits.all(
            project.id,
            {
              since: sinceDate,
              all: true  // All branches
            }
          );

          // Filter by author username (client-side)
          return commits
            .filter(c => c.author_name === username || c.author_email?.includes(username))
            .map(c => ({
              author: c.author_name,
              date: c.authored_date,
              message: c.message,
              project: project.path_with_namespace,
              sha: c.id,
              url: c.web_url
            }));
        } catch (error) {
          // Skip projects with errors (permissions, empty repos, etc.)
          return [];
        }
      })
    );

    // Flatten and sort by date
    const results = allCommits
      .flat()
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());

    return { results };
  }
});
```

**Complexity**: Medium-High
**Challenges**:
- GitLab has no cross-project commit search
- Must iterate through all projects in group
- Performance concern: N API calls (one per project)
- Consider adding pagination/limits to avoid timeout
- Client-side filtering by author name/email

**Files to modify**: `src/apis/getRecentCommits.ts`

---

### **Phase 4: Utility Functions**

#### 4.1 Create `src/util/parseMergeRequestURL.ts`
Replaces `parsePullRequestURL.ts`

```typescript
// GitHub URL: https://github.com/owner/repo/pull/123
// GitLab URL: https://gitlab.com/group/project/-/merge_requests/123

export function parseMergeRequestURL(url: string): {
  projectPath: string;
  iid: number;
} {
  const match = url.match(/^https?:\/\/[^\/]+\/(.+)\/-\/merge_requests\/(\d+)/);
  if (!match) {
    throw new Error('Invalid GitLab merge request URL');
  }

  return {
    projectPath: match[1],  // e.g., "group/subgroup/project"
    iid: parseInt(match[2])
  };
}
```

**Files to create**: `src/util/parseMergeRequestURL.ts`
**Files to delete**: `src/util/parsePullRequestURL.ts`

#### 4.2 Update `src/util/getUsers.ts` → `src/util/getMembers.ts`
Adapt to use Gitbeaker API

**Files to create**: `src/util/getMembers.ts`
**Files to delete**: `src/util/getUsers.ts`

#### 4.3 Update `src/util/getCommits.ts`
Modify to work with GitLab Projects API

**Files to modify**: `src/util/getCommits.ts`

#### 4.4 Update `src/util/getPullRequestComments.ts` → `src/util/getMergeRequestDiscussions.ts`
Adapt to use GitLab Discussions API

**Files to create**: `src/util/getMergeRequestDiscussions.ts`
**Files to delete**: `src/util/getPullRequestComments.ts`

---

### **Phase 5: Documentation Updates**

#### 5.1 Update `README.md`
- Replace all GitHub references with GitLab
- Update setup instructions for self-hosted GitLab
- Update environment variable documentation
- Add note about Advanced Search requirements for code search
- Update examples with GitLab terminology

#### 5.2 Update `CLAUDE.md`
- Update project title
- Add GitLab-specific development notes

#### 5.3 Update `package.json`
- Change package name: `@tigerdata/tiger-gl-mcp-server`
- Update description
- Update repository URLs if applicable

---

## ⚠️ Risk Assessment

### High Risk Areas

1. **Commit Search Performance**
   - **Issue**: No cross-project commit search in GitLab
   - **Impact**: Must query each project individually
   - **Mitigation**:
     - Add request parallelization
     - Implement result caching
     - Add configurable limits (max projects to search)
     - Consider storing project list in cache

2. **Advanced Search Requirement**
   - **Issue**: Code search requires Advanced Search (premium feature or manual setup)
   - **Impact**: May not work on all self-hosted instances
   - **Mitigation**:
     - Add clear error messages when feature unavailable
     - Provide documentation on enabling Advanced Search
     - Consider fallback to basic project file listing + grep

3. **"Involves User" Query**
   - **Issue**: No equivalent to GitHub's "involves:" query
   - **Impact**: Must combine multiple queries (author, assignee, reviewer)
   - **Mitigation**:
     - Make multiple parallel queries
     - Deduplicate results properly
     - May miss some edge cases (e.g., mentioned in comments)

### Medium Risk Areas

4. **Group-Scoped Queries**
   - **Issue**: Some GitLab APIs don't natively filter by group
   - **Impact**: May return results from outside the configured group
   - **Mitigation**: Client-side filtering by project membership

5. **Rate Limiting Differences**
   - **Issue**: GitLab has different rate limits than GitHub
   - **Impact**: May hit limits more frequently with multi-query approaches
   - **Mitigation**: Use Gitbeaker's built-in rate limiting, add retry logic

6. **Authentication Scopes**
   - **Issue**: GitLab token scopes are broader than GitHub's granular scopes
   - **Impact**: May require more permissions than necessary
   - **Mitigation**: Document minimum required scopes, use `read_api` when possible

### Low Risk Areas

7. **Data Model Differences**
   - **Issue**: Field name differences (e.g., `iid` vs `number`, `web_url` vs `url`)
   - **Impact**: Need transformation layer
   - **Mitigation**: Create clear mapping functions

---

## 🧪 Testing Strategy

### 1. Unit Tests
- Test each API tool independently
- Mock Gitbeaker client responses
- Test error handling for missing Advanced Search

### 2. Integration Tests
- Test against a real self-hosted GitLab instance
- Test with GitLab.com for comparison
- Verify all tools work with nested groups

### 3. Performance Tests
- Benchmark commit search across large groups (100+ projects)
- Test rate limiting behavior
- Measure response times vs GitHub version

### 4. Edge Cases
- Empty groups
- Projects with no commits
- Users with no permissions
- Nested groups (groups within groups)
- Private vs public projects
- Merge requests in various states (opened, closed, merged, locked)

---

## 📋 Implementation Checklist

### Dependencies & Configuration
- [ ] Install `@gitbeaker/rest`
- [ ] Remove `@octokit/rest` and `@octokit/plugin-throttling`
- [ ] Update `.env.sample` with GitLab variables
- [ ] Update `package.json` metadata

### Core Infrastructure
- [ ] Refactor `src/types.ts` (rename PR → MR, add GitLab-specific fields)
- [ ] Refactor `src/serverInfo.ts` (Octokit → Gitbeaker initialization)
- [ ] Update `ServerContext` interface

### API Tools (6 tools total)
- [ ] `find_repos` → `find_projects`
- [ ] `get_users` → `get_members`
- [ ] `search_repo_code` → `search_project_code`
- [ ] `get_recent_prs_involving_user` → `get_recent_mrs_involving_user`
- [ ] `get_pull_request` → `get_merge_request`
- [ ] `get_recent_commits` (heavy refactor for GitLab)

### Utility Functions
- [ ] Create `parseMergeRequestURL.ts`
- [ ] Update `getUsers.ts` → `getMembers.ts`
- [ ] Update `getCommits.ts`
- [ ] Update `getPullRequestComments.ts` → `getMergeRequestDiscussions.ts`

### API Exports
- [ ] Update `src/apis/index.ts` to export new tool names

### Documentation
- [ ] Update `README.md`
- [ ] Update `CLAUDE.md`
- [ ] Add migration guide (for users switching from GitHub version)
- [ ] Document Advanced Search requirements
- [ ] Document self-hosted setup instructions

### Testing
- [ ] Set up test GitLab instance or use GitLab.com
- [ ] Create test group with sample projects
- [ ] Test each tool end-to-end
- [ ] Test error scenarios
- [ ] Performance testing with large groups

---

## 🎯 Estimated Effort

| Phase | Estimated Time | Complexity |
|-------|----------------|------------|
| Phase 1: Dependencies | 1 hour | Low |
| Phase 2: Core Infrastructure | 4 hours | Medium |
| Phase 3: API Tools | 12-16 hours | Medium-High |
| Phase 4: Utilities | 3 hours | Medium |
| Phase 5: Documentation | 2 hours | Low |
| Testing & Bug Fixes | 6-8 hours | Medium |
| **Total** | **28-34 hours** | **Medium-High** |

---

## 🚀 Recommended Implementation Order

1. **Phase 1** (Dependencies) - Foundation
2. **Phase 2** (Core Infrastructure) - Critical path
3. **Phase 3.1** (`find_projects`) - Simplest tool, good for validation
4. **Phase 3.2** (`get_members`) - Simple, validates user handling
5. **Phase 3.5** (`get_merge_request`) - Core functionality
6. **Phase 3.3** (`search_project_code`) - Test Advanced Search requirements
7. **Phase 3.4** (`get_recent_mrs_involving_user`) - Complex queries
8. **Phase 3.6** (`get_recent_commits`) - Most complex, requires iteration
9. **Phase 4** (Utilities) - As needed during Phase 3
10. **Phase 5** (Documentation) - Final polish

---

## 📚 Key GitLab API Documentation References

- **Gitbeaker GitHub**: https://github.com/jdalrymple/gitbeaker
- **Gitbeaker NPM**: https://www.npmjs.com/package/@gitbeaker/rest
- **GitLab REST API Docs**: https://docs.gitlab.com/ee/api/
- **Groups API**: https://docs.gitlab.com/ee/api/groups.html
- **Projects API**: https://docs.gitlab.com/ee/api/projects.html
- **Merge Requests API**: https://docs.gitlab.com/ee/api/merge_requests.html
- **Discussions API**: https://docs.gitlab.com/ee/api/discussions.html
- **Search API**: https://docs.gitlab.com/ee/api/search.html
- **Commits API**: https://docs.gitlab.com/ee/api/commits.html

---

## ✅ Success Criteria

The refactoring will be considered successful when:

1. ✅ All 6 tools are functional with GitLab API
2. ✅ Server connects to self-hosted GitLab instances
3. ✅ All tests pass
4. ✅ Documentation is complete and accurate
5. ✅ Performance is acceptable (< 5s for most queries)
6. ✅ Error handling is robust
7. ✅ Code follows existing style guidelines (CLAUDE.md)

---

This comprehensive plan provides a clear roadmap for converting the GitHub MCP Server to support self-hosted GitLab instances while preserving all functionality. The main challenges are handling GitLab's different query patterns (especially for commits and "involving user" searches) and ensuring compatibility with self-hosted instances that may not have Advanced Search enabled.
