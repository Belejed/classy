export function classResource(pathname,utsEnabled=false) {
  const tab = pathname.match(/^\/class\/[^/]+\/(files|logs|uts)\/?$/)?.[1];
  if (!tab || (tab==='uts' && !utsEnabled)) return null;
  return tab==='logs' ? 'logs' : 'files';
}
