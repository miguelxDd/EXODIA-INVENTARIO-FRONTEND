export interface ErpLink {
  readonly code: string;
  readonly companyCode: string | null;
}

const LINK_PATH = /\/e\/([^/]+)\/?$/;

// The QR of a label may carry a link to the ERP, `<base>/e/<code>?em=<company>`, instead of the bare code.
export function parseErpLink(text: string): ErpLink | null {
  try {
    const url = new URL(text.trim());
    const match = /^https?:$/.test(url.protocol) ? LINK_PATH.exec(url.pathname) : null;
    return match ? { code: decodeURIComponent(match[1]), companyCode: url.searchParams.get('em') } : null;
  } catch {
    return null;
  }
}

// Only paths of this application: never another origin.
export function safeReturnUrl(url: string | null | undefined): string | null {
  if (!url || !url.startsWith('/') || url.startsWith('//') || /[\\\u0000-\u001f]/.test(url)) return null;
  return /^\/login(?:[/?#]|$)/.test(url) ? null : url;
}
