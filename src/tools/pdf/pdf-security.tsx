import { useState, type ComponentType } from 'react';
import { Eye, EyeOff, Info, KeyRound, Lock, ShieldCheck, Unlock, X } from 'lucide-react';
import {
  Badge,
  Button,
  Checkbox,
  Field,
  Input,
  SegmentedControl,
  ToolActions,
  toast,
  useToolStatus,
} from '../shared/kit';
import {
  PdfDropStage,
  PdfErrorBanner,
  PdfProcessingBanner,
  downloadBytes,
  formatBytes,
  pdfStem,
  readPdfFile,
} from './pdf-kit';
import {
  DEFAULT_PDF_PERMISSIONS,
  unlockPdf,
  type PdfPermissionsOptions,
} from '../../engines/pdf-inspect-crypto';
import { encryptPdfLive, inspectPdfSecurity, type PdfSecurityInfo } from '../../engines/pdf-encrypt-live';

type SecurityMode = 'unlock' | 'protect' | 'change-password' | 'restrict';

interface SecurityMeta {
  icon: typeof Lock;
  title: string;
  hint: string;
  longLabel: string;
  shortLabel: string;
  suffix: string;
}

const META: Record<SecurityMode, SecurityMeta> = {
  unlock: {
    icon: Unlock,
    title: 'Drop a password-protected PDF',
    hint: 'Enter its password once and save a copy that opens without one. Permission-only locks are removed without a password.',
    longLabel: 'Unlock & download',
    shortLabel: 'Unlock',
    suffix: 'unlocked',
  },
  protect: {
    icon: Lock,
    title: 'Drop a PDF to protect',
    hint: 'Encrypt it with AES-256 so it only opens with your password.',
    longLabel: 'Protect & download',
    shortLabel: 'Protect',
    suffix: 'protected',
  },
  'change-password': {
    icon: Lock,
    title: 'Drop a protected PDF',
    hint: 'Replace its password or permissions, you’ll need the current password.',
    longLabel: 'Protect & download',
    shortLabel: 'Protect',
    suffix: 'protected',
  },
  restrict: {
    icon: Lock,
    title: 'Drop a PDF to restrict',
    hint: 'Block copying, editing or printing without requiring a password to open it.',
    longLabel: 'Restrict & download',
    shortLabel: 'Restrict',
    suffix: 'restricted',
  },
};

const PRIVACY_NOTE =
  'Decryption and encryption run in this browser with Web Crypto. Your file and password are never uploaded or stored.';

const RESTRICTED_DEFAULTS: PdfPermissionsOptions = {
  allowPrinting: true,
  allowHighQualityPrint: true,
  allowCopying: false,
  allowModifying: false,
  allowAnnotating: false,
  allowFillingForms: true,
  allowAssembly: false,
  allowExtraction: true,
};

const PERMISSION_FIELDS: Array<[keyof PdfPermissionsOptions, string]> = [
  ['allowPrinting', 'Allow: Print'],
  ['allowHighQualityPrint', 'Allow: Print at full quality'],
  ['allowCopying', 'Allow: Copy text and images'],
  ['allowModifying', 'Allow: Edit content'],
  ['allowAnnotating', 'Allow: Comment and annotate'],
  ['allowFillingForms', 'Allow: Fill in forms'],
  ['allowAssembly', 'Allow: Insert, rotate or delete pages'],
  ['allowExtraction', 'Allow: Screen readers & accessibility'],
];

function randomOwnerPassword(): string {
  const bytes = new Uint8Array(18);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function PasswordInput({
  label,
  value,
  onChange,
  visible,
  onToggle,
  showLabel,
  hint,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  visible: boolean;
  onToggle: () => void;
  showLabel: string;
  hint?: string;
}) {
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <div className="flex gap-2">
          <Input
            id={id}
            className="flex-1 font-mono"
            type={visible ? 'text' : 'password'}
            autoComplete="new-password"
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
          <Button
            variant="ghost"
            icon={visible ? EyeOff : Eye}
            aria-label={visible ? showLabel.replace(/^Show/, 'Hide') : showLabel}
            onClick={onToggle}
          />
        </div>
      )}
    </Field>
  );
}

function PermissionsPanel({
  perms,
  setPerms,
  ownerPassword,
  setOwnerPassword,
  showOwner,
  setShowOwner,
}: {
  perms: PdfPermissionsOptions;
  setPerms: (updater: (prev: PdfPermissionsOptions) => PdfPermissionsOptions) => void;
  ownerPassword: string;
  setOwnerPassword: (value: string) => void;
  showOwner: boolean;
  setShowOwner: (updater: (v: boolean) => boolean) => void;
}) {
  return (
    <div className="flex flex-col gap-3 rounded-md border border-[var(--edge)] p-3">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {PERMISSION_FIELDS.map(([key, label]) => (
          <Checkbox
            key={key}
            label={label}
            checked={Boolean(perms[key])}
            onChange={(checked) => setPerms((prev) => ({ ...prev, [key]: checked }))}
          />
        ))}
      </div>

      <PasswordInput
        label="Owner password (optional)"
        value={ownerPassword}
        onChange={setOwnerPassword}
        visible={showOwner}
        onToggle={() => setShowOwner((v) => !v)}
        showLabel="Show owner password (optional)"
      />
      <p className="text-xs text-muted">
        Lets you change permissions later in other PDF apps. Leave empty to use a random one.
      </p>

      <p className="text-xs text-secondary">
        Permissions are honoured by Acrobat, Preview, Chrome and most readers, but they are a request,
        not a guarantee, some apps ignore them. Use an open password to keep content private.
      </p>
    </div>
  );
}

function PdfSecurityTool({ mode }: { mode: SecurityMode }) {
  const meta = META[mode];
  const [file, setFile] = useState<{ name: string; bytes: Uint8Array; encrypted: boolean } | null>(
    null,
  );
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [ownerPassword, setOwnerPassword] = useState('');
  const [show, setShow] = useState({
    current: false,
    new: false,
    confirm: false,
    owner: false,
  });
  const [perms, setPerms] = useState<PdfPermissionsOptions>({ ...RESTRICTED_DEFAULTS });
  const [encAlg, setEncAlg] = useState<'aes-256' | 'aes-128'>('aes-256');
  const [restrictEnabled, setRestrictEnabled] = useState(mode === 'restrict');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [doneStatus, setDoneStatus] = useState<string | null>(null);
  const [info, setInfo] = useState<PdfSecurityInfo | null>(null);

  const encrypted = info?.encrypted ?? false;
  useToolStatus(
    doneStatus
      ? ({ text: doneStatus, tone: 'success' } as const)
      : busy
        ? ({ text: mode === 'unlock' ? 'Decrypting…' : 'Encrypting…', tone: 'busy' } as const)
        : info
          ? info.encrypted
            ? `Encrypted · ${info.algorithm ?? 'unknown'}`
            : 'Not encrypted'
          : 'Open a PDF',
  );

  const reset = () => {
    setFile(null);
    setCurrentPassword('');
    setNewPassword('');
    setConfirmPassword('');
    setOwnerPassword('');
    setShow({ current: false, new: false, confirm: false, owner: false });
    setPerms({ ...RESTRICTED_DEFAULTS });
    setEncAlg('aes-256');
    setRestrictEnabled(mode === 'restrict');
    setError(null);
    setDoneStatus(null);
    setInfo(null);
  };

  const handleFiles = async (files: File[]) => {
    const f = files[0];
    if (!f) return;
    setError(null);
    setDoneStatus(null);
    setInfo(null);
    try {
      const bytes = await readPdfFile(f);
      const isPdf =
        bytes.length >= 5 &&
        bytes[0] === 0x25 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x44 &&
        bytes[3] === 0x46 &&
        bytes[4] === 0x2d;
      if (!isPdf) {
        setError('This file does not appear to be a valid PDF.');
        return;
      }
      const sec = await inspectPdfSecurity(bytes);
      setInfo(sec);
      setFile({ name: f.name, bytes, encrypted: sec.encrypted });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setOwnerPassword('');
      setShow({ current: false, new: false, confirm: false, owner: false });
      setPerms({ ...RESTRICTED_DEFAULTS });
      setEncAlg('aes-256');
      setRestrictEnabled(mode === 'restrict');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to read PDF file.');
    }
  };

  const run = async () => {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      let outBytes: Uint8Array;
      if (mode === 'unlock') {
        const res = await unlockPdf(file.bytes, currentPassword);
        outBytes = res.bytes;
      } else if (mode === 'change-password') {
        const plain = (await unlockPdf(file.bytes, currentPassword)).bytes;
        outBytes = await encryptPdfLive(plain, {
          algorithm: encAlg === 'aes-256' ? 'aes256' : 'aes128',
          userPassword: newPassword,
          ownerPassword: restrictEnabled ? ownerPassword || randomOwnerPassword() : newPassword,
          permissions: restrictEnabled ? perms : DEFAULT_PDF_PERMISSIONS,
        });
      } else {
        const source = encrypted ? (await unlockPdf(file.bytes, currentPassword)).bytes : file.bytes;
        outBytes = await encryptPdfLive(source, {
          algorithm: encAlg === 'aes-256' ? 'aes256' : 'aes128',
          userPassword: mode === 'protect' ? newPassword : newPassword,
          ownerPassword:
            mode === 'protect'
              ? restrictEnabled
                ? ownerPassword || randomOwnerPassword()
                : newPassword
              : ownerPassword || randomOwnerPassword(),
          permissions: restrictEnabled ? perms : DEFAULT_PDF_PERMISSIONS,
        });
      }

      const outName = `${pdfStem(file.name)}-${meta.suffix}.pdf`;
      downloadBytes(outBytes, outName, 'application/pdf');
      const algLabel = encAlg === 'aes-256' ? 'AES-256' : 'AES-128';
      setDoneStatus(
        mode === 'unlock'
          ? info?.needsPassword
            ? `Unlocked with the user password (${info.algorithm}) · ${formatBytes(outBytes.byteLength)}`
            : `Restrictions removed (${info?.algorithm ?? 'unknown'}) · ${formatBytes(outBytes.byteLength)}`
          : `${newPassword ? 'Password set' : 'Restrictions set'} with ${algLabel} · ${formatBytes(outBytes.byteLength)}`,
      );
      toast('PDF downloaded', 'success');
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Operation failed. Check the password and try again.',
      );
    } finally {
      setBusy(false);
    }
  };

  if (!file) {
    return (
      <PdfDropStage
        icon={meta.icon}
        title={meta.title}
        hint={meta.hint}
        infoNotice={PRIVACY_NOTE}
        align="top"
        maxWidth="max-w-4xl"
        onFiles={handleFiles}
        below={<PdfErrorBanner error={error} onDismiss={() => setError(null)} />}
      />
    );
  }

  const passwordsMatch = newPassword === confirmPassword;
  let actionDisabled = busy;
  if (mode === 'unlock') {
    actionDisabled =
      busy ||
      !info?.encrypted ||
      !!info.unsupported ||
      (info.needsPassword && !currentPassword);
  } else if (mode === 'protect' || mode === 'change-password') {
    actionDisabled =
      busy ||
      !newPassword ||
      !confirmPassword ||
      !passwordsMatch ||
      Boolean(encrypted && info?.needsPassword && !currentPassword);
  } else if (mode === 'restrict') {
    actionDisabled = busy || Boolean(encrypted && info?.needsPassword && !currentPassword);
  }

  const actionIcon = mode === 'unlock' ? Unlock : Lock;
  const primaryLabel =
    mode === 'unlock'
      ? info?.encrypted && !info.needsPassword
        ? 'Remove restrictions'
        : meta.longLabel
      : mode === 'restrict' && encrypted
        ? 'Restrict & download'
        : meta.longLabel;

  return (
    <>
      <ToolActions>
        <Button variant="ghost" icon={X} onClick={reset} aria-label="Close">
          <span className="max-md:hidden">Close</span>
        </Button>
        <Button
          variant="primary"
          icon={actionIcon}
          onClick={() => void run()}
          disabled={actionDisabled}
        >
          <span className="max-md:hidden">{primaryLabel}</span>
          <span className="md:hidden">
            {mode === 'unlock'
              ? info?.encrypted && !info.needsPassword
                ? 'Remove restrictions'
                : meta.shortLabel
              : mode === 'restrict' && encrypted
                ? 'Restrict'
                : meta.shortLabel}
          </span>
        </Button>
      </ToolActions>

      <div className="h-full overflow-y-auto">
        <div className="mx-auto flex w-full max-w-4xl flex-col gap-5 px-4 py-6 md:px-8 md:py-8">
          <section className="card flex flex-col gap-3 p-5">
            <div className="flex flex-wrap items-center gap-2">
              <b className="min-w-0 truncate">{file.name}</b>
              <span className="text-sm text-secondary">{formatBytes(file.bytes.byteLength)}</span>
              {info && (
                <Badge tone={encrypted ? 'warning' : 'default'} className="ml-auto">
                  {info.encrypted
                    ? `${info.needsPassword ? 'Password' : 'Permissions only'} · ${info.algorithm ?? 'unknown'}`
                    : 'Not encrypted'}
                </Badge>
              )}
            </div>
            {!info && <p className="text-sm text-secondary">Reading security settings…</p>}
            {info?.encrypted && !info.unsupported && info.permissions && (
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['allowPrinting', 'PRINT'],
                    ['allowHighQualityPrint', 'PRINT AT FULL QUALITY'],
                    ['allowCopying', 'COPY TEXT AND IMAGES'],
                    ['allowModifying', 'EDIT CONTENT'],
                    ['allowAnnotating', 'COMMENT AND ANNOTATE'],
                    ['allowFillingForms', 'FILL IN FORMS'],
                    ['allowAssembly', 'INSERT, ROTATE OR DELETE PAGES'],
                    ['allowExtraction', 'SCREEN READERS & ACCESSIBILITY'],
                  ] as const
                ).map(([key, label]) => (
                  <Badge key={key} tone={info.permissions![key] ? 'success' : 'danger'}>
                    {info.permissions![key] ? '✓' : '✕'} {label}
                  </Badge>
                ))}
              </div>
            )}
            {info?.unsupported && (
              <PdfErrorBanner
                error={info.unsupported}
                onDismiss={() => setError(null)}
              />
            )}
            {doneStatus && (
              <p
                className="rounded-md border border-[var(--edge)] bg-[var(--mint)] p-3 font-bold text-[#111]"
                role="status"
              >
                {doneStatus}
              </p>
            )}
          </section>

          <PdfErrorBanner error={error} onDismiss={() => setError(null)} />
          {busy && <PdfProcessingBanner message="Processing PDF locally…" />}

          {mode === 'unlock' && !encrypted && (
            <div className="flex gap-2.5 rounded-[var(--r)] border-2 p-3 text-[13px] leading-relaxed border-[var(--edge)] bg-[var(--surface)] text-primary">
              <Info className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2.5} aria-hidden="true" />
              <div className="min-w-0">
                <p className="mb-0.5 font-bold text-primary">Nothing to unlock</p>
                This PDF has no password or permission restrictions.{' '}
                <a className="font-bold underline" href={`${import.meta.env.BASE_URL}tools/pdf-protect/`}>
                  Protect it with a password instead →
                </a>
              </div>
            </div>
          )}

          {mode === 'unlock' && encrypted && (
            <section className="card flex flex-col gap-3 p-5">
              <h2 className="label flex items-center gap-1.5">
                <KeyRound className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
                Password
              </h2>
              <PasswordInput
                label="PDF password"
                hint="The open (user) password or the owner password both work."
                value={currentPassword}
                onChange={setCurrentPassword}
                visible={show.current}
                onToggle={() => setShow((s) => ({ ...s, current: !s.current }))}
                showLabel="Show password"
              />
            </section>
          )}
          {mode === 'unlock' && encrypted && !info?.needsPassword && !info?.unsupported && (
            <div className="flex gap-2.5 rounded-[var(--r)] border-2 p-3 text-[13px] leading-relaxed border-[var(--edge)] bg-[var(--surface)] text-primary">
              <Info className="mt-0.5 size-4 shrink-0 text-primary" strokeWidth={2.5} aria-hidden="true" />
              <div className="min-w-0">
                This PDF opens without a password but restricts what readers may do. Removing the
                restrictions keeps the content identical. Only do this for files you’re allowed to
                modify.
              </div>
            </div>
          )}

          {mode !== 'unlock' && encrypted && (
            <section className="card flex flex-col gap-3 p-5">
              <h2 className="label flex items-center gap-1.5">
                <KeyRound className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
                Current password
              </h2>
              <PasswordInput
                label="Current password"
                hint="The open (user) password or the owner password both work."
                value={currentPassword}
                onChange={setCurrentPassword}
                visible={show.current}
                onToggle={() => setShow((s) => ({ ...s, current: !s.current }))}
                showLabel="Show current password"
              />
            </section>
          )}

          {mode === 'protect' && (
            <section className="card flex flex-col gap-4 p-5">
              <h2 className="label flex items-center gap-1.5">
                <ShieldCheck className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
                {encrypted ? 'New protection' : 'Protection'}
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <PasswordInput
                  label="Password"
                  value={newPassword}
                  onChange={setNewPassword}
                  visible={show.new}
                  onToggle={() => setShow((s) => ({ ...s, new: !s.new }))}
                  showLabel="Show password"
                />
                <PasswordInput
                  label="Confirm password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  visible={show.confirm}
                  onToggle={() => setShow((s) => ({ ...s, confirm: !s.confirm }))}
                  showLabel="Show confirm password"
                />
              </div>
              <Field label="Encryption">
                <SegmentedControl
                  label="Encryption"
                  value={encAlg}
                  onChange={(v) => setEncAlg(v as 'aes-256' | 'aes-128')}
                  options={[
                    { value: 'aes-256', label: 'AES-256 (recommended)' },
                    { value: 'aes-128', label: 'AES-128 (older readers)' },
                  ]}
                />
              </Field>
              <Checkbox
                label="Restrict what readers can do"
                checked={restrictEnabled}
                onChange={setRestrictEnabled}
              />
              {restrictEnabled && (
                <PermissionsPanel
                  perms={perms}
                  setPerms={setPerms}
                  ownerPassword={ownerPassword}
                  setOwnerPassword={setOwnerPassword}
                  showOwner={show.owner}
                  setShowOwner={(updater) => setShow((s) => ({ ...s, owner: updater(s.owner) }))}
                />
              )}
            </section>
          )}

          {mode === 'change-password' && (
            <section className="card flex flex-col gap-4 p-5">
              <h2 className="label flex items-center gap-1.5">
                <ShieldCheck className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
                New protection
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <PasswordInput
                  label="New password"
                  value={newPassword}
                  onChange={setNewPassword}
                  visible={show.new}
                  onToggle={() => setShow((s) => ({ ...s, new: !s.new }))}
                  showLabel="Show new password"
                />
                <PasswordInput
                  label="Confirm password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  visible={show.confirm}
                  onToggle={() => setShow((s) => ({ ...s, confirm: !s.confirm }))}
                  showLabel="Show confirm password"
                />
              </div>
              <Field label="Encryption">
                <SegmentedControl
                  label="Encryption"
                  value={encAlg}
                  onChange={(v) => setEncAlg(v as 'aes-256' | 'aes-128')}
                  options={[
                    { value: 'aes-256', label: 'AES-256 (recommended)' },
                    { value: 'aes-128', label: 'AES-128 (older readers)' },
                  ]}
                />
              </Field>
              <Checkbox
                label="Restrict what readers can do"
                checked={restrictEnabled}
                onChange={setRestrictEnabled}
              />
              {restrictEnabled && (
                <PermissionsPanel
                  perms={perms}
                  setPerms={setPerms}
                  ownerPassword={ownerPassword}
                  setOwnerPassword={setOwnerPassword}
                  showOwner={show.owner}
                  setShowOwner={(updater) => setShow((s) => ({ ...s, owner: updater(s.owner) }))}
                />
              )}
            </section>
          )}

          {mode === 'restrict' && (
            <section className="card flex flex-col gap-4 p-5">
              <h2 className="label flex items-center gap-1.5">
                <ShieldCheck className="size-3.5" strokeWidth={2.5} aria-hidden="true" />
                {encrypted ? 'New protection' : 'Protection'}
              </h2>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <PasswordInput
                  label="Open password (optional)"
                  value={newPassword}
                  onChange={setNewPassword}
                  visible={show.new}
                  onToggle={() => setShow((s) => ({ ...s, new: !s.new }))}
                  showLabel="Show open password (optional)"
                />
                <PasswordInput
                  label="Confirm password"
                  value={confirmPassword}
                  onChange={setConfirmPassword}
                  visible={show.confirm}
                  onToggle={() => setShow((s) => ({ ...s, confirm: !s.confirm }))}
                  showLabel="Show confirm password"
                />
              </div>
              <Field label="Encryption">
                <SegmentedControl
                  label="Encryption"
                  value={encAlg}
                  onChange={(v) => setEncAlg(v as 'aes-256' | 'aes-128')}
                  options={[
                    { value: 'aes-256', label: 'AES-256 (recommended)' },
                    { value: 'aes-128', label: 'AES-128 (older readers)' },
                  ]}
                />
              </Field>
              <Checkbox
                label="Restrict what readers can do"
                checked={restrictEnabled}
                onChange={setRestrictEnabled}
              />
              {restrictEnabled && (
                <PermissionsPanel
                  perms={perms}
                  setPerms={setPerms}
                  ownerPassword={ownerPassword}
                  setOwnerPassword={setOwnerPassword}
                  showOwner={show.owner}
                  setShowOwner={(updater) => setShow((s) => ({ ...s, owner: updater(s.owner) }))}
                />
              )}
            </section>
          )}

        </div>
      </div>
    </>
  );
}

export const pdfSecurityLiveTools: Record<string, ComponentType> = {
  'pdf-unlock': () => <PdfSecurityTool mode="unlock" />,
  'pdf-protect': () => <PdfSecurityTool mode="protect" />,
  'pdf-change-password': () => <PdfSecurityTool mode="change-password" />,
  'pdf-restrict': () => <PdfSecurityTool mode="restrict" />,
};
