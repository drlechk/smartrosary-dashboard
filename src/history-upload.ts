// The file open in the editor may belong to another device. Only offer a
// fresh read from this connection, and never write as a side effect of saving.
type UploadActions = {
  readDevice: () => Promise<Blob>;
  download: (blob: Blob, name: string) => boolean;
  transfer: () => void;
};

export function initHistoryUpload(dialog: HTMLDialogElement, actions: UploadActions) {
  const save = dialog.querySelector<HTMLButtonElement>('#heBackup')!;
  const cancel = dialog.querySelector<HTMLButtonElement>('#heAbortUpload')!;
  const transfer = dialog.querySelector<HTMLButtonElement>('#heConfirmUpload')!;
  const status = dialog.querySelector<HTMLElement>('#heBackupStatus')!;
  let version = 0;
  let backup: Blob | null = null;
  let reading = false;
  let requested = false;
  let message = '';
  let tr = (key: string) => key;

  function render() {
    status.textContent = tr(message);
    save.disabled = reading || !backup?.size;
    transfer.disabled = reading;
    transfer.textContent = tr(requested || backup?.size === 0 ? 'Upload now' : 'Upload without backup');
  }

  function close() {
    version++;
    backup = null;
    dialog.close();
  }

  async function open() {
    if (dialog.open) return;
    const current = ++version;
    backup = null;
    requested = false;
    reading = true;
    message = 'Reading device history…';
    render();
    dialog.showModal();
    try {
      const file = await actions.readDevice();
      if (current !== version || !dialog.open) return;
      backup = file;
      message = file.size ? '' : 'The device history is empty.';
    } catch {
      if (current !== version || !dialog.open) return;
      message = 'Cannot read the device history. Cancel and try again to make a backup.';
    }
    reading = false;
    render();
  }

  cancel.onclick = close;
  dialog.oncancel = close;
  save.onclick = () => {
    if (!dialog.open || !backup?.size || reading) return;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    try {
      requested = actions.download(backup, 'history-backup-' + stamp + '.bin');
    } catch {
      requested = false;
    }
    // A browser can start a download or a share sheet, but cannot confirm the save.
    message = requested ? 'Check that the backup was saved before uploading.' : 'Could not start the download.';
    render();
  };
  transfer.onclick = () => {
    if (!dialog.open || reading) return;
    close();
    actions.transfer();
  };
  return {open, close, translate(fn: typeof tr) { tr = fn; render(); }};
}
