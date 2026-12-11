import React, { useEffect, useId, useRef, useState } from 'react';
import { ShieldCheck, X } from 'lucide-react';
import {
  AuthCredentialsSchema,
  RegistrationPayloadSchema,
  type AuthCredentials,
  type RegistrationPayload,
} from '../types/auth';
import styles from '../App.module.css';

export interface AuthDialogProps {
  open: boolean;
  onClose: () => void;
  onSignIn: (credentials: AuthCredentials) => Promise<unknown>;
  onRegister: (payload: RegistrationPayload) => Promise<unknown>;
}

/**
 * Exercise 0.1 (Slide 7): Semantic Native `<dialog>` Modal with `useId()`-linked labels,
 * native `<form onSubmit>` handling, strict Zod validation, and zero obsolete `<center>` tags.
 */
export const AuthDialog: React.FC<AuthDialogProps> = ({
  open,
  onClose,
  onSignIn,
  onRegister,
}) => {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const emailId = useId();
  const passwordId = useId();
  const usernameId = useId();

  const [mode, setMode] = useState<'signin' | 'register'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setErrorMessage(null);

    if (mode === 'register') {
      const parsed = RegistrationPayloadSchema.safeParse({ email, password, username });
      if (!parsed.success) {
        setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid registration data.');
        return;
      }
      setSubmitting(true);
      try {
        await onRegister(parsed.data);
        setEmail('');
        setPassword('');
        setUsername('');
        onClose();
      } catch (err) {
        setErrorMessage(err instanceof Error ? err.message : 'Registration failed.');
      } finally {
        setSubmitting(false);
      }
      return;
    }

    const parsed = AuthCredentialsSchema.safeParse({ email, password });
    if (!parsed.success) {
      setErrorMessage(parsed.error.issues[0]?.message ?? 'Invalid sign-in credentials.');
      return;
    }

    setSubmitting(true);
    try {
      await onSignIn(parsed.data);
      setEmail('');
      setPassword('');
      onClose();
    } catch (err) {
      setErrorMessage(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className={styles.dialog}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className={styles.dialogHeader}>
        <div className={styles.dialogTitleRow}>
          <ShieldCheck size={20} aria-hidden="true" />
          <h2 id={titleId} className={styles.dialogTitle}>
            {mode === 'signin' ? 'Sign In to Evidence Hub' : 'Create Analyst Account'}
          </h2>
        </div>
        <button
          type="button"
          className={styles.iconButton}
          onClick={onClose}
          aria-label="Close authentication dialog"
        >
          <X size={20} aria-hidden="true" />
        </button>
      </div>

      <div className={styles.modeTabs} role="tablist" aria-label="Authentication mode">
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'signin'}
          className={mode === 'signin' ? styles.tabActive : styles.tabButton}
          onClick={() => {
            setMode('signin');
            setErrorMessage(null);
          }}
        >
          Sign In
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={mode === 'register'}
          className={mode === 'register' ? styles.tabActive : styles.tabButton}
          onClick={() => {
            setMode('register');
            setErrorMessage(null);
          }}
        >
          Register
        </button>
      </div>

      <form className={styles.form} onSubmit={handleSubmit} noValidate>
        {mode === 'register' && (
          <div className={styles.field}>
            <label htmlFor={usernameId} className={styles.label}>
              Analyst Display Name
            </label>
            <input
              id={usernameId}
              name="username"
              type="text"
              autoComplete="username"
              className={styles.input}
              placeholder="e.g. TranHuuThang_S3T"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>
        )}

        <div className={styles.field}>
          <label htmlFor={emailId} className={styles.label}>
            Email Address
          </label>
          <input
            id={emailId}
            name="email"
            type="email"
            autoComplete="email"
            className={styles.input}
            placeholder="analyst@uit.edu.vn"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </div>

        <div className={styles.field}>
          <label htmlFor={passwordId} className={styles.label}>
            Password
          </label>
          <input
            id={passwordId}
            name="password"
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            className={styles.input}
            placeholder="Minimum 8 characters"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </div>

        {errorMessage && (
          <p role="alert" className={styles.errorAlert}>
            {errorMessage}
          </p>
        )}

        <div className={styles.dialogActions}>
          <button type="button" className={styles.secondaryButton} onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className={styles.primaryButton} disabled={submitting}>
            {submitting
              ? 'Authenticating...'
              : mode === 'signin'
                ? 'Sign In'
                : 'Create Account'}
          </button>
        </div>
      </form>
    </dialog>
  );
};
