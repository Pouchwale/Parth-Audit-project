// IMAGES UPLOADED TO A RECORD (REQUIREMENTS §468, the owner's word of 30-Dec-2026): F/QC/13 takes pictures a person
// uploads to the record (the job, the print, a fault). Kept in the record as scaled-down JPEGs (utils/image.ts), as
// F/QC/29's photograph is, shown under the paper on the screen and never printed on it (the paper prints as issued).

/** How many images a record of each format can hold; a format not named here has no Upload image button. */
export const UPLOAD_PHOTO_LIMITS: Readonly<Record<string, number>> = {
  "qc-inprocess-printing": 4, // F/QC/13
};

/** How many images a record of this format can hold (0: none). */
export const uploadPhotoLimit = (documentId: string): number => UPLOAD_PHOTO_LIMITS[documentId] ?? 0;
