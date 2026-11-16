/**
 * Real byte signatures for the upload tests. Content sniffing is the thing under test, so these
 * must be genuine file headers, not text pretending to be them.
 */

const PNG_1X1_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

const JPEG_1X1_BASE64 =
  '/9j/4AAQSkZJRgABAQEAYABgAAD/2wBDAAgGBgcGBQgHBwcJCQgKDBQNDAsLDBkSEw8UHRofHh0aHBwgJC4nICIsIxwcKDcpLDAxNDQ0Hyc5PTgyPC4zNDL/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==';

export const samplePngBytes = (): Buffer => Buffer.from(PNG_1X1_BASE64, 'base64');

export const sampleJpegBytes = (): Buffer => Buffer.from(JPEG_1X1_BASE64, 'base64');

export const samplePdfBytes = (): Buffer =>
  Buffer.from(
    ['%PDF-1.4', '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj', '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj', '3 0 obj<</Type/Page/MediaBox[0 0 612 792]/Parent 2 0 R>>endobj', 'trailer<</Root 1 0 R>>', '%%EOF', ''].join('\n'),
    'utf8',
  );

/** A Windows PE header — what a `.exe` renamed to `.pdf` actually starts with. */
export const sampleExeBytes = (): Buffer => Buffer.concat([Buffer.from([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00, 0xff, 0xff, 0x00, 0x00]), Buffer.alloc(240)]);

/** Plain text matches no signature at all, so sniffing returns nothing for it. */
export const sampleTextBytes = (): Buffer => Buffer.from('ini bukan berkas PDF, hanya teks biasa.\n', 'utf8');
