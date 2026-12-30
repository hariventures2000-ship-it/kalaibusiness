import 'package:google_sign_in/google_sign_in.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../config/app_config.dart';
import '../models/enums.dart';
import '../models/models.dart';
import '../utils/app_failure.dart';

/// Sign-in, sign-up and the verified account, using the same Supabase Auth as the website.
///
/// The role always comes from `public.user_roles`, which only the database's own triggers and
/// owner-only functions write. Sign-up sends no role: the database makes every new account a customer.
class AuthService {
  AuthService(this._client);
  final SupabaseClient _client;

  GoTrueClient get _auth => _client.auth;

  Stream<AuthState> get changes => _auth.onAuthStateChange;
  Session? get session => _auth.currentSession;
  User? get user => _auth.currentUser;

  Future<void> signInWithPassword(String email, String password) => _guard(() async {
        await _auth.signInWithPassword(email: email.trim().toLowerCase(), password: password);
      });

  /// Returns true when the person must confirm their email before signing in.
  Future<bool> signUp({required String name, required String email, required String phone, required String password}) =>
      _guard(() async {
        final result = await _auth.signUp(
          email: email.trim().toLowerCase(),
          password: password,
          emailRedirectTo: AppConfig.authRedirectUrl,
          // Same metadata as the website's sign-up form. Read by private.handle_new_user().
          data: {'full_name': name.trim(), 'phone': phone.trim(), 'preferred_language': 'en'},
        );
        return result.session == null;
      });

  /// Google sign-in, into the same Supabase account the website uses.
  ///
  /// With [AppConfig.googleWebClientId] set, Android shows its own Google account picker and the
  /// app gives Google's ID token to Supabase (`signInWithIdToken`). Supabase checks the token with
  /// Google, then finds or creates the same account the website would, so no browser and no
  /// website page is involved. This needs an Android OAuth client for the app's package name and
  /// signing SHA-1 in the same Google Cloud project (see mobile/README.md).
  ///
  /// Without a client ID it falls back to the browser flow, which returns by deep link. That
  /// only works when [AppConfig.authRedirectUrl] is in Supabase's Redirect URLs. Otherwise
  /// Supabase sends the person to the website instead.
  Future<void> signInWithGoogle() => _guard(() async {
        if (AppConfig.hasNativeGoogle) {
          await _nativeGoogle();
          return;
        }
        final started = await _auth.signInWithOAuth(
          OAuthProvider.google,
          redirectTo: AppConfig.authRedirectUrl,
          authScreenLaunchMode: LaunchMode.externalApplication,
          queryParams: {'prompt': 'select_account'},
        );
        if (!started) throw const AppFailure('CANCELLED');
      });

  static Future<void>? _googleReady;

  Future<void> _nativeGoogle() async {
    final google = GoogleSignIn.instance;
    _googleReady ??= google.initialize(serverClientId: AppConfig.googleWebClientId);
    try {
      await _googleReady;
      // Always offer the account picker, so a shared phone can choose another account.
      await google.signOut();
      final account = await google.authenticate();
      final idToken = account.authentication.idToken;
      if (idToken == null) throw const AppFailure('GOOGLE_FAILED');
      await _auth.signInWithIdToken(provider: OAuthProvider.google, idToken: idToken);
    } on GoogleSignInException catch (error) {
      switch (error.code) {
        case GoogleSignInExceptionCode.canceled:
        case GoogleSignInExceptionCode.interrupted:
          // Google reports "[16] Account reauth failed" as a cancel when this app's package
          // name and signing SHA-1 have no Android OAuth client. That is not the person cancelling.
          final text = '${error.description}'.toLowerCase();
          if (text.contains('reauth') || text.contains('[16]')) throw const AppFailure('GOOGLE_NOT_SET_UP');
          throw const AppFailure('CANCELLED');
        case GoogleSignInExceptionCode.clientConfigurationError:
        case GoogleSignInExceptionCode.providerConfigurationError:
          throw const AppFailure('GOOGLE_NOT_SET_UP');
        default:
          // Android reports a missing Android OAuth client (wrong SHA-1) as "unknown".
          final text = '${error.description}'.toLowerCase();
          if (text.contains('developer') || text.contains('10:') || text.contains('no credential')) {
            throw const AppFailure('GOOGLE_NOT_SET_UP');
          }
          throw const AppFailure('GOOGLE_FAILED');
      }
    }
  }

  /// [onWebsite] sends the link to the website's own reset page (already allowed in Supabase),
  /// for apps without an in-app reset screen.
  Future<void> sendPasswordReset(String email, {bool onWebsite = false}) => _guard(() async {
        final redirect = onWebsite
            ? '${AppConfig.siteUrl}/auth/callback?locale=en&next=${Uri.encodeComponent('/reset-password')}'
            : AppConfig.authRedirectUrl;
        await _auth.resetPasswordForEmail(email.trim().toLowerCase(), redirectTo: redirect);
      });

  Future<void> updatePassword(String password) => _guard(() async {
        await _auth.updateUser(UserAttributes(password: password));
      });

  /// Ends this device's session only. Other devices stay signed in, like the website.
  Future<void> signOut() async {
    try {
      if (AppConfig.hasNativeGoogle && _googleReady != null) await GoogleSignIn.instance.signOut();
    } catch (_) {}
    try {
      await _auth.signOut(scope: SignOutScope.local);
    } catch (_) {
      // Even offline, the local session is removed.
    }
  }

  /// The signed-in person's profile and role, read under Row Level Security.
  Future<Account?> loadAccount() => _guard(() async {
        final current = _auth.currentUser;
        if (current == null) return null;
        final results = await Future.wait([
          _client.from('profiles').select().eq('id', current.id).maybeSingle(),
          _client.from('user_roles').select('role').eq('user_id', current.id).maybeSingle(),
        ]);
        final profile = results[0];
        final role = results[1];
        if (profile == null || role == null) throw const AppFailure('NO_ROLE');
        final account = Account(profile: Profile.fromJson(profile), role: AppRole.parse(role['role']));
        if (!account.profile.isActive) throw const AppFailure('ACCOUNT_DISABLED');
        return account;
      });

  Future<T> _guard<T>(Future<T> Function() body) async {
    try {
      return await body();
    } catch (error) {
      throw AppFailure.from(error);
    }
  }
}
