import 'dart:convert';

/// Build-time settings, passed with `--dart-define-from-file=env/dev.json`.
///
/// Only public values belong here: the Supabase URL, the publishable (anon) key and the
/// website address. Secret keys (service role, Razorpay secret, Google Maps server key)
/// stay on the server and must never be added to a mobile build.
class AppConfig {
  const AppConfig._();

  static const supabaseUrl = String.fromEnvironment('SUPABASE_URL');
  static const supabasePublishableKey = String.fromEnvironment('SUPABASE_PUBLISHABLE_KEY');

  /// The public website, used for the mobile payment endpoints. No trailing slash.
  static const siteUrl = String.fromEnvironment('SITE_URL', defaultValue: 'https://www.kalaibusiness.com');

  /// Where Supabase sends the user back after Google sign-in or a password-reset link.
  /// Must be listed in Supabase > Authentication > URL Configuration > Redirect URLs.
  static const authRedirectScheme = String.fromEnvironment('AUTH_REDIRECT_SCHEME', defaultValue: 'com.kalaibusiness.travels');

  /// The Google "Web application" OAuth client that Supabase's Google provider already uses.
  /// It is a public identifier, not a secret. With it the apps use Android's own Google account
  /// picker and hand the ID token to Supabase, so sign-in never goes through a browser or the
  /// website. Without it the apps fall back to the browser flow with [authRedirectUrl].
  static const googleWebClientId = String.fromEnvironment('GOOGLE_WEB_CLIENT_ID');

  static bool get hasNativeGoogle => googleWebClientId.endsWith('.apps.googleusercontent.com');

  static String get authRedirectUrl => '$authRedirectScheme://login-callback';

  /// Map tiles. OpenStreetMap's public tiles suit testing; set a commercial tile URL for production.
  static const mapTileUrl = String.fromEnvironment('MAP_TILE_URL', defaultValue: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png');

  static bool get isConfigured =>
      supabaseUrl.startsWith('https://') && supabasePublishableKey.isNotEmpty && !_looksSecret(supabasePublishableKey);

  /// Refuses a key that bypasses every database rule, in case one is pasted by mistake.
  static bool _looksSecret(String key) {
    if (key.startsWith('sb_secret_')) return true;
    final parts = key.split('.');
    if (parts.length != 3) return false;
    try {
      final payload = utf8.decode(base64Url.decode(base64Url.normalize(parts[1])));
      return (jsonDecode(payload) as Map<String, dynamic>)['role'] == 'service_role';
    } catch (_) {
      return false;
    }
  }

  static String mediaUrl(String path) =>
      path.startsWith('http') ? path : '$supabaseUrl/storage/v1/object/public/media/$path';
}
