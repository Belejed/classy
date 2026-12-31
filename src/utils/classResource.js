export function classResource(pathname) {
  const tab = pathname.match(/^\/class\/[^/]+\/(files|submissions|logs)\/?$/)?.[1];
  if (!tab) return null;
  return tab==='logs' ? 'logs' : 'files';
}
