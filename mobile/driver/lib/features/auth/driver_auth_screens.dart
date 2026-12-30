import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:kalai_core/kalai_core.dart';

/// Gradient frame for the driver sign-in pages. Large text and buttons for quick use.
class _Frame extends StatelessWidget {
  const _Frame({required this.title, this.subtitle, required this.child, this.back = false});
  final String title;
  final String? subtitle;
  final Widget child;
  final bool back;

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
                child: Column(children: [
                  if (back)
                    Align(
                      alignment: Alignment.centerLeft,
                      child: IconButton(
                        tooltip: 'Back',
                        onPressed: () => context.canPop() ? context.pop() : context.go('/welcome'),
                        icon: const Icon(Icons.arrow_back, color: Colors.white),
                      ),
                    ),
                  const DriverLogo(),
                  const SizedBox(height: 24),
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(22),
                      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
                        Text(title, style: theme.textTheme.headlineSmall?.copyWith(fontWeight: FontWeight.w800)),
                        if (subtitle != null) ...[
                          const SizedBox(height: 4),
                          Text(subtitle!, style: theme.textTheme.bodyMedium?.copyWith(color: theme.hintColor)),
                        ],
                        const SizedBox(height: 20),
                        child,
                      ]),
                    ),
                  ),
                ]),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

/// The driver app's tile: the website's "K" mark on violet, as on the launcher icon.
const driverTileGradient = LinearGradient(
  begin: Alignment.topLeft,
  end: Alignment.bottomRight,
  colors: [KalaiColors.violetDeep, KalaiColors.plum],
);

class DriverLogo extends StatelessWidget {
  const DriverLogo({super.key, this.size = 72});
  final double size;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      label: 'Kalai Driver',
      child: Column(children: [
        KalaiTile(size: size, gradient: driverTileGradient),
        const SizedBox(height: 12),
        Text('Kalai Driver', style: Theme.of(context).textTheme.titleLarge?.copyWith(color: Colors.white, fontWeight: FontWeight.w800)),
      ]),
    );
  }
}

/// Shown while the saved session and role are checked. The mark grows in, then a loading bar.
class DriverSplash extends ConsumerWidget {
  const DriverSplash({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final account = ref.watch(accountProvider);
    return Scaffold(
      body: Container(
        decoration: const BoxDecoration(gradient: KalaiColors.brandGradient),
        child: Center(
          child: Padding(
            padding: const EdgeInsets.all(32),
            child: Column(mainAxisSize: MainAxisSize.min, children: [
              TweenAnimationBuilder<double>(
                tween: Tween(begin: 0.6, end: 1),
                duration: const Duration(milliseconds: 800),
                curve: Curves.easeOutBack,
                builder: (_, scale, child) => Transform.scale(scale: scale, child: child),
                child: const DriverLogo(size: 92),
              ),
              const SizedBox(height: 28),
              if (account.hasError) ...[
                Text(AppFailure.from(account.error!).message, textAlign: TextAlign.center, style: const TextStyle(color: Colors.white, fontSize: 16)),
                const SizedBox(height: 16),
                FilledButton.tonal(onPressed: () => ref.invalidate(accountProvider), child: const Text('Try again')),
                TextButton(
                  onPressed: () => ref.read(authServiceProvider).signOut(),
                  child: const Text('Sign out', style: TextStyle(color: Colors.white)),
                ),
              ] else
                const SizedBox(
                  width: 120,
                  child: ClipRRect(
                    borderRadius: BorderRadius.all(Radius.circular(4)),
                    child: LinearProgressIndicator(minHeight: 3, color: KalaiColors.cyan, backgroundColor: Colors.white24),
                  ),
                ),
            ]),
          ),
        ),
      ),
    );
  }
}

/// Drivers sign in with the email and password set from the owner's invitation. No public sign-up.
class DriverLoginScreen extends ConsumerStatefulWidget {
  const DriverLoginScreen({super.key});

  @override
  ConsumerState<DriverLoginScreen> createState() => _DriverLoginScreenState();
}

class _DriverLoginScreenState extends ConsumerState<DriverLoginScreen> {
  final _email = TextEditingController();
  final _password = TextEditingController();
  bool _busy = false;
  bool _hide = true;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_email.text.trim().isEmpty || _password.text.isEmpty) {
      showMessage(context, 'Enter your email and password', error: true);
      return;
    }
    setState(() => _busy = true);
    await runAction(context, () => ref.read(authServiceProvider).signInWithPassword(_email.text, _password.text));
    if (mounted) setState(() => _busy = false);
  }

  /// Google sign-in into the same account. It works when the Google account's email is the one
  /// the owner invited. Whether it is a driver is decided by the database (`user_roles`), so any
  /// other Google account is shown the "not a driver account" page.
  Future<void> _google() async {
    setState(() => _busy = true);
    await runAction(context, () => ref.read(authServiceProvider).signInWithGoogle());
    if (mounted) setState(() => _busy = false);
  }

  @override
  Widget build(BuildContext context) {
    return _Frame(
      title: 'Driver sign in',
      back: true,
      subtitle: 'Use the account the owner linked as a driver. Ask the owner if you do not have one.',
      child: AutofillGroup(
        child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
          TextField(
            controller: _email,
            keyboardType: TextInputType.emailAddress,
            autofillHints: const [AutofillHints.email],
            decoration: const InputDecoration(labelText: 'Email', prefixIcon: Icon(Icons.mail_outline)),
          ),
          const SizedBox(height: 12),
          TextField(
            controller: _password,
            obscureText: _hide,
            autofillHints: const [AutofillHints.password],
            onSubmitted: (_) => _submit(),
            decoration: InputDecoration(
              labelText: 'Password',
              prefixIcon: const Icon(Icons.lock_outline),
              suffixIcon: IconButton(
                tooltip: _hide ? 'Show password' : 'Hide password',
                onPressed: () => setState(() => _hide = !_hide),
                icon: Icon(_hide ? Icons.visibility_outlined : Icons.visibility_off_outlined),
              ),
            ),
          ),
          Align(
            alignment: Alignment.centerRight,
            child: TextButton(onPressed: () => context.push('/forgot-password'), child: const Text('Forgot password?')),
          ),
          FilledButton(
            onPressed: _busy ? null : _submit,
            child: _busy ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(strokeWidth: 2.4)) : const Text('Sign in'),
          ),
          const SizedBox(height: 14),
          const Row(children: [
            Expanded(child: Divider()),
            Padding(padding: EdgeInsets.symmetric(horizontal: 10), child: Text('or')),
            Expanded(child: Divider()),
          ]),
          const SizedBox(height: 14),
          OutlinedButton.icon(
            onPressed: _busy ? null : _google,
            icon: const Icon(Icons.g_mobiledata_rounded, size: 30),
            label: const Text('Continue with Google'),
          ),
          const SizedBox(height: 8),
          Text(
            'Use the Google account with the same email the owner invited.',
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.bodySmall,
          ),
        ]),
      ),
    );
  }
}

class DriverForgotScreen extends ConsumerStatefulWidget {
  const DriverForgotScreen({super.key});

  @override
  ConsumerState<DriverForgotScreen> createState() => _DriverForgotScreenState();
}

class _DriverForgotScreenState extends ConsumerState<DriverForgotScreen> {
  final _email = TextEditingController();
  bool _sent = false;

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return _Frame(
      title: 'Reset password',
      subtitle: _sent
          ? 'If the email is registered, a reset link is on its way. Open it, set a new password on the Kalai website, then sign in here.'
          : 'We will email you a link to set a new password.',
      back: true,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        TextField(controller: _email, keyboardType: TextInputType.emailAddress, decoration: const InputDecoration(labelText: 'Email')),
        const SizedBox(height: 16),
        FilledButton(
          onPressed: () async {
            final ok = await runAction(context, () => ref.read(authServiceProvider).sendPasswordReset(_email.text, onWebsite: true));
            if (mounted) setState(() => _sent = ok);
          },
          child: Text(_sent ? 'Send again' : 'Send reset link'),
        ),
      ]),
    );
  }
}

class NotDriverScreen extends ConsumerWidget {
  const NotDriverScreen({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    return _Frame(
      title: 'Drivers only',
      subtitle: '${AppFailure.messages['WRONG_APP_NOT_DRIVER']} An account registered in the Kalai Business app (or with Google) '
          'becomes a driver account when the owner links it: in the Kalai Business owner app, open Menu › Drivers and vehicles, '
          "add the driver with this account's email, then tap 'Link app account'. Then sign in here again.",
      child: OutlinedButton(onPressed: () => ref.read(authServiceProvider).signOut(), child: const Text('Sign out')),
    );
  }
}
