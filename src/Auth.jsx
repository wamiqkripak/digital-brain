import React, { useState } from "react";
import { BioButton, RestoreCloud } from "./Connect";
import {
  KeyRound,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  LockKeyhole,
  Eye,
  EyeOff,
  FileUp,
  Check,
} from "lucide-react";
import { empty } from "./model";
import {
  unlock,
  install,
  prepare,
  recoveryCode,
  restore,
  loadVault,
  recoverFile,
  replaceVault,
} from "./vault";
export function Wordmark() {
  return (
    <div className="brand">
      <img src="/mark.svg" alt="" />
      Digital Brain
    </div>
  );
}
import GoogleAccount from "./GoogleAccount"
import {VaultChooser} from './Studio'
import {spaceTitle} from './spaces'
export default function Auth({ initial, stored, enter, cancel, demo }) {
  const [mode, modeSet] = useState(initial),
    [busy, setBusy] = useState(false),
    [show, toggle] = useState(false),
    [code, codeSet] = useState(""),
    [pass, passSet] = useState(""),
    [check, checkSet] = useState(""),
    [error, err] = useState(""),
    [file, pick] = useState(null);
  const create = mode === "create",
    restoreMode = mode === "restore",
    setup = create || restoreMode,
    confirm = mode === "code",
    protect = mode === "protect";
  function change(v) {
    err("");
    passSet("");
    checkSet("");
    codeSet("");
    modeSet(v);
    toggle(false);
  }
  const heading = {
    create: "Create your brain",
    unlock: "Welcome back",
    protect: "Private search",
    restore: "Recover your brain",
    code: "Keep this code safe",
  };
  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    err("");
    setBusy(true);
    try {
      if (setup && (pass.trim().length < 12 || pass !== check))
        throw Error("Use at least 12 characters and match both passphrases.");
      if (create) {
        codeSet(recoveryCode());
        modeSet("code");
        return;
      }
      let v = stored,
        files;
      if (confirm) v = await prepare(pass, code, empty());
      if (restoreMode) {
        if (file) {
          const recovered = await recoverFile(file, code, pass);
          v = recovered.v;
          files = recovered.files;
        } else v = await restore(stored, code, pass);
      }
      if (confirm || restoreMode) {
        if (stored && restoreMode) {
          await replaceVault(v, stored.rev);
        } else await install(v, files);
      }
      const session = await unlock(v, pass, protect);
      if ((await loadVault())?.rev !== v.rev)
        throw Error("Vault changed. Reload the app.");
      await enter(session, protect);
    } catch (ex) {
      err(
        ex.message.startsWith("Use at least") ||
          ex.message.startsWith("Vault changed")
          ? ex.message
          : restoreMode
            ? "Check your recovery code and backup file."
            : confirm
              ? "Could not save this vault. Check available storage."
              : "Could not unlock. Check your passphrase.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="auth">
      <Wordmark />
      <form className="login" onSubmit={submit}>
        <div className="seal">
          {confirm || restoreMode ? (
            <KeyRound />
          ) : create ? (
            <ShieldCheck />
          ) : (
            <LockKeyhole />
          )}
        </div>
        <h1>{heading[mode]}</h1>
        {!confirm&&!protect&&!restoreMode&&<><small>Vault · {spaceTitle()}</small><VaultChooser/></>}
        {!confirm&&!restoreMode&&!protect&&<GoogleAccount/>}
        <p>
          {create
            ? "Your memories stay encrypted on this device. Choose a unique passphrase to unlock them."
            : confirm
              ? "Write down this private recovery code. You’ll need it with an encrypted backup to recover on another device. We can’t replace it."
              : restoreMode
                ? "Use your recovery code and set a new passphrase. " +
                  (stored
                    ? "This unlocks the current local vault."
                    : "Select your encrypted .brain backup.")
                : protect
                  ? "Enter your passphrase to include private memories for this session."
                  : "Enter your passphrase to open your local memories."}
        </p>
        {restoreMode && (
          <>
            {!stored && (
              <label className="drop">
                <FileUp />
                {file?.name || "Select .brain backup"}
                <input
                  type="file"
                  required={!file}
                  onChange={(e) => pick(e.target.files[0])}
                />
              </label>
            )}
            <label>
              Recovery code
              <input
                value={code}
                onChange={(e) => codeSet(e.target.value)}
                required
                autoComplete="off"
                spellCheck="false"
              />
            </label>
          </>
        )}
        {confirm ? (
          <>
            <div className="keycode">{code}</div>
            <label className="row">
              <input type="checkbox" required />I saved my code somewhere
              private
            </label>
          </>
        ) : (
          <>
            <label>
              {restoreMode ? "New passphrase" : "Passphrase"}
              <div className="password">
                <input
                  autoFocus
                  autoComplete={setup ? "new-password" : "current-password"}
                  type={show ? "text" : "password"}
                  value={pass}
                  required
                  placeholder={
                    setup ? "12 or more characters" : "Your passphrase"
                  }
                  onChange={(e) => passSet(e.target.value)}
                />
                <button
                  type="button"
                  aria-label="Toggle passphrase visibility"
                  onClick={() => toggle(!show)}
                >
                  {show ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </label>
            {setup && (
              <label>
                Confirm passphrase
                <input
                  required
                  type="password"
                  autoComplete="new-password"
                  value={check}
                  onChange={(e) => checkSet(e.target.value)}
                />
              </label>
            )}
          </>
        )}
        {error && <p role="alert">{error}</p>}
        {restoreMode && !stored && <RestoreCloud pick={pick} />}
        <button className="primary" disabled={busy}>
          {busy
            ? "Working…"
            : confirm
              ? "Open my brain"
              : create
                ? "Continue"
                : restoreMode
                  ? "Recover vault"
                  : "Unlock"}
          {confirm ? <Check /> : <ArrowRight />}
        </button>
        {stored && (mode === "unlock" || protect) && (
          <BioButton v={stored} priv={protect} enter={enter} error={err} />
        )}
        {!confirm && !protect && !restoreMode && (
          <button
            type="button"
            className="link"
            onClick={() => change("restore")}
          >
            {create ? "Restore a backup" : "Use recovery code"}
          </button>
        )}
        {restoreMode ? (
          <button
            type="button"
            className="link"
            onClick={() => change(stored ? "unlock" : "create")}
          >
            Back
          </button>
        ) : cancel ? (
          <button
            className="link"
            type="button"
            onClick={cancel}
            disabled={busy}
          >
            <ArrowLeft /> Back
          </button>
        ) : (
          demo && (
            <button type="button" className="link" onClick={demo}>
              Explore sample memories
            </button>
          )
        )}
      </form>
    </main>
  );
}
