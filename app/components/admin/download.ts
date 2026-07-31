/**
 * Client-side file download. Nothing is uploaded anywhere — this builds a blob
 * in memory and hands it to the browser, which is the only export mechanism a
 * static, backend-free app has.
 */
export function download(filename: string, contents: string, mime = 'application/json') {
  const blob = new Blob([contents], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // Revoking immediately can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
