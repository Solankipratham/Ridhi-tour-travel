/**
 * TypeScript declarations for Deno-style `npm:` specifiers used by the Edge
 * Functions. Vitest resolves these to the installed npm packages via the
 * aliases in vite.config.ts; these declarations make the same imports resolvable
 * to `tsc -b` so the whole repository typechecks as one project.
 */

declare module 'npm:@supabase/supabase-js@2' {
  export * from '@supabase/supabase-js';
}

declare module 'npm:zod@3' {
  export * from 'zod';
}
