import { useMemo, useState } from 'react';
import { Download } from 'lucide-react';
import { downloadText } from '../../lib/utils';
import {
  Button,
  Checkbox,
  CopyButton,
  Field,
  Input,
  Select,
  Textarea,
  ToolActions,
  ToolPage,
  useToolStatus,
  cn,
} from '../shared/kit';


type Semver = {
  major: number;
  minor: number;
  patch: number;
  prerelease: Array<number | string>;
  build: string[];
};

const SEMVER_RE =
  /^v?(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?(?:\+([0-9a-zA-Z-]+(?:\.[0-9a-zA-Z-]+)*))?$/;

function parseSemver(input: string): Semver | null {
  const m = input.trim().match(SEMVER_RE);
  return m
    ? {
        major: +m[1],
        minor: +m[2],
        patch: +m[3],
        prerelease: m[4] ? m[4].split('.').map((p) => (/^\d+$/.test(p) ? +p : p)) : [],
        build: m[5] ? m[5].split('.') : [],
      }
    : null;
}

const formatSemver = (v: Semver): string =>
  `${v.major}.${v.minor}.${v.patch}${v.prerelease.length ? `-${v.prerelease.join('.')}` : ''}${v.build.length ? `+${v.build.join('.')}` : ''}`;

function compareSemver(a: Semver, b: Semver): number {
  for (const key of ['major', 'minor', 'patch'] as const) {
    if (a[key] !== b[key]) return a[key] < b[key] ? -1 : 1;
  }
  if (!a.prerelease.length || !b.prerelease.length) {
    return a.prerelease.length === b.prerelease.length ? 0 : a.prerelease.length ? -1 : 1;
  }
  for (let i = 0; i < Math.max(a.prerelease.length, b.prerelease.length); i++) {
    const [x, y] = [a.prerelease[i], b.prerelease[i]];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    if (x !== y) {
      if (typeof x === 'number' && typeof y === 'number') return x < y ? -1 : 1;
      if (typeof x === 'number') return -1;
      if (typeof y === 'number') return 1;
      return x < y ? -1 : 1;
    }
  }
  return 0;
}

type BumpKind = 'major' | 'minor' | 'patch' | 'premajor' | 'preminor' | 'prepatch' | 'prerelease';

function bumpSemver(v: Semver, kind: BumpKind, preId = 'beta'): Semver {
  const base: Semver = { ...v, prerelease: [], build: [] };
  switch (kind) {
    case 'major':
      return v.prerelease.length && v.minor === 0 && v.patch === 0
        ? base
        : { ...base, major: v.major + 1, minor: 0, patch: 0 };
    case 'minor':
      return v.prerelease.length && v.patch === 0 ? base : { ...base, minor: v.minor + 1, patch: 0 };
    case 'patch':
      return v.prerelease.length ? base : { ...base, patch: v.patch + 1 };
    case 'premajor':
      return { ...base, major: v.major + 1, minor: 0, patch: 0, prerelease: [preId, 0] };
    case 'preminor':
      return { ...base, minor: v.minor + 1, patch: 0, prerelease: [preId, 0] };
    case 'prepatch':
      return { ...base, patch: v.patch + 1, prerelease: [preId, 0] };
    case 'prerelease': {
      if (!v.prerelease.length) return { ...base, patch: v.patch + 1, prerelease: [preId, 0] };
      const next = [...v.prerelease];
      const last = next[next.length - 1];
      if (typeof last === 'number') next[next.length - 1] = last + 1;
      else next.push(0);
      if (next[0] !== preId && typeof next[0] === 'string') return { ...base, prerelease: [preId, 0] };
      return { ...base, prerelease: next };
    }
  }
}

function satisfiesRange(version: string, range: string): boolean {
  const v = parseSemver(version);
  if (!v) return false;
  return range.split('||').some((part) => {
    const clause = part.trim();
    if (
      v.prerelease.length &&
      !clause.split(/\s+/).some((token) => {
        const p = parseSemver(token.replace(/^(\^|~|>=|<=|>|<|=)/, ''));
        return (
          !!p &&
          p.prerelease.length > 0 &&
          p.major === v.major &&
          p.minor === v.minor &&
          p.patch === v.patch
        );
      })
    ) {
      return false;
    }
    if (!clause || clause === '*' || clause === 'x') return !v.prerelease.length;
    const hyphen = clause.match(/^(\S+)\s+-\s+(\S+)$/);
    if (hyphen) return testComparator(v, '>=', hyphen[1]) && testComparator(v, '<=', hyphen[2]);
    return clause.split(/\s+/).every((token) => {
      const m = token.match(/^(\^|~|>=|<=|>|<|=)?v?(.+)$/);
      if (!m) return false;
      const [, op = '', raw] = m;
      const parts = raw.split(/[.-]/)[0] !== undefined ? raw.split('.') : [];
      const isWild = (s: string | undefined) => s === undefined || s === 'x' || s === 'X' || s === '*';
      if (isWild(parts[0])) return true;
      const major = Number(parts[0]);
      const minor = isWild(parts[1]) ? NaN : Number(parts[1]);
      const patch = isWild(parts[2]) ? NaN : Number(parts[2]?.split(/[-+]/)[0]);
      const target = parseSemver(raw) ?? {
        major,
        minor: minor || 0,
        patch: patch || 0,
        prerelease: [],
        build: [],
      };
      if (op === '^') {
        const upper =
          major > 0 || Number.isNaN(minor)
            ? `${major + 1}.0.0`
            : minor > 0 || Number.isNaN(patch)
              ? `0.${minor + 1}.0`
              : `0.0.${patch + 1}`;
        return compareSemver(v, target) >= 0 && 0 > compareSemver(v, parseSemver(upper)!);
      }
      if (op === '~' || Number.isNaN(minor) || Number.isNaN(patch)) {
        const upper = Number.isNaN(minor) ? `${major + 1}.0.0` : `${major}.${minor + 1}.0`;
        if (!op || op === '~' || op === '=') {
          return compareSemver(v, target) >= 0 && 0 > compareSemver(v, parseSemver(upper)!);
        }
      }
      return testComparator(v, op || '=', formatSemver(target));
    });
  });
}

function testComparator(v: Semver, op: string, raw: string): boolean {
  const target =
    parseSemver(raw) ??
    parseSemver(`${raw}.0`.replace(/^(\d+\.\d+)\.0\.0$/, '$1.0')) ??
    parseSemver(`${raw}.0.0`);
  if (!target) return false;
  const cmp = compareSemver(v, target);
  return op === '>'
    ? cmp > 0
    : op === '>='
      ? cmp >= 0
      : op === '<'
        ? cmp < 0
        : op === '<='
          ? cmp <= 0
          : cmp === 0;
}


function OutputCard({ label, text, file }: { label: string; text: string; file?: string }) {
  return (
    <section className="card flex min-w-0 flex-col gap-2 p-4">
      <div className="flex items-center gap-2">
        <span className="label">{label}</span>
        <span className="ml-auto flex gap-2">
          {file && (
            <Button size="sm" variant="secondary" icon={Download} onClick={() => downloadText(text, file)}>
              {file}
            </Button>
          )}
          <CopyButton text={text} />
        </span>
      </div>
      <pre className="max-h-[520px] overflow-auto rounded-md border border-[var(--edge)] bg-[var(--field)] p-3 font-mono text-[13px] leading-relaxed whitespace-pre-wrap">
        {text}
      </pre>
    </section>
  );
}


const GITIGNORE_TEMPLATES: Record<string, { label: string; lines: string[] }> = {
  node: {
    label: 'Node.js',
    lines: [
      'node_modules/',
      'npm-debug.log*',
      'yarn-debug.log*',
      'yarn-error.log*',
      'pnpm-debug.log*',
      '.pnpm-store/',
      '.npm/',
      '.yarn/cache',
      '.eslintcache',
      '*.tsbuildinfo',
      'coverage/',
      '.env',
      '.env*.local',
      'dist/',
    ],
  },
  nextjs: { label: 'Next.js', lines: ['.next/', 'out/', 'next-env.d.ts', '.vercel', '*.pem'] },
  react: { label: 'React (Vite / CRA)', lines: ['build/', 'dist/', 'dist-ssr/', '*.local'] },
  python: {
    label: 'Python',
    lines: [
      '__pycache__/',
      '*.py[cod]',
      '*$py.class',
      '*.so',
      '.Python',
      'build/',
      'dist/',
      '*.egg-info/',
      '.eggs/',
      '.venv/',
      'venv/',
      'env/',
      '.pytest_cache/',
      '.mypy_cache/',
      '.ruff_cache/',
      '.coverage',
      'htmlcov/',
      '.ipynb_checkpoints',
      '.env',
    ],
  },
  go: {
    label: 'Go',
    lines: [
      '*.exe',
      '*.exe~',
      '*.dll',
      '*.so',
      '*.dylib',
      '*.test',
      '*.out',
      'go.work',
      'go.work.sum',
      'vendor/',
      'bin/',
    ],
  },
  rust: { label: 'Rust', lines: ['target/', '**/*.rs.bk', '*.pdb'] },
  java: {
    label: 'Java / Gradle / Maven',
    lines: [
      '*.class',
      '*.jar',
      '*.war',
      '*.ear',
      '*.log',
      'target/',
      '.gradle/',
      'build/',
      '!gradle/wrapper/gradle-wrapper.jar',
      '.mvn/wrapper/maven-wrapper.jar',
      'hs_err_pid*',
    ],
  },
  dotnet: { label: '.NET', lines: ['bin/', 'obj/', '*.user', '*.suo', '.vs/', '*.nupkg', 'TestResults/'] },
  ruby: {
    label: 'Ruby / Rails',
    lines: [
      '*.gem',
      '.bundle/',
      'vendor/bundle',
      'log/*.log',
      'tmp/',
      'coverage/',
      '.byebug_history',
      '/storage/*',
      '/public/assets',
    ],
  },
  php: { label: 'PHP / Composer', lines: ['vendor/', 'composer.phar', '.phpunit.result.cache', '.env'] },
  swift: {
    label: 'Swift / Xcode',
    lines: [
      'build/',
      'DerivedData/',
      '*.xcuserstate',
      'xcuserdata/',
      '*.ipa',
      '*.dSYM.zip',
      '*.dSYM',
      '.build/',
      'Pods/',
      'Carthage/Build/',
    ],
  },
  android: {
    label: 'Android',
    lines: [
      '*.apk',
      '*.aab',
      '*.ap_',
      '.gradle/',
      'local.properties',
      'build/',
      'captures/',
      '.externalNativeBuild',
      '.cxx/',
      '*.keystore',
    ],
  },
  terraform: {
    label: 'Terraform',
    lines: ['**/.terraform/*', '*.tfstate', '*.tfstate.*', 'crash.log', '*.tfvars', 'override.tf', '.terraformrc'],
  },
  docker: { label: 'Docker', lines: ['.docker/', 'docker-compose.override.yml'] },
  macos: {
    label: 'macOS',
    lines: ['.DS_Store', '.AppleDouble', '.LSOverride', '._*', '.Spotlight-V100', '.Trashes', '.fseventsd'],
  },
  windows: { label: 'Windows', lines: ['Thumbs.db', 'ehthumbs.db', 'Desktop.ini', '$RECYCLE.BIN/', '*.lnk'] },
  linux: { label: 'Linux', lines: ['*~', '.fuse_hidden*', '.directory', '.Trash-*', '.nfs*'] },
  vscode: {
    label: 'VS Code',
    lines: [
      '.vscode/*',
      '!.vscode/settings.json',
      '!.vscode/tasks.json',
      '!.vscode/launch.json',
      '!.vscode/extensions.json',
      '*.code-workspace',
      '.history/',
    ],
  },
  jetbrains: { label: 'JetBrains IDEs', lines: ['.idea/', '*.iml', '*.iws', 'out/', '.idea_modules/'] },
  vim: { label: 'Vim / Emacs', lines: ['*.swp', '*.swo', 'Session.vim', '*~', '\\#*\\#', '.\\#*'] },
};

function buildGitignore(selected: string[], custom = ''): string {
  const seen = new Set<string>();
  const blocks = selected
    .filter((id) => GITIGNORE_TEMPLATES[id])
    .map((id) => {
      const lines = GITIGNORE_TEMPLATES[id].lines.filter((line) => {
        if (seen.has(line)) return false;
        seen.add(line);
        return true;
      });
      return lines.length ? `# ${GITIGNORE_TEMPLATES[id].label}\n${lines.join('\n')}` : '';
    })
    .filter(Boolean);
  if (custom.trim()) blocks.push(`# Custom\n${custom.trim()}`);
  return blocks.join('\n\n') + '\n';
}

function GitignoreGenerator() {
  const [selected, setSelected] = useState(['node', 'nextjs', 'macos', 'vscode']);
  const [custom, setCustom] = useState('');
  const text = buildGitignore(selected, custom);
  useToolStatus(
    `${selected.length} templates · ${text.split('\n').filter((l) => l && !l.startsWith('#')).length} rules`,
  );
  return (
    <ToolPage wide>
      <ToolActions>
        <Button variant="primary" icon={Download} onClick={() => downloadText(text, '.gitignore')}>
          Download .gitignore
        </Button>
      </ToolActions>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <section className="card flex flex-col gap-3 p-4">
          <span className="label">Templates</span>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(GITIGNORE_TEMPLATES).map(([id, tpl]) => (
              <button
                key={id}
                type="button"
                aria-pressed={selected.includes(id)}
                onClick={() =>
                  setSelected(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id])
                }
                className={cn('chip', selected.includes(id) && 'chip-on')}
              >
                {tpl.label}
              </button>
            ))}
          </div>
          <Field label="Your own rules">
            {(id) => (
              <Textarea
                id={id}
                rows={4}
                mono
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                placeholder={'*.local.json\n/tmp'}
              />
            )}
          </Field>
        </section>
        <OutputCard label=".gitignore" text={text} />
      </div>
    </ToolPage>
  );
}


const COMMIT_TYPES = [
  { value: 'feat', label: 'feat: a new feature', bump: 'minor' },
  { value: 'fix', label: 'fix: a bug fix', bump: 'patch' },
  { value: 'docs', label: 'docs: documentation only', bump: 'none' },
  { value: 'style', label: 'style: formatting, no code change', bump: 'none' },
  { value: 'refactor', label: 'refactor: neither fix nor feature', bump: 'none' },
  { value: 'perf', label: 'perf: performance improvement', bump: 'patch' },
  { value: 'test', label: 'test: adding or fixing tests', bump: 'none' },
  { value: 'build', label: 'build: build system or dependencies', bump: 'none' },
  { value: 'ci', label: 'ci: CI configuration', bump: 'none' },
  { value: 'chore', label: 'chore: other maintenance', bump: 'none' },
  { value: 'revert', label: 'revert: reverts a previous commit', bump: 'patch' },
];

type CommitState = {
  type: string;
  scope: string;
  subject: string;
  body: string;
  breaking: boolean;
  breakingNote: string;
  issues: string;
};

function buildCommit(s: CommitState): { message: string; warnings: string[] } {
  const warnings: string[] = [];
  const subject = s.subject.trim().replace(/\.$/, '');
  if (!subject) warnings.push('Add a short summary.');
  if (/^[A-Z]/.test(subject)) warnings.push('Conventional style uses a lowercase summary.');
  const header = `${s.type}${s.scope.trim() ? `(${s.scope.trim()})` : ''}${s.breaking ? '!' : ''}: ${subject}`;
  if (header.length > 72) warnings.push(`Header is ${header.length} characters; keep it under 72.`);
  const parts = [header];
  if (s.body.trim()) {
    parts.push(
      s.body
        .trim()
        .split('\n')
        .map((line) => {
          const out: string[] = [];
          let current = '';
          for (const word of line.split(' ')) {
            if ((current + ' ' + word).trim().length > 72 && current) {
              out.push(current);
              current = word;
            } else {
              current = (current ? current + ' ' : '') + word;
            }
          }
          out.push(current);
          return out.join('\n');
        })
        .join('\n'),
    );
  }
  const footers: string[] = [];
  if (s.breaking && s.breakingNote.trim()) footers.push(`BREAKING CHANGE: ${s.breakingNote.trim()}`);
  for (const issue of s.issues.split(/[\s,]+/).filter(Boolean)) {
    footers.push(`Refs: ${issue.startsWith('#') || /^[A-Z]+-\d+$/.test(issue) ? issue : `#${issue}`}`);
  }
  if (footers.length) parts.push(footers.join('\n'));
  return { message: parts.join('\n\n'), warnings };
}

function ConventionalCommit() {
  const [state, setState] = useState<CommitState>({
    type: 'feat',
    scope: '',
    subject: 'add dark mode toggle',
    body: '',
    breaking: false,
    breakingNote: '',
    issues: '',
  });
  const result = buildCommit(state);
  const bump = state.breaking ? 'major' : COMMIT_TYPES.find((t) => t.value === state.type)?.bump;
  useToolStatus(
    result.warnings.length
      ? { text: result.warnings[0], tone: 'error' }
      : `Next release: ${bump === 'none' ? 'no version bump' : `${bump} bump`}`,
  );
  const lines = result.message.split('\n\n');
  const command = `git commit -m ${JSON.stringify(lines[0])}${lines
    .slice(1)
    .map((p) => ` -m ${JSON.stringify(p)}`)
    .join('')}`;
  return (
    <ToolPage wide>
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="card flex flex-col gap-3 p-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Type">
              {(id) => (
                <Select id={id} value={state.type} onChange={(e) => setState({ ...state, type: e.target.value })}>
                  {COMMIT_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>
              )}
            </Field>
            <Field label="Scope (optional)">
              {(id) => (
                <Input
                  id={id}
                  value={state.scope}
                  onChange={(e) => setState({ ...state, scope: e.target.value })}
                  placeholder="api, ui, pdf"
                />
              )}
            </Field>
          </div>
          <Field label="Summary" hint="Imperative, lowercase, no period: “add”, not “added”">
            {(id) => (
              <Input
                id={id}
                value={state.subject}
                onChange={(e) => setState({ ...state, subject: e.target.value })}
              />
            )}
          </Field>
          <Field label="Body (optional)">
            {(id) => (
              <Textarea
                id={id}
                rows={4}
                value={state.body}
                onChange={(e) => setState({ ...state, body: e.target.value })}
                placeholder="Why the change was made…"
              />
            )}
          </Field>
          <Checkbox
            label="Breaking change"
            checked={state.breaking}
            onChange={(breaking) => setState({ ...state, breaking })}
          />
          {state.breaking && (
            <Field label="What breaks">
              {(id) => (
                <Input
                  id={id}
                  value={state.breakingNote}
                  onChange={(e) => setState({ ...state, breakingNote: e.target.value })}
                />
              )}
            </Field>
          )}
          <Field label="Issues (optional)" hint="e.g. 123 ABC-45">
            {(id) => (
              <Input
                id={id}
                value={state.issues}
                onChange={(e) => setState({ ...state, issues: e.target.value })}
              />
            )}
          </Field>
          {result.warnings.length > 0 && (
            <ul className="text-xs font-bold text-danger">
              {result.warnings.map((w) => (
                <li key={w}>• {w}</li>
              ))}
            </ul>
          )}
        </section>
        <div className="flex flex-col gap-4">
          <OutputCard label="Commit message" text={result.message} />
          <OutputCard label="Command" text={command} />
        </div>
      </div>
    </ToolPage>
  );
}


function branchName(type: string, description: string, ticket = '', max = 60): string {
  const slug = description
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  const name = [type, [ticket.trim().toUpperCase().replace(/[^A-Z0-9-]/g, ''), slug].filter(Boolean).join('-')]
    .filter(Boolean)
    .join('/');
  return name.length > max ? name.slice(0, max).replace(/-[^-]*$/, '') : name;
}

function GitBranchName() {
  const [type, setType] = useState('feature');
  const [description, setDescription] = useState('Add password reset email');
  const [ticket, setTicket] = useState('APP-142');
  const result = branchName(type, description, ticket);
  useToolStatus(`${result.length} characters`);
  return (
    <ToolPage wide>
      <section className="card grid gap-3 p-4 md:grid-cols-3">
        <Field label="Type">
          {(id) => (
            <Select id={id} value={type} onChange={(e) => setType(e.target.value)}>
              {['feature', 'fix', 'bugfix', 'hotfix', 'chore', 'docs', 'refactor', 'release', 'experiment', ''].map(
                (t) => (
                  <option key={t} value={t}>
                    {t || '(none)'}
                  </option>
                ),
              )}
            </Select>
          )}
        </Field>
        <Field label="Ticket (optional)">
          {(id) => <Input id={id} value={ticket} onChange={(e) => setTicket(e.target.value)} />}
        </Field>
        <Field label="Description">
          {(id) => <Input id={id} value={description} onChange={(e) => setDescription(e.target.value)} />}
        </Field>
      </section>
      <OutputCard label="Branch name" text={result} />
      <OutputCard label="Command" text={`git switch -c ${result}`} />
    </ToolPage>
  );
}


function SemverTool() {
  const [version, setVersion] = useState('1.4.2');
  const [compareWith, setCompareWith] = useState('1.5.0-rc.1');
  const [range, setRange] = useState('^1.2.0');
  const [preId, setPreId] = useState('beta');
  const parsed = parseSemver(version);
  const other = parseSemver(compareWith);
  useToolStatus(
    parsed
      ? `Valid SemVer${parsed.prerelease.length ? ' (pre-release)' : ''}`
      : { text: 'Not a valid SemVer version (MAJOR.MINOR.PATCH)', tone: 'error' },
  );
  const bumps: BumpKind[] = ['major', 'minor', 'patch', 'premajor', 'preminor', 'prepatch', 'prerelease'];
  return (
    <ToolPage wide>
      <section className="card grid gap-3 p-4 md:grid-cols-3">
        <Field label="Version">
          {(id) => (
            <Input
              id={id}
              value={version}
              onChange={(e) => setVersion(e.target.value)}
              className="font-mono"
              aria-invalid={!parsed}
            />
          )}
        </Field>
        <Field label="Compare with">
          {(id) => (
            <Input
              id={id}
              value={compareWith}
              onChange={(e) => setCompareWith(e.target.value)}
              className="font-mono"
            />
          )}
        </Field>
        <Field label="Range" hint="^ ~ >= < x || and hyphen ranges">
          {(id) => (
            <Input id={id} value={range} onChange={(e) => setRange(e.target.value)} className="font-mono" />
          )}
        </Field>
      </section>
      {parsed && (
        <div className="grid gap-4 lg:grid-cols-3">
          <section className="card p-4">
            <span className="label">Parts</span>
            <dl className="mt-2 grid grid-cols-[110px_1fr] gap-y-1 font-mono text-[14px]">
              <dt>major</dt>
              <dd className="font-black">{parsed.major}</dd>
              <dt>minor</dt>
              <dd className="font-black">{parsed.minor}</dd>
              <dt>patch</dt>
              <dd className="font-black">{parsed.patch}</dd>
              <dt>pre-release</dt>
              <dd>{parsed.prerelease.join('.') || '-'}</dd>
              <dt>build</dt>
              <dd>{parsed.build.join('.') || '-'}</dd>
            </dl>
          </section>
          <section className="card p-4">
            <div className="flex items-center gap-2">
              <span className="label">Next version</span>
              <Input
                aria-label="Pre-release id"
                value={preId}
                onChange={(e) => setPreId(e.target.value.replace(/[^0-9A-Za-z-]/g, ''))}
                className="ml-auto h-7 w-24 font-mono text-xs"
              />
            </div>
            <ul className="mt-2 flex flex-col gap-1">
              {bumps.map((kind) => {
                const next = formatSemver(bumpSemver(parsed, kind, preId || 'beta'));
                return (
                  <li key={kind} className="flex items-center gap-2 font-mono text-[13px]">
                    <span className="w-24 text-secondary">{kind}</span>
                    <b>{next}</b>
                    <span className="ml-auto">
                      <CopyButton iconOnly size="xs" text={next} />
                    </span>
                  </li>
                );
              })}
            </ul>
          </section>
          <section className="card flex flex-col gap-3 p-4">
            <div>
              <span className="label">Comparison</span>
              <p className="mt-1 font-mono text-[18px] font-black">
                {other
                  ? `${formatSemver(parsed)} ${['<', '=', '>'][compareSemver(parsed, other) + 1]} ${formatSemver(other)}`
                  : 'Enter a valid version to compare'}
              </p>
            </div>
            <div>
              <span className="label">Range check</span>
              <p
                className={cn(
                  'mt-1 inline-block rounded-md border border-[var(--edge)] px-2 py-0.5 font-mono font-black text-[#111]',
                  satisfiesRange(version, range) ? 'bg-[var(--mint)]' : 'bg-[var(--coral)]',
                )}
              >
                {satisfiesRange(version, range) ? 'satisfies' : 'does not satisfy'} {range}
              </p>
              {parsed.prerelease.length > 0 && (
                <p className="mt-1 text-xs text-secondary">
                  Like npm, pre-releases only match ranges that mention the same pre-release tuple.
                </p>
              )}
            </div>
          </section>
        </div>
      )}
    </ToolPage>
  );
}


type GithubParts = {
  owner: string;
  repo: string;
  kind: string;
  ref?: string;
  path?: string;
  number?: number;
  links: Array<{ label: string; url: string }>;
};

function parseGithubUrl(input: string): GithubParts {
  const cleaned = input.trim().replace(/\.git$/, '');
  const ssh = cleaned.match(/^git@github\.com:([^/]+)\/(.+)$/);
  const url = new URL(ssh ? `https://github.com/${ssh[1]}/${ssh[2]}` : /^https?:/.test(cleaned) ? cleaned : `https://${cleaned}`);
  if (!/(^|\.)github(usercontent)?\.com$/.test(url.hostname)) throw Error('This isn’t a github.com URL.');
  const parts = url.pathname.split('/').filter(Boolean);
  const owner = parts[0] ?? '';
  let repo = parts[1] ?? '';
  let info: Omit<GithubParts, 'links'> = { owner, repo, kind: 'repo' };
  if (url.hostname === 'raw.githubusercontent.com') {
    info = { owner, repo, kind: 'file', ref: parts[2], path: parts.slice(3).join('/') };
  } else if (parts[2] === 'blob' || parts[2] === 'tree') {
    info = {
      owner,
      repo,
      kind: parts[2] === 'blob' ? 'file' : 'tree',
      ref: parts[3],
      path: parts.slice(4).join('/'),
    };
  } else if (parts[2] === 'issues' && parts[3]) {
    info = { owner, repo, kind: 'issue', number: Number(parts[3]) };
  } else if (parts[2] === 'pull' && parts[3]) {
    info = { owner, repo, kind: 'pull', number: Number(parts[3]) };
  } else if (parts[2] === 'commit' && parts[3]) {
    info = { owner, repo, kind: 'commit', ref: parts[3] };
  } else if (parts[2] === 'releases') {
    info = { owner, repo, kind: 'release', ref: parts[4] };
  } else if (url.hostname === 'gist.github.com') {
    info = { owner, repo: '', kind: 'gist', ref: parts[1] };
  } else if (!repo) {
    info = { owner, repo, kind: 'unknown' };
  }
  const finalOwner = info.owner;
  const finalRepo = info.repo;
  const base = `https://github.com/${finalOwner}/${finalRepo}`;
  const links: Array<{ label: string; url: string }> = finalRepo
    ? [
        { label: 'Repository', url: base },
        { label: 'Clone (HTTPS)', url: `${base}.git` },
        { label: 'Clone (SSH)', url: `git@github.com:${finalOwner}/${finalRepo}.git` },
        ...(info.kind === 'file' && info.ref && info.path
          ? [
              { label: 'Raw file', url: `https://raw.githubusercontent.com/${finalOwner}/${finalRepo}/${info.ref}/${info.path}` },
              { label: 'Blob', url: `${base}/blob/${info.ref}/${info.path}` },
            ]
          : []),
        ...(info.ref && info.kind !== 'release' ? [{ label: 'ZIP of this ref', url: `${base}/archive/${info.ref}.zip` }] : []),
        { label: 'Issues', url: `${base}/issues` },
        { label: 'Pull requests', url: `${base}/pulls` },
      ]
    : [];
  return { ...info, links };
}

function GithubUrlParser() {
  const [value, setValue] = useState(
    'https://github.com/vercel/next.js/blob/canary/packages/next/package.json',
  );
  const result = useMemo(() => {
    try {
      return { g: parseGithubUrl(value), error: null as string | null };
    } catch (err) {
      const message = err instanceof Error ? err.message : '';
      return {
        g: null,
        error: message.startsWith('This') ? message : 'That doesn’t look like a URL.',
      };
    }
  }, [value]);
  useToolStatus(result.error ? { text: result.error, tone: 'error' } : `${result.g!.kind} · ${result.g!.owner}/${result.g!.repo}`);
  const fields: Array<[string, string | number | undefined]> = result.g
    ? [
        ['Type', result.g.kind],
        ['Owner', result.g.owner],
        ['Repository', result.g.repo],
        ['Ref', result.g.ref],
        ['Path', result.g.path],
        ['Number', result.g.number],
      ]
    : [];
  return (
    <ToolPage wide>
      <section className="card p-4">
        <Field label="GitHub URL" hint="Repository, file, folder, issue, PR, commit, release, gist or git@github.com:… remote">
          {(id) => (
            <Input id={id} value={value} onChange={(e) => setValue(e.target.value)} className="font-mono" />
          )}
        </Field>
      </section>
      {result.g && (
        <div className="grid gap-4 lg:grid-cols-2">
          <section className="card p-4">
            <span className="label">Parts</span>
            <dl className="mt-2 grid grid-cols-[100px_minmax(0,1fr)] gap-y-1 text-[14px]">
              {fields
                .filter(([, v]) => v !== undefined && v !== '')
                .map(([k, v]) => (
                  <div key={k} className="contents">
                    <dt className="label">{k}</dt>
                    <dd className="font-mono font-bold break-all">{String(v)}</dd>
                  </div>
                ))}
            </dl>
          </section>
          <section className="card p-4">
            <span className="label">Useful links</span>
            <ul className="mt-2 flex flex-col gap-1.5">
              {result.g.links.map((link) => (
                <li key={link.label} className="flex items-center gap-2">
                  <span className="w-32 shrink-0 text-xs font-bold">{link.label}</span>
                  <code className="min-w-0 flex-1 truncate font-mono text-xs">{link.url}</code>
                  <CopyButton iconOnly size="xs" text={link.url} />
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}
    </ToolPage>
  );
}

export const gitTools = {
  'gitignore-generator': GitignoreGenerator,
  'conventional-commit': ConventionalCommit,
  'git-branch-name': GitBranchName,
  'semver-parser': SemverTool,
  'semver-calculator': SemverTool,
  'github-url-parser': GithubUrlParser,
};
