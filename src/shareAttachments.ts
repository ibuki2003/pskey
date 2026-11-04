export type SharedFile = {
  path: string;
  uri?: string;
  name: string;
  mimeType: string;
};

export function pasteSharedFilesScript(files: SharedFile[]) {
  return `
    (async () => {
      let failure;
      try {
        const textarea = document.querySelector('[data-testid="post-form-text"]')
          ?? document.querySelector('textarea');
        if (!textarea) throw new Error('Post textarea not found');
        const files = ${JSON.stringify(files)};
        const data = new DataTransfer();
        for (const file of files) {
          const response = await fetch(new URL(file.path, location.origin).href, {
            credentials: 'omit', cache: 'no-store'
          });
          if (!response.ok) throw new Error('Shared file fetch failed: ' + response.status);
          const blob = await response.blob();
          data.items.add(new File([blob], file.name, { type: file.mimeType }));
        }
        const event = new ClipboardEvent('paste', {
          clipboardData: data, bubbles: true, cancelable: true
        });
        textarea.dispatchEvent(event);
      } catch (error) {
        failure = String(error);
      } finally {
        window.ReactNativeWebView.postMessage(JSON.stringify({
          type: 'shareAttachmentDone', value: failure
        }));
      }
    })();
    true;
  `;
}
