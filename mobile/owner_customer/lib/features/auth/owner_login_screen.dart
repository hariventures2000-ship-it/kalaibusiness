import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

import 'auth_screens.dart';

/// True while someone is signing in through the owner screen. The router then keeps them on that
/// screen until their role is checked, so a customer account never flashes into the customer area
/// from here, and is signed out again instead.
final ownerAttemptProvider = NotifierProvider<OwnerAttempt, bool>(OwnerAttempt.new);

class OwnerAttempt extends Notifier<bool> {
  @override
  bool build() => false;

  void set(bool value) => state = value;
}

/// Owner sign-in, reached only from the small owner icon on the landing and sign-in pages.
///
/// It uses the same Supabase sign-in as everyone else. Access is decided only by the account's
/// role in `public.user_roles`, which the app cannot write. Only the existing SUPER_ADMIN account
/// gets in. Every owner action is also checked again by the database functions themselves
/// (`private.is_super_admin()`), so this screen is a door, not the lock.
class OwnerLoginScreen extends ConsumerStatefulWidget {
  const OwnerLoginScreen({super.key});

  @override
  ConsumerState<OwnerLoginScreen> createState() => _OwnerLoginScreenState();
}

class _OwnerLoginScreenState extends ConsumerState<OwnerLoginScreen> {
  final _form = GlobalKey<FormState>();
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  bool _busy = false;
  bool _hide = true;
  String? _denied;

  @override
  void dispose() {
    _emailCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  Future<void> _signIn(Future<void> Function(AuthService auth) method) async {
    final auth = ref.read(authServiceProvider);
    final attempt = ref.read(ownerAttemptProvider.notifier);
    setState(() {
      _busy = true;
      _denied = null;
    });
    attempt.set(true);
    try {
      await method(auth);
      // Ask the database who this is. The role is never taken from the app.
      final account = await auth.loadAccount();
      if (account?.role != AppRole.superAdmin) {
        await auth.signOut();
        if (mounted) setState(() => _denied = AppFailure.messages['OWNER_DENIED']);
      }
    } catch (error) {
      final failure = AppFailure.from(error);
      // Signed in, but the account could not be checked: never leave it signed in from here.
      if (auth.session != null) await auth.signOut();
      if (mounted && failure.code != 'CANCELLED') showMessage(context, failure.message, error: true);
    } finally {
      attempt.set(false);
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return AuthScaffold(
      title: 'Owner sign in',
      subtitle: 'For the Kalai Agency owner account only.',
      showBack: true,
      child: Form(
        key: _form,
        child: AutofillGroup(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (_denied != null)
                Container(
                  margin: const EdgeInsets.only(bottom: 16),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: KalaiColors.danger.withValues(alpha: 0.12),
                    borderRadius: BorderRadius.circular(14),
                    border: Border.all(color: KalaiColors.danger.withValues(alpha: 0.4)),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.block_rounded, color: KalaiColors.danger),
                      const SizedBox(width: 10),
                      Expanded(child: Text(_denied!, style: theme.textTheme.bodyMedium?.copyWith(fontWeight: FontWeight.w600))),
                    ],
                  ),
                ),
              OutlinedButton.icon(
                onPressed: _busy ? null : () => _signIn((auth) => auth.signInWithGoogle()),
                icon: const Icon(Icons.g_mobiledata_rounded, size: 30),
                label: const Text('Continue with Google'),
              ),
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 16),
                child: Row(children: [Expanded(child: Divider()), Padding(padding: EdgeInsets.symmetric(horizontal: 12), child: Text('or')), Expanded(child: Divider())]),
              ),
              TextFormField(
                controller: _emailCtrl,
                keyboardType: TextInputType.emailAddress,
                autofillHints: const [AutofillHints.email],
                textInputAction: TextInputAction.next,
                decoration: const InputDecoration(labelText: 'Owner email', prefixIcon: Icon(Icons.mail_outline)),
                validator: (v) => (v ?? '').contains('@') ? null : 'Enter your email',
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _passwordCtrl,
                obscureText: _hide,
                autofillHints: const [AutofillHints.password],
                decoration: InputDecoration(
                  labelText: 'Password',
                  prefixIcon: const Icon(Icons.lock_outline),
                  suffixIcon: IconButton(
                    tooltip: _hide ? 'Show password' : 'Hide password',
                    onPressed: () => setState(() => _hide = !_hide),
                    icon: Icon(_hide ? Icons.visibility_outlined : Icons.visibility_off_outlined),
                  ),
                ),
                validator: (v) => (v ?? '').isEmpty ? 'Enter your password' : null,
              ),
              const SizedBox(height: 16),
              FilledButton.icon(
                onPressed: _busy
                    ? null
                    : () {
                        if (_form.currentState!.validate()) {
                          _signIn((auth) => auth.signInWithPassword(_emailCtrl.text, _passwordCtrl.text));
                        }
                      },
                icon: _busy
                    ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2.2))
                    : const Icon(Icons.admin_panel_settings_outlined),
                label: const Text('Sign in as owner'),
              ),
              const SizedBox(height: 8),
              TextButton(onPressed: () => context.go('/login'), child: const Text('Customer sign in')),
            ],
          ),
        ),
      ),
    );
  }
}
