// Question bank payloads are served exclusively from the protected backend / Edge Function.
// Zero questions or answer keys are embedded in the client bundle.
export const EMBEDDED_FALLBACK_METADATA = {
  subtitle: 'Science Curriculum Bank',
  lastUpdated: new Date().toLocaleDateString(),
};
