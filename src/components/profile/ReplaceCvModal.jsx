import { useEffect, useRef, useState } from 'react';
import DropZone from '../onboarding/DropZone';
import ProfileRefreshSelection from './ProfileRefreshSelection';
import { listCvFiles, uploadCv } from '../../api/cv';
import { previewReplacement, saveReplacement } from '../../api/profile';
import { clearDraft } from '../../onboarding/draftStore';
import { uploadErrorMessage } from '../../utils/uploadErrorMessage';
import './ReplaceCvModal.css';

export default function ReplaceCvModal({ onClose, onSaved }) {
  const dialog = useRef(null);
  const activeRequest = useRef(null);
  const [files, setFiles] = useState([]);
  const [loadingFiles, setLoadingFiles] = useState(true);
  const [filesError, setFilesError] = useState('');
  const [file, setFile] = useState(null);
  const [cvId, setCvId] = useState('');
  const [preview, setPreview] = useState(null);
  const [fields, setFields] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [fileError, setFileError] = useState('');

  useEffect(() => {
    const opener = document.activeElement;
    const element = dialog.current;
    element.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    let mounted = true;
    listCvFiles().then(result => { if (mounted) setFiles(result); })
      .catch(() => { if (mounted) setFilesError('Saved CVs could not be loaded. You can still upload a new file.'); })
      .finally(() => { if (mounted) setLoadingFiles(false); });
    return () => {
      mounted = false;
      activeRequest.current?.abort();
      element.close();
      document.body.style.overflow = overflow;
      opener?.focus();
    };
  }, []);

  async function analyse() {
    if (activeRequest.current || fileError || (!file && !cvId)) return;
    const controller = new AbortController();
    activeRequest.current = controller;
    setBusy(true);
    setError('');
    try {
      let id = cvId;
      if (!id) {
        const result = await uploadCv(file, { signal: controller.signal });
        if (!result?.success || !result.cv?.id) throw new Error('The CV upload could not be confirmed. Please try again.');
        id = result.cv.id;
        setCvId(id); // Retry analysis without uploading the same file twice.
      }
      const result = await previewReplacement(id, { signal: controller.signal });
      if (!controller.signal.aborted) {
        setPreview(result);
        setFields([]);
      }
    } catch (failure) {
      if (!controller.signal.aborted) setError(uploadErrorMessage(failure));
    } finally {
      activeRequest.current = null;
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function save() {
    if (activeRequest.current || !preview) return;
    // The ref prevents repeated submissions before React renders disabled buttons.
    activeRequest.current = new AbortController();
    setBusy(true);
    setError('');
    try {
      await saveReplacement(preview.previewId, fields);
      clearDraft();
      onSaved(fields);
    } catch (failure) {
      if (failure.status === 404 || failure.status === 410 || failure.status === 409) {
        setPreview(null);
        setError('This review expired or your profile changed. Analyse the selected CV again to continue.');
      } else setError(failure.message || 'Could not save your changes. Please try again.');
    } finally {
      activeRequest.current = null;
      setBusy(false);
    }
  }

  return <dialog ref={dialog} className="replace-cv-modal" aria-labelledby="replace-cv-title"
    onCancel={event => { event.preventDefault(); if (!busy) onClose(); }}>
    <div className="replace-cv-heading">
      <h2 id="replace-cv-title">{preview ? 'Choose what to update' : 'Replace your CV?'}</h2>
      <button type="button" className="replace-cv-close" aria-label="Close CV replacement" disabled={busy} onClick={onClose}>×</button>
    </div>
    <p>Your current profile stays unchanged until you confirm your choices.</p>
    <div aria-busy={busy}>
      {preview ? <ProfileRefreshSelection preview={preview} fields={fields} disabled={busy} inModal
        onToggle={field => setFields(current => current.includes(field) ? current.filter(value => value !== field) : [...current, field])} />
        : <>
          <DropZone file={file} disabled={busy} errorMessage={fileError}
            onFileSelect={(next, validationError) => {
              if (activeRequest.current) return;
              setFile(next); setCvId(''); setFileError(validationError || ''); setError('');
            }} />
          {loadingFiles && <p role="status">Loading saved CVs…</p>}
          {filesError && <p role="alert">{filesError}</p>}
          {files.length > 0 && <div className="replace-cv-saved">
            <label htmlFor="replacement-cv">Or use a saved CV</label>
            <select id="replacement-cv" value={file ? '' : cvId} disabled={busy}
              onChange={event => { setCvId(event.target.value); setFile(null); setFileError(''); setError(''); }}>
              <option value="">Select a saved CV</option>
              {files.map(item => <option value={item.id} key={item.id}>{item.fileName}</option>)}
            </select>
          </div>}
          <div className="replace-cv-notice">We’ll read the selected CV, then let you choose which details to refresh. Unselected sections keep their saved values.</div>
        </>}
      {fileError && <p className="replace-cv-error" role="alert">{fileError}</p>}
      {error && <p className="replace-cv-error" role="alert">{error}</p>}
      {busy && <p role="status">{preview ? 'Saving your choices…' : 'Uploading and analysing your CV. This may take a minute…'}</p>}
    </div>
    <div className="replace-cv-actions">
      <button type="button" disabled={busy} onClick={onClose}>Cancel</button>
      {preview && <button type="button" disabled={busy} onClick={() => { setPreview(null); setError(''); }}>Choose another CV</button>}
      <button type="button" className="replace-cv-primary" disabled={busy || (!preview && (Boolean(fileError) || (!file && !cvId)))}
        onClick={preview ? save : analyse}>{preview ? 'Save selected changes' : 'Analyse selected CV'}</button>
    </div>
  </dialog>;
}
