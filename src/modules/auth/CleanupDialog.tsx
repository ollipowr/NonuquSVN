import { t } from '@nonu/app/i18n';
import type { CleanupOptions } from '@nonu/svn/svn';
import React, { useId, useState } from 'react';
import { Button, DialogFrame } from 'uiuiui';
import './AuthDialog.css';
import './CleanupDialog.css';

const OPTIONS: {
  key: keyof CleanupOptions;
  label: 'cleanupVacuum' | 'cleanupRemoveUnversioned' | 'cleanupRemoveIgnored';
  risky: boolean;
}[] = [
  { key: 'vacuumPristines', label: 'cleanupVacuum', risky: false },
  { key: 'removeUnversioned', label: 'cleanupRemoveUnversioned', risky: true },
  { key: 'removeIgnored', label: 'cleanupRemoveIgnored', risky: true },
];

export function CleanupDialog({
  path,
  onSubmit,
  onCancel,
  busy,
}: {
  path: string;
  onSubmit: (options: CleanupOptions) => void;
  onCancel: () => void;
  busy: boolean;
}) {
  const [options, setOptions] = useState<CleanupOptions>({
    vacuumPristines: false,
    removeUnversioned: false,
    removeIgnored: false,
  });
  const titleId = useId();

  return (
    <DialogFrame labelledBy={titleId} className="svn-auth-dialog">
      <div id={titleId} className="svn-auth-title">
        {t('cleanupTitle')}
      </div>
      <div className="svn-auth-hint">{t('cleanupHint')}</div>
      <code className="svn-cleanup-path">{path}</code>
      {OPTIONS.map(({ key, label, risky }) => (
        <label key={key} className="svn-auth-checkbox">
          <input
            type="checkbox"
            checked={options[key]}
            disabled={busy}
            onChange={(e) =>
              setOptions({ ...options, [key]: e.target.checked })
            }
          />
          <span>{t(label)}</span>
          {risky && (
            <span className="svn-cleanup-risky">{t('cleanupRisky')}</span>
          )}
        </label>
      ))}
      <div className="dialog-actions">
        <Button onClick={onCancel} disabled={busy}>
          {t('authCancel')}
        </Button>
        <Button
          variant="primary"
          onClick={() => onSubmit(options)}
          disabled={busy}
        >
          {busy ? t('cleanupRunning') : t('cleanupRun')}
        </Button>
      </div>
    </DialogFrame>
  );
}
