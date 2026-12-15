/**
 * SALIA site configuration.
 *
 * This is the one file to edit when the site is deployed: paste the Firebase
 * web configuration and the API host here. Every value can also be overridden
 * at runtime by a `<meta name="salia-…">` tag or a `window.SALIA_*` global,
 * which is useful when the same build runs in several environments.
 *
 * The Firebase **web** API key is a project identifier, not a secret — it is
 * safe to publish. The service-account private key is NOT here: it belongs to
 * the backend's environment only.
 */

export const firebaseConfig = {
  apiKey: 'AIzaSyDyjaPFO7RVyKuK2U---Zc9obFXM1SVz3I',
  authDomain: 'salia-coffee-house.firebaseapp.com',
  projectId: 'salia-coffee-house',
  appId: '1:242174305987:web:b440209aee550d8a442476',
  messagingSenderId: '242174305987',
};

/**
 * The API host. Leave empty when the API is served from the same origin as the
 * site (requests then go to `/api/…`).
 *
 * Keep the API on a subdomain of the site's own domain (for example
 * `api.salia-coffee-house.vercel.app` next to `salia-coffee-house.vercel.app`).
 * Same-site hosts keep the session cookie working in Safari; a host on an
 * unrelated domain will not.
 */
export const apiBase = '';

/**
 * The Supabase project, for live updates and file uploads.
 *
 * The anon key identifies the project to Supabase; it is not a secret and
 * the row-level-security policies are what actually decide what a browser
 * may read. Leave both empty and the site simply has no live updates.
 */
export const supabaseUrl = 'https://cgwcqfxpmundjhlwxxby.supabase.co';
export const supabaseAnonKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImNnd2NxZnhwbXVuZGpobHd4eGJ5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczMzc4NTgsImV4cCI6MjExMjkxMzg1OH0.MYgrO36TnqkwQCpZFHuz2h6qOrX2gAiEdaE27T42KlM';

/** Where the email sign-in link returns to. */
export const accountPath = '/account';

export const siteConfig = {firebaseConfig, apiBase, supabaseUrl, supabaseAnonKey, accountPath};
