import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';
import 'package:url_launcher/url_launcher.dart';

import 'brand_logo.dart';

final _email = RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$');
final _phone = RegExp(r'^\+?[0-9 ().-]{7,24}$');

/// The gradient frame shared by the sign-in pages.
class AuthScaffold extends StatelessWidget {
  const AuthScaffold({super.key, required this.title, this.subtitle, required this.child, this.showBack = false});
  final String title;
  final String? subtitle;
  final Widget child;
  final bool showBack;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(gradient: KalaiColors.brandGradient),
        child: SafeArea(
          child: Center(
            child: SingleChildScrollView(
              padding: const EdgeInsets.all(20),
              child: ConstrainedBox(
                constraints: const BoxConstraints(maxWidth: 440),
                child: Column(
                  children: [
                    if (showBack)
                      Align(
                        alignment: Alignment.centerLeft,
                        child: IconButton(
                          tooltip: 'Back',
                          onPressed: () => context.canPop() ? context.pop() : context.go('/welcome'),
                          icon: const Icon(Icons.arrow_back, color: Colors.white),
                        ),
                      ),
                    const BrandLogo(size: 64),
                    const SizedBox(height: 24),
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(22),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Text(title, style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
                            if (subtitle != null) ...[
                              const SizedBox(height: 4),
                              Text(subtitle!, style: theme.textTheme.bodyMedium?.copyWith(color: theme.hintColor)),
                            ],
                            const SizedBox(height: 20),
                            child,
                          ],
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class LoginScreen extends ConsumerStatefulWidget {
  const LoginScreen({super.key});

  @override
  ConsumerState<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends ConsumerState<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _emailCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  bool _busy = false;
  bool _hide = true;

  @override
  void dispose() {
    _emailCtrl.dispose();
    _passwordCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    await runAction(context, () => ref.read(authServiceProvider).signInWithPassword(_emailCtrl.text, _passwordCtrl.text));
    if (mounted) setState(() => _busy = false);
  }

  Future<void> _google() async {
    setState(() => _busy = true);
    await runAction(context, () => ref.read(authServiceProvider).signInWithGoogle());
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    return AuthScaffold(
      title: 'Welcome back',
      showBack: true,
      subtitle: 'Sign in with your Kalai Agency account. It is the same account as on the website.',
      child: Form(
        key: _form,
        child: AutofillGroup(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              OutlinedButton.icon(
                onPressed: _busy ? null : _google,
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
                decoration: const InputDecoration(labelText: 'Email', prefixIcon: Icon(Icons.mail_outline)),
                validator: (v) => _email.hasMatch(v?.trim() ?? '') ? null : 'Enter a valid email',
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _passwordCtrl,
                obscureText: _hide,
                autofillHints: const [AutofillHints.password],
                onFieldSubmitted: (_) => _submit(),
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
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(onPressed: () => context.push('/forgot-password'), child: const Text('Forgot password?')),
              ),
              FilledButton(
                onPressed: _busy ? null : _submit,
                child: _busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4)) : const Text('Sign in'),
              ),
              const SizedBox(height: 12),
              TextButton(onPressed: () => context.push('/register'), child: const Text('New to Kalai Agency? Create an account')),
              // The owner's discreet way in. Access is decided by the database, not by this link.
              Align(
                child: TextButton.icon(
                  style: TextButton.styleFrom(foregroundColor: Theme.of(context).hintColor.withValues(alpha: 0.7), textStyle: Theme.of(context).textTheme.labelSmall),
                  onPressed: () => context.push('/owner-login'),
                  icon: const Icon(Icons.admin_panel_settings_outlined, size: 14),
                  label: const Text('Owner'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class RegisterScreen extends ConsumerStatefulWidget {
  const RegisterScreen({super.key});

  @override
  ConsumerState<RegisterScreen> createState() => _RegisterScreenState();
}

class _RegisterScreenState extends ConsumerState<RegisterScreen> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _emailCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _password = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    for (final c in [_name, _emailCtrl, _phoneCtrl, _password]) {
      c.dispose();
    }
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_form.currentState!.validate()) return;
    setState(() => _busy = true);
    try {
      // No role is sent: the database makes every new account a customer.
      final mustConfirm = await ref
          .read(authServiceProvider)
          .signUp(name: _name.text, email: _emailCtrl.text, phone: _phoneCtrl.text, password: _password.text);
      if (!mounted) return;
      if (mustConfirm) {
        await showDialog<void>(
          context: context,
          builder: (context) => AlertDialog(
            title: const Text('Check your email'),
            content: Text('We sent a confirmation link to ${_emailCtrl.text.trim()}. Open it on this phone, then sign in.'),
            actions: [FilledButton(onPressed: () => Navigator.pop(context), child: const Text('OK'))],
          ),
        );
        if (mounted) context.go('/login');
      }
    } catch (error) {
      if (mounted) showMessage(context, AppFailure.from(error).message, error: true);
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthScaffold(
      title: 'Create your account',
      subtitle: 'Book trips, pay online and track your vehicle.',
      showBack: true,
      child: Form(
        key: _form,
        child: AutofillGroup(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextFormField(
                controller: _name,
                textCapitalization: TextCapitalization.words,
                autofillHints: const [AutofillHints.name],
                decoration: const InputDecoration(labelText: 'Full name', prefixIcon: Icon(Icons.person_outline)),
                validator: (v) => (v?.trim().length ?? 0) < 2 ? 'Enter your name' : null,
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _emailCtrl,
                keyboardType: TextInputType.emailAddress,
                autofillHints: const [AutofillHints.email],
                decoration: const InputDecoration(labelText: 'Email', prefixIcon: Icon(Icons.mail_outline)),
                validator: (v) => _email.hasMatch(v?.trim() ?? '') ? null : 'Enter a valid email',
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _phoneCtrl,
                keyboardType: TextInputType.phone,
                autofillHints: const [AutofillHints.telephoneNumber],
                decoration: const InputDecoration(labelText: 'Mobile number', prefixIcon: Icon(Icons.phone_outlined)),
                validator: (v) => _phone.hasMatch(v?.trim() ?? '') ? null : 'Enter a valid phone number',
              ),
              const SizedBox(height: 12),
              TextFormField(
                controller: _password,
                obscureText: true,
                autofillHints: const [AutofillHints.newPassword],
                decoration: const InputDecoration(labelText: 'Password (8+ characters)', prefixIcon: Icon(Icons.lock_outline)),
                validator: (v) => (v?.length ?? 0) < 8 ? 'Use at least 8 characters' : null,
              ),
              const SizedBox(height: 20),
              FilledButton(
                onPressed: _busy ? null : _submit,
                child: _busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4)) : const Text('Create account'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class ForgotPasswordScreen extends ConsumerStatefulWidget {
  const ForgotPasswordScreen({super.key});

  @override
  ConsumerState<ForgotPasswordScreen> createState() => _ForgotPasswordScreenState();
}

class _ForgotPasswordScreenState extends ConsumerState<ForgotPasswordScreen> {
  final _emailCtrl = TextEditingController();
  bool _busy = false;
  bool _sent = false;

  @override
  void dispose() {
    _emailCtrl.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_email.hasMatch(_emailCtrl.text.trim())) {
      showMessage(context, 'Enter a valid email', error: true);
      return;
    }
    setState(() => _busy = true);
    final ok = await runAction(context, () => ref.read(authServiceProvider).sendPasswordReset(_emailCtrl.text));
    if (mounted) {
      setState(() {
        _busy = false;
        _sent = ok;
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return AuthScaffold(
      title: 'Reset password',
      subtitle: _sent
          ? 'If an account exists for that email, a reset link is on its way. Open it on this phone.'
          : 'We will email you a link to choose a new password.',
      showBack: true,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TextField(
            controller: _emailCtrl,
            keyboardType: TextInputType.emailAddress,
            decoration: const InputDecoration(labelText: 'Email', prefixIcon: Icon(Icons.mail_outline)),
          ),
          const SizedBox(height: 16),
          FilledButton(onPressed: _busy ? null : _submit, child: Text(_sent ? 'Send again' : 'Send reset link')),
        ],
      ),
    );
  }
}

/// Opened by the password-reset link: the person is signed in and chooses a new password.
class ResetPasswordScreen extends ConsumerStatefulWidget {
  const ResetPasswordScreen({super.key});

  @override
  ConsumerState<ResetPasswordScreen> createState() => _ResetPasswordScreenState();
}

class _ResetPasswordScreenState extends ConsumerState<ResetPasswordScreen> {
  final _password = TextEditingController();
  bool _busy = false;

  @override
  void dispose() {
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_password.text.length < 8) {
      showMessage(context, 'Use at least 8 characters', error: true);
      return;
    }
    setState(() => _busy = true);
    final ok = await runAction(context, () => ref.read(authServiceProvider).updatePassword(_password.text), success: 'Password changed');
    if (!mounted) return;
    setState(() => _busy = false);
    if (ok) ref.read(passwordRecoveryProvider.notifier).done();
  }

  @override
  Widget build(BuildContext context) {
    return AuthScaffold(
      title: 'Choose a new password',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          TextField(
            controller: _password,
            obscureText: true,
            decoration: const InputDecoration(labelText: 'New password', prefixIcon: Icon(Icons.lock_outline)),
          ),
          const SizedBox(height: 16),
          FilledButton(onPressed: _busy ? null : _submit, child: const Text('Save password')),
        ],
      ),
    );
  }
}

/// Drivers sign in to the dedicated driver app, never here.
class WrongAppScreen extends ConsumerWidget {
  const WrongAppScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final role = ref.watch(accountProvider).value?.role;
    final isDriver = role == AppRole.driver;
    return AuthScaffold(
      title: isDriver ? 'Use the driver app' : 'Account not supported',
      subtitle: isDriver
          ? AppFailure.messages['WRONG_APP_DRIVER']
          : 'This account cannot use the Kalai Business app. Please contact Kalai Agency.',
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          if (isDriver)
            FilledButton.icon(
              onPressed: () => launchUrl(Uri.parse('kalaidriver://open'), mode: LaunchMode.externalApplication).catchError((_) => false),
              icon: const Icon(Icons.open_in_new),
              label: const Text('Open Kalai Driver'),
            ),
          const SizedBox(height: 8),
          OutlinedButton(onPressed: () => ref.read(authServiceProvider).signOut(), child: const Text('Sign out')),
        ],
      ),
    );
  }
}
