import type { ComponentType } from 'react';
import { PdfStudioGridLive } from './pdf-studio-grid';
import { PdfEditorLive } from './pdf-editor-live';
import { PdfRedactLive } from './pdf-redact-live';

export const pdfStudioLiveTools: Record<string, ComponentType> = {
  'pdf-studio': () => <PdfStudioGridLive slug="pdf-studio" />,
  'pdf-delete-pages': () => <PdfStudioGridLive slug="pdf-delete-pages" />,
  'pdf-reorder': () => <PdfStudioGridLive slug="pdf-reorder" />,
  'pdf-rotate': () => <PdfStudioGridLive slug="pdf-rotate" />,
  'pdf-duplicate': () => <PdfStudioGridLive slug="pdf-duplicate" />,
  'pdf-reverse': () => <PdfStudioGridLive slug="pdf-reverse" />,
  'pdf-organizer': () => <PdfStudioGridLive slug="pdf-organizer" />,
  'pdf-annotate': () => <PdfStudioGridLive slug="pdf-annotate" />,
  'pdf-sign': () => <PdfStudioGridLive slug="pdf-sign" />,
  'pdf-editor': () => <PdfEditorLive />,
  'pdf-redact': () => <PdfRedactLive />,
};
