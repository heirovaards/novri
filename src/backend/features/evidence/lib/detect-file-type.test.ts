import { describe, expect, it } from 'vitest';
import { sampleExeBytes, sampleJpegBytes, samplePdfBytes, samplePngBytes, sampleTextBytes } from '../../../../../tests/helpers/sample-files';
import { detectFileType } from './detect-file-type';

describe('detectFileType', () => {
  it('detects a real PDF', async () => {
    expect(await detectFileType(samplePdfBytes())).toEqual({ ext: 'pdf', mime: 'application/pdf' });
  });

  it('detects a real JPEG', async () => {
    expect(await detectFileType(sampleJpegBytes())).toEqual({ ext: 'jpg', mime: 'image/jpeg' });
  });

  it('detects a real PNG', async () => {
    expect(await detectFileType(samplePngBytes())).toEqual({ ext: 'png', mime: 'image/png' });
  });

  it('reports an executable as what it really is, whatever it is named', async () => {
    const detected = await detectFileType(sampleExeBytes());
    expect(detected).not.toBeNull();
    expect(detected?.mime).not.toBe('application/pdf');
  });

  it('returns null for content matching no signature', async () => {
    expect(await detectFileType(sampleTextBytes())).toBeNull();
  });
});
