// The file open in the editor may belong to another device. Only offer a
// fresh read from this connection, and never write as a side effect of saving.
type Operation = 'upload' | 'clear';
type ConfirmationActions = {
  readDevice: () => Promise<Blob>;
  download: (blob: Blob, name: string) => boolean;
  confirm: (operation: Operation) => void;
};

export function initHistoryConfirmation(dialog: HTMLDialogElement, actions: ConfirmationActions) {
  const title = dialog.querySelector<HTMLElement>('#heUploadTitle')!;
  const warning = dialog.querySelector<HTMLElement>('#heUploadWarning')!;
  const save = dialog.querySelector<HTMLButtonElement>('#heBackup')!;
  const cancel = dialog.querySelector<HTMLButtonElement>('#heAbortUpload')!;
  const confirmButton = dialog.querySelector<HTMLButtonElement>('#heConfirmUpload')!;
  const status = dialog.querySelector<HTMLElement>('#heBackupStatus')!;
  let operation: Operation = 'upload';
  let version = 0;
  let backup: Blob | null = null;
  let reading = false;
  let requested = false;
  let message = '';
  let tr = (key: string) => key;

  function render() {
    const clearing = operation === 'clear';
    title.textContent = tr(clearing ? 'Delete device history?' : 'Replace device history?');
    warning.textContent = tr(clearing
      ? 'All entries on your Smart Rosary will be permanently deleted, including hidden ones. We recommend saving a backup first.'
      : 'Uploading replaces all entries on your Smart Rosary. You can save the current device history first.');
    status.textContent = tr(message);
    save.disabled = reading || !backup?.size;
    confirmButton.disabled = reading || (clearing && backup?.size === 0);
    if (clearing) {
      confirmButton.textContent = tr(requested || backup?.size === 0 ? 'Delete all entries' : 'Delete without backup');
    } else {
      confirmButton.textContent = tr(requested || backup?.size === 0 ? 'Upload now' : 'Upload without backup');
    }
  }

  function close() {
    version++;
    backup = null;
    dialog.close();
  }

  async function open(action: Operation) {
    if (dialog.open) return;
    operation = action;
    dialog.dataset.operation = action;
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
    message = !requested ? 'Could not start the download.' : operation === 'clear'
      ? 'Check that the backup was saved before deleting.'
      : 'Check that the backup was saved before uploading.';
    render();
  };
  confirmButton.onclick = () => {
    if (!dialog.open || confirmButton.disabled) return;
    close();
    actions.confirm(operation);
  };
  return {open, close, translate(fn: typeof tr) { tr = fn; render(); }};
}
