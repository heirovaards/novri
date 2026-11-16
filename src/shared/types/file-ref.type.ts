/** One evidence file as the UI holds it: enough to render a row and to link it to an entry. */
export type FileRef = { id: string; name: string; size: number; mime: string };

/** The upload endpoint's response. `reused` is true when the bytes already existed for the prodi. */
export type UploadedFile = FileRef & { reused: boolean };
